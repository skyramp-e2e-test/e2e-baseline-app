// Functional tests for GET /api/items/count.
// Started from a Skyramp integration draft (skyramp generate integration rest --framework playwright).
//
// The app has no DELETE route for items, so the items these tests create (names start with
// "count-probe-") stay in the database; .skyramp/cleanup/delete-count-probe-items.sh removes them.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a shared total: run these tests one after another so one test's creates
// don't land between another test's reads.
test.describe.configure({ mode: "serial" });

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

function parse(body: string): any {
  return JSON.parse(body);
}

async function readCount(client: SkyrampClient, headers: Record<string, string>): Promise<number> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: headers,
  });
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
  const body = parse(response.responseBody);
  assert.strictEqual(typeof body.total, "number", `total is a JSON number: ${response.responseBody}`);
  assert.ok(Number.isInteger(body.total), `total is an integer: ${response.responseBody}`);
  return body.total;
}

async function listItems(client: SkyrampClient, headers: Record<string, string>): Promise<any[]> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    headers: headers,
  });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
  const items = parse(response.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers an array");
  return items;
}

test("count answers 200 with a JSON integer equal to the number of listed items", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const headers = authHeaders();

  const items = await listItems(client, headers);

  // Execute Request
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: headers,
  });

  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const contentType = Object.entries(countGetResponse.responseHeaders || {})
    .filter(([name]) => name.toLowerCase() === "content-type")
    .map(([, value]) => String(value))
    .join(";");
  assert.match(contentType, /application\/json/, "Content-Type");
  const body = parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["total"], `body has only total: ${countGetResponse.responseBody}`);
  assert.ok(!("count" in body), `body no longer has the old count field: ${countGetResponse.responseBody}`);
  assert.strictEqual(typeof body.total, "number", "total is a JSON number, not a string");
  assert.ok(Number.isInteger(body.total), "total is an integer");
  assert.strictEqual(body.total, items.length, "total equals the length of GET /api/items");
});

test("count goes up by one for each item created", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const headers = authHeaders();

  // Execute Request
  const c0 = await readCount(client, headers);

  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe-1"
  }`;
  const firstName = uniqueSuffix("count-probe-1");

  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: headers,
    dataOverride: { name: firstName },
  });

  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  assert.strictEqual(parse(itemsPostResponse.responseBody).name, firstName, "created item name");

  // Execute Request
  const c1 = await readCount(client, headers);
  assert.strictEqual(c1, c0 + 1, "count after one create");

  const secondName = uniqueSuffix("count-probe-2");
  const secondPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: `{
    "name": "count-probe-2"
  }`,
    headers: headers,
    dataOverride: { name: secondName },
  });
  assert.strictEqual(secondPostResponse.statusCode, 201, "status code");

  const c2 = await readCount(client, headers);
  assert.strictEqual(c2, c0 + 2, "count after two creates");

  // Execute Request
  const items = await listItems(client, headers);
  const names = items.map((item) => item.name);
  assert.ok(names.includes(firstName), `GET /api/items lists ${firstName}`);
  assert.ok(names.includes(secondName), `GET /api/items lists ${secondName}`);
  assert.strictEqual(c2, items.length, "count equals the length of GET /api/items");
});

test("a rejected create leaves the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const headers = authHeaders();

  const c0 = await readCount(client, headers);

  const blankNameResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: `{
    "name": "   "
  }`,
    headers: headers,
  });
  assert.strictEqual(blankNameResponse.statusCode, 400, "status code for a blank name");
  assert.deepStrictEqual(parse(blankNameResponse.responseBody), { error: "name is required" });

  const noNameResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: "{}",
    headers: headers,
  });
  assert.strictEqual(noNameResponse.statusCode, 400, "status code for a missing name");
  assert.deepStrictEqual(parse(noNameResponse.responseBody), { error: "name is required" });

  assert.strictEqual(await readCount(client, headers), c0, "count after the rejected creates");
});

test("count is readable with and without a session and reading it changes nothing", async ({ request }) => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(username && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD are set");

  // Sign in as the seeded user to get its session cookie.
  const login = await request.post(`${URL_localhost}/login`, {
    form: { email: username, password: password },
    maxRedirects: 0,
  });
  assert.strictEqual(login.status(), 303, "sign-in redirects");
  assert.strictEqual(login.headers()["location"], "/items", "sign-in succeeds");
  const sessionCookie = login
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie")
    .map((header) => header.value.split(";")[0])
    .find((cookie) => cookie.startsWith("session="));
  assert.ok(sessionCookie, "sign-in sets the session cookie");

  const itemsBefore = await listItems(client, {});

  // No credentials at all: no cookie, no Authorization header.
  const anonymousResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: {},
  });
  assert.strictEqual(anonymousResponse.statusCode, 200, "status code without a session");
  const anonymousCount = parse(anonymousResponse.responseBody).total;
  assert.ok(Number.isInteger(anonymousCount), "count without a session is an integer");
  assert.strictEqual(anonymousCount, itemsBefore.length, "count without a session equals the listed items");

  const signedInResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: { Cookie: sessionCookie as string },
  });
  assert.strictEqual(signedInResponse.statusCode, 200, "status code with a session");
  assert.deepStrictEqual(parse(signedInResponse.responseBody), { total: anonymousCount }, "count with a session");

  const againResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    headers: {},
  });
  assert.strictEqual(againResponse.statusCode, 200, "status code of the second read");
  assert.deepStrictEqual(parse(againResponse.responseBody), { total: anonymousCount }, "count on a second read");

  const itemsAfter = await listItems(client, {});
  assert.strictEqual(itemsAfter.length, itemsBefore.length, "reading the count created or removed no items");
});
