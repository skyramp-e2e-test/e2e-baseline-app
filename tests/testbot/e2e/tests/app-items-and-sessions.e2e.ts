// Started from a Skyramp integration-test draft (POST /api/items, GET /api/items, GET /api/items/count).
// The app has no route that deletes an item, so the items these tests create stay; each is named "testbot-item-…".
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { bodyJson, itemCount, serviceUrl, sessionCookie, signIn, testUser } from "../support/app-api";

const URL_localhost = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");

// Count checks read a shared total: run this file's tests one after another.
test.describe.configure({ mode: "serial" });

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

async function listItems(client: SkyrampClient): Promise<any[]> {
  const response = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status");
  return bodyJson(response);
}

test("GET /api/items lists every item as {id, name, created_at} ordered by id", async () => {
  const client = new SkyrampClient();
  const itemsPostRequestBody = `{
        "name": "testbot-item-list"
    }`;
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    headers: { "Content-Type": "application/json" },
    dataOverride: { name: uniqueSuffix("testbot-item-list") },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = bodyJson(itemsPostResponse);

  const items = await listItems(client);
  assert.ok(Array.isArray(items));
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
    assert.ok(Number.isInteger(item.id), `id ${item.id} is an integer`);
    assert.strictEqual(typeof item.name, "string");
    assert.match(item.created_at, ISO);
  }
  for (let i = 1; i < items.length; i++) assert.ok(items[i].id > items[i - 1].id, "ids strictly increase");
  const listed = items.find((item) => item.id === created.id);
  assert.ok(listed, "the created item is listed");
  assert.strictEqual(listed.name, created.name);
});

test("POST /api/items creates an item with its name trimmed", async () => {
  const client = new SkyrampClient();
  const before = await itemCount(client, URL_localhost);
  const name = uniqueSuffix("testbot-item-create");
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: `  ${name}  ` }),
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = bodyJson(itemsPostResponse);
  assert.deepStrictEqual(Object.keys(created).sort(), ["created_at", "id", "name"]);
  assert.ok(Number.isInteger(created.id));
  assert.strictEqual(created.name, name);
  assert.match(created.created_at, ISO);

  const listed = (await listItems(client)).filter((item) => item.name === name);
  assert.deepStrictEqual(listed, [created]);
  assert.strictEqual(await itemCount(client, URL_localhost), before + 1, "count rose by 1");
});

test("GET /api/items/count equals the listed items and follows a create", async () => {
  const client = new SkyrampClient();
  const countGetResponse = await client.sendRequest({ url: URL_localhost, path: "/api/items/count", method: "GET" });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = bodyJson(countGetResponse);
  assert.deepStrictEqual(Object.keys(body), ["count"]);
  assert.ok(Number.isInteger(body.count));
  assert.strictEqual(body.count, (await listItems(client)).length, "count equals the list length");
  const created = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: uniqueSuffix("testbot-item-count") }),
  });
  assert.strictEqual(created.statusCode, 201);
  assert.strictEqual(await itemCount(client, URL_localhost), body.count + 1, "count rose by 1");
});

test("the seeded test user signs in and /api/me returns their email", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  const response = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    formParams: { email, password },
  });
  assert.strictEqual(response.statusCode, 303, "status code");
  assert.strictEqual(response.responseHeaders?.["Location"], "/items");
  const setCookie = response.responseHeaders?.["Set-Cookie"] ?? "";
  assert.match(setCookie, /^session=s%3A/, "signed session cookie");
  assert.match(setCookie, /HttpOnly/);
  const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", headers: { Cookie: sessionCookie(response)! } });
  assert.strictEqual(me.statusCode, 200);
  assert.deepStrictEqual(bodyJson(me), { email: "test@example.com" });
});

test("/api/me answers 401 without a valid signed session", async () => {
  const client = new SkyrampClient();
  const cookie = await signIn(client, URL_localhost);
  // Change one character of the signature (the part after the last ".").
  const last = cookie.charAt(cookie.length - 1);
  const tampered = cookie.slice(0, -1) + (last === "A" ? "B" : "A");
  for (const headers of [{}, { Cookie: "session=test@example.com" }, { Cookie: tampered }]) {
    const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", headers });
    assert.strictEqual(me.statusCode, 401, `${JSON.stringify(headers)} status`);
    assert.deepStrictEqual(bodyJson(me), { error: "Not signed in" });
  }
});

test("POST /logout clears the session and redirects home", async () => {
  const client = new SkyrampClient();
  const cookie = await signIn(client, URL_localhost);
  const response = await client.sendRequest({ url: URL_localhost, path: "/logout", method: "POST", headers: { Cookie: cookie } });
  assert.strictEqual(response.statusCode, 303);
  assert.strictEqual(response.responseHeaders?.["Location"], "/");
  const setCookie = response.responseHeaders?.["Set-Cookie"] ?? "";
  assert.match(setCookie, /^session=;/, "session cookie emptied");
  assert.match(setCookie, /Expires=Thu, 01 Jan 1970/, "session cookie expired");
  // A cookie jar that follows that Set-Cookie drops the session, so the next request carries none.
  const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET" });
  assert.strictEqual(me.statusCode, 401);
});
