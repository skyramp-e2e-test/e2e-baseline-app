// GET /api/items/count, added by this change: the count must be the length of GET /api/items.
// Started from a Skyramp contract draft. Items have no delete route, so the items these tests create stay.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { randomUUID } from "crypto";
import { APP_URL, authHeaders, json, listItems } from "../support/services";

async function readCount(): Promise<number> {
  const client = new SkyrampClient();
  const countGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
  assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
  const body = json(countGetResponse);
  assert.deepStrictEqual(Object.keys(body), ["count"], "body holds only count");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

async function createItem(name: string) {
  const client = new SkyrampClient();
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name }),
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
  return json(itemsPostResponse);
}

test("GET /api/items/count", async () => {
  const first = await readCount();
  const items = await listItems();
  assert.strictEqual(first, items.length, "count equals the length of GET /api/items");
});

test("GET /api/items/count.2", async () => {
  const first = await readCount();
  const second = await readCount();
  const items = await listItems();
  assert.strictEqual(first, second, "two reads with no write between agree");
  assert.strictEqual(first, items.length, "count equals the length of GET /api/items");
});

test("GET /api/items/count.3", async () => {
  const before = await readCount();
  await createItem(`count-probe-${randomUUID()}`);
  const after = await readCount();
  const items = await listItems();
  assert.strictEqual(after, before + 1, "count grows by one after one create");
  assert.strictEqual(after, items.length, "count equals the length of GET /api/items after the create");
});

test("POST /api/items then GET /api/items/count", async () => {
  const created = await createItem(`count-seq-${randomUUID()}`);
  assert.ok(Number.isInteger(created.id), "created item has an integer id");
  const after = await readCount();
  const items = await listItems();
  assert.ok(items.some((item) => item.id === created.id), "the created item is listed");
  assert.strictEqual(after, items.length, "count equals the length of GET /api/items after the create");
});

test("GET /api/items/count.9", async () => {
  const count = await readCount();
  const items = await listItems();
  assert.ok(Number.isInteger(count) && count >= 0, "count is a non-negative integer");
  assert.strictEqual(count, items.length, "count equals the number of stored items");
});

test("GET /api/items/count equals the list length once the table holds an item", async () => {
  await createItem(`count-nonempty-${randomUUID()}`);
  const count = await readCount();
  const items = await listItems();
  assert.ok(items.length >= 1, "the table is not empty");
  assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});
