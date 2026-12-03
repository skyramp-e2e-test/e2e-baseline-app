// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest
// --framework playwright --language javascript) of GET /api/items/count, POST /api/items,
// GET /api/items/count, GET /api/items; then fitted to the cases of GET /api/items/count.
//
// The count is of the whole items table, so these tests run one after another, and each
// compares counts it reads around its own writes.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

test.describe.configure({ mode: "serial" });

type SkyrampResponse = {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
  cookies?: Record<string, string>;
};

function headerValue(response: SkyrampResponse, name: string): string {
  const key = Object.keys(response.responseHeaders || {}).find(
    (h) => h.toLowerCase() === name.toLowerCase()
  );
  return key ? response.responseHeaders[key] : "";
}

async function readCount(
  client: SkyrampClient,
  cookies?: Record<string, string>
): Promise<number> {
  // Execute Request
  const countGetResponse: SkyrampResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = JSON.parse(countGetResponse.responseBody);
  assert.strictEqual(typeof body.count, "number", "count is a JSON number");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  // Execute Request
  const itemsGetResponse: SkyrampResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
  const list = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(list), "GET /api/items answers a list");
  return list;
}

async function createItem(client: SkyrampClient, prefix: string): Promise<{ id: number; name: string }> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "${prefix}"
  }`;
  const name = uniqueSuffix(prefix);

  // Execute Request
  const itemsPostResponse: SkyrampResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name);
  return created;
}

test("count answers 200 with a JSON object holding a non-negative integer count", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  // Execute Request
  const countGetResponse: SkyrampResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
  });

  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  assert.match(headerValue(countGetResponse, "content-type"), /^application\/json/);
  const body = JSON.parse(countGetResponse.responseBody);
  assert.ok(body !== null && typeof body === "object" && !Array.isArray(body), "body is an object");
  assert.deepStrictEqual(Object.keys(body), ["count"]);
  assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  assert.ok(body.count >= 0, "count is not negative");
});

test("count equals the number of items GET /api/items lists", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const created = await createItem(client, "count-check");

  const count = await readCount(client);
  const list = await listItems(client);

  assert.ok(list.some((item) => item.id === created.id && item.name === created.name), "created item is listed");
  assert.ok(count >= 1, "count includes the created item");
  assert.strictEqual(count, list.length, "count equals the list length");
});

test("creating an item raises the count by exactly one each time", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const before = await readCount(client);

  await createItem(client, "count-inc");
  assert.strictEqual(await readCount(client), before + 1, "count after one create");

  await createItem(client, "count-inc");
  await createItem(client, "count-inc");
  const afterThree = await readCount(client);
  assert.strictEqual(afterThree, before + 3, "count after three creates");

  const list = await listItems(client);
  assert.strictEqual(afterThree, list.length, "count equals the list length");
});

test("refused creates leave the count unchanged", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const before = await readCount(client);

  for (const itemsPostRequestBody of ["{}", '{"name":""}', '{"name":"   "}', '{"name":123}']) {
    // Execute Request
    const itemsPostResponse: SkyrampResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPostRequestBody,
    });
    assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${itemsPostRequestBody}`);
    assert.deepStrictEqual(
      JSON.parse(itemsPostResponse.responseBody),
      { error: "name is required" },
      `error for ${itemsPostRequestBody}`
    );
  }

  assert.strictEqual(await readCount(client), before, "count after refused creates");
});

test("count is readable without signing in and is the same when signed in", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const anonymous = await readCount(client);

  // Execute Request
  const loginResponse: SkyrampResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: {
      email: process.env.SKYRAMP_UI_USERNAME,
      password: process.env.SKYRAMP_UI_PASSWORD,
    },
  });
  assert.strictEqual(loginResponse.statusCode, 303, "login status code");
  assert.strictEqual(headerValue(loginResponse, "location"), "/items");
  const session = loginResponse.cookies?.session;
  assert.ok(session, "login sets the session cookie");

  const signedIn = await readCount(client, { session });
  assert.strictEqual(signedIn, anonymous, "signed-in count equals anonymous count");
});

test("reading the count changes nothing", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();

  const lengthBefore = (await listItems(client)).length;

  const first = await readCount(client);
  const second = await readCount(client);
  const third = await readCount(client);
  assert.strictEqual(second, first, "second read");
  assert.strictEqual(third, first, "third read");
  assert.strictEqual(first, lengthBefore, "count equals the list length");

  assert.strictEqual((await listItems(client)).length, lengthBefore, "list length after reads");
});
