// Started from a Skyramp v1.3.56 integration draft (POST /api/items, GET /api/items, GET /api/items/count).
// GET /api/items/count answers with the number of items stored, as JSON {"count": <integer>}.
//
// The app has no route that deletes an item, so the items these tests create stay in the app;
// each is named with a run-unique "count-" prefix so it can be found.

// Import of required libraries
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

const client = new SkyrampClient();

async function createItem(name: string) {
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code of POST /api/items");
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name);
  return created;
}

async function listItems(cookies?: { [name: string]: string }) {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "status code of GET /api/items");
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), "GET /api/items answers with an array");
  return items;
}

async function getCount(cookies?: { [name: string]: string }) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code of GET /api/items/count");
  return countGetResponse;
}

async function readCount(cookies?: { [name: string]: string }): Promise<number> {
  return JSON.parse((await getCount(cookies)).responseBody).count;
}

test("count equals the number of items GET /api/items lists", async () => {
  test.setTimeout(60000);

  const name = uniqueSuffix("count-a");
  await createItem(name);

  const items = await listItems();
  assert.ok(items.some((item: { name: string }) => item.name === name), "the created item is listed");

  const count = await readCount();
  assert.strictEqual(count, items.length, "count equals the number of items listed");
});

test("creating an item raises the count by exactly one", async () => {
  test.setTimeout(60000);

  const before = await readCount();
  const name = uniqueSuffix("count-b");
  await createItem(name);
  const after = await readCount();
  const items = await listItems();

  assert.ok(items.some((item: { name: string }) => item.name === name), "the created item is listed");
  assert.strictEqual(after, before + 1, "count after a create is the count before plus one");
  assert.strictEqual(after, items.length, "count after a create equals the number of items listed");
});

test("a create refused for a missing name leaves the count unchanged", async () => {
  test.setTimeout(60000);

  const before = await readCount();

  for (const body of [{}, { name: "   " }]) {
    const refusedResponse = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(refusedResponse.statusCode, 400, `status code of POST /api/items ${JSON.stringify(body)}`);
    assert.deepStrictEqual(JSON.parse(refusedResponse.responseBody), { error: "name is required" });
  }

  const after = await readCount();
  const items = await listItems();
  assert.strictEqual(after, before, "count after refused creates equals the count before");
  assert.strictEqual(after, items.length, "count after refused creates equals the number of items listed");
});

test("count is a non-negative integer number under the only key count", async () => {
  test.setTimeout(60000);

  const countGetResponse = await getCount();
  const contentType = Object.entries(countGetResponse.responseHeaders || {})
    .find(([header]) => header.toLowerCase() === "content-type")?.[1];
  assert.match(String(contentType), /^application\/json/, "Content-Type is JSON");

  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"]);
  assert.strictEqual(typeof body.count, "number");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  assert.ok(body.count >= 0, "count is not negative");
});

test("count is readable without signing in and the same when signed in", async () => {
  test.setTimeout(60000);

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(username && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD are set");

  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: { email: username, password },
  });
  assert.strictEqual(loginResponse.statusCode, 303, "status code of POST /login");
  const session = (loginResponse.cookies || {}).session;
  assert.ok(session, "POST /login sets the session cookie");
  const cookies = { session: decodeURIComponent(session) };

  // The cookie signs the user in.
  const meResponse = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", cookies });
  assert.strictEqual(meResponse.statusCode, 200, "status code of GET /api/me with the session cookie");

  const anonymous = await readCount();
  const signedIn = await readCount(cookies);
  assert.strictEqual(signedIn, anonymous, "count is the same signed in and signed out");
});
