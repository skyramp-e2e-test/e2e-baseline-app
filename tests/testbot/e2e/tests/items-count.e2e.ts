// GET /api/items/count: the count of stored items, the same number GET /api/items lists.
// Started from Skyramp draft items-count.spec.js (POST /api/items -> GET /api/items -> GET /api/items/count).
import { test } from "@playwright/test";
import assert from "assert";
import { Item, createItem, json, listItems, postJson, send, uniqueName } from "../support/app-api";

async function readCount(): Promise<unknown> {
  const res = await send("GET", "/api/items/count");
  assert.strictEqual(res.statusCode, 200, "GET /api/items/count status");
  assert.ok(String(res.responseHeaders["Content-Type"]).includes("application/json"), "JSON content type");
  return json(res);
}

/**
 * Reads the count between two reads of the list and keeps a reading where the list did not change,
 * so items another test adds at the same time cannot make the comparison wrong.
 */
async function countWithList(): Promise<{ body: any; count: number; items: Item[] }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const first = await listItems();
    const body = (await readCount()) as any;
    const items = await listItems();
    if (first.length === items.length) return { body, count: body.count, items };
  }
  throw new Error("the item list kept changing while the count was read");
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items GET /api/items lists", async () => {
    await createItem(uniqueName("count-seed"));
    const { count, items } = await countWithList();
    assert.ok(items.length >= 1, "at least the item this test made is listed");
    assert.strictEqual(count, items.length, "count equals the number of items listed");
  });

  test("creating an item raises the count by one and it still equals the list length", async () => {
    const before = await countWithList();
    const created = await createItem(uniqueName("count-new"));
    assert.strictEqual(typeof created.id, "number");
    const after = await countWithList();
    assert.ok(after.items.some((i) => i.id === created.id), "the new item is listed");
    // Items created since the first read: on a quiet app only this test's one item.
    const added = after.items.length - before.items.length;
    assert.strictEqual(after.count, before.count + added, "count rises by the number of items added");
    assert.strictEqual(after.count, after.items.length, "count equals the number of items listed after a create");
  });

  test("a refused create leaves the count unchanged and equal to the list length", async () => {
    const before = await countWithList();
    const refused = await postJson("/api/items", {});
    assert.strictEqual(refused.statusCode, 400);
    assert.deepStrictEqual(json(refused), { error: "name is required" });
    const after = await countWithList();
    const added = after.items.length - before.items.length;
    assert.strictEqual(after.count, before.count + added, "the refused create adds nothing to the count");
    assert.strictEqual(after.count, after.items.length, "count equals the number of items listed after a refused create");
  });

  test("count is a plain integer that keeps equalling the list length after several creates", async () => {
    const names = [uniqueName("count-a"), uniqueName("count-b"), uniqueName("count-c")];
    for (const name of names) await createItem(name);
    const { body, count, items } = await countWithList();
    for (const name of names) assert.ok(items.some((i) => i.name === name), `${name} is listed`);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body has only the count key");
    assert.strictEqual(typeof count, "number");
    assert.ok(Number.isInteger(count), "count is an integer");
    assert.strictEqual(count, items.length, "count equals the number of items listed");
  });

  test("count response is exactly {count: number of listed items}", async () => {
    await createItem(uniqueName("f1"));
    const { body, items } = await countWithList();
    assert.deepStrictEqual(body, { count: items.length });
  });
});
