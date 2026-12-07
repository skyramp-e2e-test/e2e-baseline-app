// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: 200 {"count": N}, N the number of items stored, as an integer, readable by the same
// callers as GET /api/items (no sign-in needed).
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Other test runs may write items to the same app at the same time. A comparison of the count with the list (or
// of two counts) is only meaningful when nobody else wrote in between, so each check reads the list on both sides
// of what it compares and retries when the list moved under it.
const ATTEMPTS = 5;

async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
  return JSON.parse(response.responseBody);
}

async function readCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
  assert.match(response.responseHeaders["Content-Type"], /^application\/json/, "count content type");
  const body = JSON.parse(response.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["count"], "count body keys");
  assert.strictEqual(typeof body.count, "number", `count is a JSON number, got ${JSON.stringify(body.count)}`);
  assert.ok(Number.isInteger(body.count), `count is an integer, got ${body.count}`);
  assert.ok(body.count >= 0, `count is not negative, got ${body.count}`);
  return body.count;
}

const ids = (items: Item[]) => items.map((item) => item.id).join(",");

async function createItem(client: SkyrampClient, name: string): Promise<Item> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-test"
  }`;
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(response.statusCode, 201, "POST /api/items status code");
  const item = JSON.parse(response.responseBody);
  assert.strictEqual(item.name, name, "created item name");
  return item;
}

test("count is a JSON integer equal to the number of items listed", async () => {
  test.setTimeout(60000);

  // Invocation of Skyramp Client
  const client = new SkyrampClient();
  let compared = false;
  for (let attempt = 0; attempt < ATTEMPTS && !compared; attempt++) {
    const before = await listItems(client);
    const count = await readCount(client);
    const after = await listItems(client);
    if (ids(before) !== ids(after)) continue; // another writer moved the list: read again
    assert.strictEqual(count, before.length, "count equals the number of items GET /api/items returns");
    compared = true;
  }
  assert.ok(compared, `the item list kept changing over ${ATTEMPTS} attempts`);
});

test("creating an item raises the count by exactly one", async () => {
  test.setTimeout(60000);

  const client = new SkyrampClient();
  let compared = false;
  for (let attempt = 0; attempt < ATTEMPTS && !compared; attempt++) {
    const list0 = await listItems(client);
    const c0 = await readCount(client);
    const first = await createItem(client, uniqueSuffix("count-test-a"));
    const c1 = await readCount(client);
    const second = await createItem(client, uniqueSuffix("count-test-b"));
    const c2 = await readCount(client);
    const list2 = await listItems(client);

    // Only the two items this test made may have appeared; otherwise another writer interfered: try again.
    const expected = [...list0.map((item) => item.id), first.id, second.id].join(",");
    if (ids(list2) !== expected) continue;

    assert.strictEqual(c1, c0 + 1, "count after the first create is the count before plus one");
    assert.strictEqual(c2, c0 + 2, "count after the second create is the count before plus two");
    assert.strictEqual(c2, list2.length, "count still equals the number of items GET /api/items returns");
    assert.ok(list2.some((item) => item.id === first.id && item.name === first.name), "first item is listed");
    assert.ok(list2.some((item) => item.id === second.id && item.name === second.name), "second item is listed");
    compared = true;
  }
  assert.ok(compared, `the item list kept changing over ${ATTEMPTS} attempts`);
});

test("a refused create leaves the count as it was", async () => {
  test.setTimeout(60000);

  const client = new SkyrampClient();
  let compared = false;
  for (let attempt = 0; attempt < ATTEMPTS && !compared; attempt++) {
    const list0 = await listItems(client);
    const c0 = await readCount(client);

    // Request Body
    const itemsPost2RequestBody = `{}`;
    const missingName = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost2RequestBody,
    });
    assert.strictEqual(missingName.statusCode, 400, "POST /api/items {} status code");
    assert.deepStrictEqual(JSON.parse(missingName.responseBody), { error: "name is required" });

    // Request Body
    const itemsPost3RequestBody = `{
      "name": "   "
    }`;
    const blankName = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost3RequestBody,
    });
    assert.strictEqual(blankName.statusCode, 400, "POST /api/items blank name status code");
    assert.deepStrictEqual(JSON.parse(blankName.responseBody), { error: "name is required" });

    const c1 = await readCount(client);
    const list1 = await listItems(client);
    if (ids(list0) !== ids(list1)) continue; // another writer moved the list: read again

    assert.strictEqual(c1, c0, "count after the refused creates equals the count before");
    assert.strictEqual(c1, list1.length, "count still equals the number of items GET /api/items returns");
    compared = true;
  }
  assert.ok(compared, `the item list kept changing over ${ATTEMPTS} attempts`);
});

test("count is readable without signing in, and the same when signed in", async () => {
  test.setTimeout(60000);

  const client = new SkyrampClient();
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(username && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");

  const login = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: { email: username, password },
  });
  assert.strictEqual(login.statusCode, 303, "POST /login status code");
  assert.strictEqual(login.responseHeaders["Location"], "/items", "sign-in succeeded");
  const session = { session: login.cookies.session };
  assert.ok(session.session, "sign-in set a session cookie");

  let compared = false;
  for (let attempt = 0; attempt < ATTEMPTS && !compared; attempt++) {
    // No cookie: the list and the count both answer 200 (readCount asserts 200 and {"count": integer}).
    const before = await listItems(client);
    const anonymous = await readCount(client);
    const signedIn = await readCount(client, session);
    const after = await listItems(client);
    if (ids(before) !== ids(after)) continue; // another writer moved the list: read again

    assert.strictEqual(anonymous, before.length, "count without a session equals the number of items listed");
    assert.strictEqual(signedIn, anonymous, "count with a session equals the count without one");
    compared = true;
  }
  assert.ok(compared, `the item list kept changing over ${ATTEMPTS} attempts`);
});
