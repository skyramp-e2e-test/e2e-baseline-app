// GET /api/items/count: the number of items stored, the same as the length of GET /api/items.
// Other test files add items at the same time, so each count is compared with a list read on both sides of it
// that did not change in between.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, json } from "../support/app-api";

async function readCount(client: SkyrampClient): Promise<number> {
  const countGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(countGetResponse.statusCode, 200, "count status code");
  const body = json(countGetResponse);
  assert.deepStrictEqual(Object.keys(body), ["count"], "count body has exactly one field, count");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count;
}

async function readItems(client: SkyrampClient): Promise<any[]> {
  const itemsGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "items status code");
  const items = json(itemsGetResponse);
  assert.ok(Array.isArray(items), "items is an array");
  return items;
}

/** A count and the list it should match, read while no other test changed the list. */
async function countWithItems(client: SkyrampClient, countFirst = false): Promise<{ count: number; items: any[] }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    if (countFirst) {
      const count = await readCount(client);
      const items = await readItems(client);
      const again = await readCount(client);
      if (count === again) return { count, items };
    } else {
      const items = await readItems(client);
      const count = await readCount(client);
      const again = await readItems(client);
      if (items.length === again.length) return { count, items };
    }
  }
  throw new Error("the item list kept changing while the count was read");
}

async function addItem(client: SkyrampClient, prefix: string): Promise<any> {
  const itemsPostRequestBody = `{
        "name": "${prefix}"
    }`;
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: uniqueSuffix(prefix) },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "create status code");
  return json(itemsPostResponse);
}

test("count equals the number of items listed", async () => {
  const client = new SkyrampClient();
  const { count, items } = await countWithItems(client);
  assert.ok(Number.isInteger(count), "count is an integer");
  assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("count goes up by one after an item is added and still equals the list length", async () => {
  const client = new SkyrampClient();
  const c0 = await readCount(client);
  const created = await addItem(client, "count-probe");
  const c1 = await readCount(client);
  assert.strictEqual(c1, c0 + 1, "count goes up by exactly one");
  const { count, items } = await countWithItems(client);
  assert.ok(items.some((item) => item.id === created.id), "the new item is listed");
  assert.strictEqual(count, items.length, "count still equals the length of GET /api/items");
});

test("count read before the list agrees with it", async () => {
  const client = new SkyrampClient();
  const { count, items } = await countWithItems(client, true);
  assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("two adds in a row each raise the count by one", async () => {
  const client = new SkyrampClient();
  const c0 = await readCount(client);
  await addItem(client, "count-probe-a");
  const c1 = await readCount(client);
  await addItem(client, "count-probe-b");
  const c2 = await readCount(client);
  assert.strictEqual(c1, c0 + 1, "count goes up by exactly one");
  assert.strictEqual(c2, c1 + 1, "count goes up by exactly one again");
  const { count, items } = await countWithItems(client);
  assert.strictEqual(count, items.length, "count still equals the length of GET /api/items");
});

test("count equals the list length before and after an add", async () => {
  const client = new SkyrampClient();
  const before = await countWithItems(client);
  const created = await addItem(client, "count-probe");
  const after = await countWithItems(client);
  assert.strictEqual(before.count, before.items.length, "count equals the list length before the add");
  assert.strictEqual(after.count, after.items.length, "count equals the list length after the add");
  assert.ok(!before.items.some((item) => item.id === created.id), "the new item was not listed before");
  assert.ok(after.items.some((item) => item.id === created.id), "the new item is listed after");
});

test("a refused add leaves the count unchanged", async () => {
  const client = new SkyrampClient();
  const c0 = await readCount(client);
  const refused = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: `{"name": "   "}`,
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(refused.statusCode, 400, "blank name status code");
  assert.deepStrictEqual(json(refused), { error: "name is required" }, "blank name error");
  const c1 = await readCount(client);
  assert.strictEqual(c1, c0, "count unchanged after a refused add");
});
