// Started from a Skyramp integration draft (Skyramp v1.3.56), then fixed and strengthened by hand.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// These tests compare the count with the number of stored items, so they must not
// create items at the same time as each other.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

async function readCount(extra: { queryParams?: Record<string, string>; cookies?: Record<string, string> } = {}) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...extra,
  });
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.match(String(response.responseHeaders?.["Content-Type"]), /^application\/json/);
  const body = JSON.parse(String(response.responseBody));
  assert.deepStrictEqual(Object.keys(body), ["count"], "count is the only key");
  assert.strictEqual(typeof body.count, "number", "count is a JSON number");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  assert.ok(body.count >= 0, "count is not negative");
  return body.count as number;
}

async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "status code");
  const items = JSON.parse(String(response.responseBody));
  assert.ok(Array.isArray(items), "GET /api/items answers an array");
  return items as Item[];
}

async function createItem(name: string): Promise<Item> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(response.statusCode, 201, "status code");
  const item = JSON.parse(String(response.responseBody));
  assert.strictEqual(item.name, name);
  return item as Item;
}

test("count returns the number of stored items as an integer", async () => {
  test.setTimeout(60000);
  const items = await listItems();
  const count = await readCount();
  assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("count goes up by exactly one for each created item", async () => {
  test.setTimeout(60000);
  const c0 = await readCount();

  const first = await createItem(uniqueSuffix("count-probe-1"));
  const c1 = await readCount();
  assert.strictEqual(c1, c0 + 1, "count after the first create");
  const listAfterFirst = await listItems();
  assert.strictEqual(c1, listAfterFirst.length, "count equals the list length after the first create");
  assert.ok(listAfterFirst.some((i) => i.id === first.id && i.name === first.name), "first item is listed");

  const second = await createItem(uniqueSuffix("count-probe-2"));
  const c2 = await readCount();
  assert.strictEqual(c2, c0 + 2, "count after the second create (not cached)");
  const listAfterSecond = await listItems();
  assert.strictEqual(c2, listAfterSecond.length, "count equals the list length after the second create");
  assert.ok(listAfterSecond.some((i) => i.id === second.id && i.name === second.name), "second item is listed");
});

test("refused creates leave the count unchanged", async () => {
  test.setTimeout(60000);
  const c0 = await readCount();
  for (const body of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
    const response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(response.statusCode, 400, `status code for ${JSON.stringify(body)}`);
    assert.deepStrictEqual(JSON.parse(String(response.responseBody)), { error: "name is required" });
  }
  const c1 = await readCount();
  assert.strictEqual(c1, c0, "count unchanged after refused creates");
});

test("count is readable without signing in and the same when signed in", async () => {
  test.setTimeout(60000);
  const anonymous = await readCount();

  const login = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: { email: process.env.SKYRAMP_UI_USERNAME ?? "", password: process.env.SKYRAMP_UI_PASSWORD ?? "" },
  });
  assert.strictEqual(login.statusCode, 303, "login status code");
  assert.strictEqual(login.responseHeaders?.["Location"], "/items", "login redirects to /items");
  const setCookie = String(login.responseHeaders?.["Set-Cookie"]);
  const match = /session=([^;]+)/.exec(setCookie);
  assert.ok(match, "login sets the session cookie");
  const cookies = { session: decodeURIComponent(match[1]) };

  const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", cookies });
  assert.strictEqual(me.statusCode, 200, "the session cookie signs the request in");

  const signedIn = await readCount({ cookies });
  assert.strictEqual(signedIn, anonymous, "same count with and without a session");
});

test("query parameters do not change the count", async () => {
  test.setTimeout(60000);
  const plain = await readCount();
  const withQuery = await readCount({ queryParams: { limit: "1", name: "x" } });
  assert.strictEqual(withQuery, plain, "same count with a query string");
});

test("GET /api/items still lists items ordered by id", async () => {
  test.setTimeout(60000);
  const name = uniqueSuffix("list-check");
  const created = await createItem(name);
  const items = await listItems();
  for (let i = 1; i < items.length; i++) {
    assert.ok(items[i - 1].id < items[i].id, `ids ascending at index ${i}`);
  }
  const found = items.find((i) => i.name === name);
  assert.ok(found, "the created item is listed");
  assert.deepStrictEqual(Object.keys(found).sort(), ["created_at", "id", "name"]);
  assert.strictEqual(found.id, created.id);
  assert.strictEqual(found.created_at, created.created_at);
});
