// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest
// --framework playwright --language javascript) and strengthened to the PR's test plan
// for GET /api/items/count.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The tests compare the count before and after their own writes, so they run one at a time.
test.describe.configure({ mode: "serial" });

type ResponseLike = { statusCode?: number; responseBody?: string; responseHeaders?: { [name: string]: string } };

function header(response: ResponseLike, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : "";
}

async function readCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  assert.match(header(countGetResponse, "content-type"), /application\/json/);
  const body = JSON.parse(countGetResponse.responseBody || "null");
  assert.deepStrictEqual(Object.keys(body), ["count"], "body has only the count key");
  assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  assert.ok(body.count >= 0, "count is not negative");
  return body.count;
}

async function listLength(client: SkyrampClient): Promise<{ length: number; names: string[] }> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  const items = JSON.parse(itemsGetResponse.responseBody || "null");
  assert.ok(Array.isArray(items), "GET /api/items answers a list");
  return { length: items.length, names: items.map((i: { name: string }) => i.name) };
}

async function createItem(client: SkyrampClient, base: string): Promise<string> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe-1"
  }`;
  const name = uniqueSuffix(base);
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  assert.strictEqual(JSON.parse(itemsPostResponse.responseBody || "null").name, name);
  return name;
}

test("count answers 200 with only an integer count equal to the number of listed items", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const before = await listLength(client);
  const count = await readCount(client);
  const after = await listLength(client);

  assert.strictEqual(before.length, after.length, "no items were written while reading");
  assert.strictEqual(count, after.length, "count equals the length of GET /api/items");
});

test("count goes up by one for each item created through POST /api/items", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);

  const first = await createItem(client, "count-probe-1");
  assert.strictEqual(await readCount(client), c0 + 1, "count after the first create");

  const second = await createItem(client, "count-probe-2");
  const c2 = await readCount(client);
  assert.strictEqual(c2, c0 + 2, "count after the second create");

  const list = await listLength(client);
  assert.ok(list.names.includes(first) && list.names.includes(second), "both created items are listed");
  assert.strictEqual(c2, list.length, "count still equals the length of GET /api/items");
});

test("a refused create leaves the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const c0 = await readCount(client);

  // Request Body
  const itemsPost1RequestBody = `{}`;
  const itemsPost1Response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPost1RequestBody,
  });
  assert.strictEqual(itemsPost1Response.statusCode, 400, "status code");
  assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody || "null"), { error: "name is required" });

  const blankNameResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: `{"name": "   "}`,
  });
  assert.strictEqual(blankNameResponse.statusCode, 400, "status code");
  assert.deepStrictEqual(JSON.parse(blankNameResponse.responseBody || "null"), { error: "name is required" });

  assert.strictEqual(await readCount(client), c0, "count after the refused creates");
});

test("count is readable without signing in, and matches the signed-in answer", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const anonymous = await readCount(client);

  // The seeded test user's login comes from the run's login variables.
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: { email, password },
  });
  assert.strictEqual(loginResponse.statusCode, 303, "status code");
  const setCookie = header(loginResponse, "set-cookie");
  const match = /session=([^;]+)/.exec(setCookie);
  assert.ok(match, "sign-in sets the session cookie");
  const cookies = { session: decodeURIComponent(match[1]) };

  const meResponse = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", cookies });
  assert.strictEqual(meResponse.statusCode, 200, "the session cookie signs the request in");

  assert.strictEqual(await readCount(client, cookies), anonymous, "same count with the session cookie");
});
