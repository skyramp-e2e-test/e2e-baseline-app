// Contract tests for GET and POST /api/items, from the Skyramp draft for POST /api/items.
import { test, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, client, body, createItem, getCount, listItems, uniqueName } from "../support/app-api";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;


test("GET /api/items lists items as {id, name, created_at} in ascending id order", async () => {
  const first = await createItem(uniqueName("r5a"));
  const second = await createItem(uniqueName("r5a"));
  assert.strictEqual(first.status, 201);
  assert.strictEqual(second.status, 201);

  const { status, items } = await listItems();
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(items));
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
    assert.ok(Number.isInteger(item.id));
    assert.strictEqual(typeof item.name, "string");
    assert.match(item.created_at, ISO_DATE);
  }
  for (let i = 1; i < items.length; i++) assert.ok(items[i].id > items[i - 1].id, "ids strictly ascending");
  assert.deepStrictEqual(items.find((i) => i.id === first.body.id), first.body);
  assert.deepStrictEqual(items.find((i) => i.id === second.body.id), second.body);
});

test("POST /api/items creates the item, answers 201 with it, and lists it", async () => {
  const name = uniqueName("r6a");
  const response = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: `  ${name} ` }),
  });

  assert.strictEqual(response.statusCode, 201, "status code");
  assert.ok(
    checkSchema(response, `{"created_at": "2026-12-05T11:16:58.762Z", "id": 7, "name": "r6a-x"}`),
    "schema should match"
  );
  const created = body(response);
  assert.ok(Number.isInteger(created.id));
  assert.strictEqual(created.name, name, "name is stored trimmed");
  assert.match(created.created_at, ISO_DATE);

  const { items } = await listItems();
  assert.deepStrictEqual(items.find((i) => i.id === created.id), created);
});

test("POST /api/items with a malformed JSON body answers 400, not 500", async ({ request }) => {
  const { count: c0 } = await getCount();
  // A truncated body cannot go through the Skyramp client, which validates JSON before sending.
  const response = await request.post(`${APP_URL}/api/items`, {
    headers: { "Content-Type": "application/json" },
    data: '{"name":',
  });
  assert.strictEqual(response.status(), 400, "a malformed body is a client error");
  const { count: c1 } = await getCount();
  assert.strictEqual(c1, c0, "nothing stored");
});

test("bad JSON bodies on any route are client errors, never server errors", async ({ request }) => {
  const { count: c0 } = await getCount();
  const json = { "Content-Type": "application/json" };

  const truncated = await request.post(`${APP_URL}/api/items`, { headers: json, data: '{"name":' });
  const bareString = await request.post(`${APP_URL}/api/items`, { headers: json, data: '"str"' });
  const loginTruncated = await request.post(`${APP_URL}/login`, {
    headers: json,
    data: '{"email":',
    maxRedirects: 0,
  });
  const oversized = await request.post(`${APP_URL}/api/items`, {
    headers: json,
    data: JSON.stringify({ name: "x".repeat(200000) }),
  });

  assert.strictEqual(truncated.status(), 400, "truncated JSON on POST /api/items");
  assert.strictEqual(bareString.status(), 400, "non-object JSON on POST /api/items");
  assert.strictEqual(loginTruncated.status(), 400, "truncated JSON on POST /login");
  assert.ok([400, 413].includes(oversized.status()), `oversized body answered ${oversized.status()}, expected 400 or 413`);
  const { count: c1 } = await getCount();
  assert.strictEqual(c1, c0, "nothing stored");
});
