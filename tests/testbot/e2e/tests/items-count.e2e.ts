// Started from a Skyramp contract draft for GET /api/items/count.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { bodyOf, createItem, send, sendJson, unique, withStableList } from "../support/app-client";

async function readCount(): Promise<number> {
  const response = await send("GET", "/api/items/count");
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
  const body = bodyOf<{ count: unknown }>(response);
  assert.deepStrictEqual(Object.keys(body), ["count"], "the body has only a count");
  assert.strictEqual(typeof body.count, "number", "count is a number");
  assert.ok(Number.isInteger(body.count), "count is an integer");
  return body.count as number;
}

test.describe("GET /api/items/count", () => {
  test("count equals the length of GET /api/items", async () => {
    const { items, value: count } = await withStableList(readCount);
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
  });

  test("count equals the list length when the table holds an item made in setup", async () => {
    const seed = await createItem(unique("count-seed"));
    const { items, value: count } = await withStableList(readCount);
    assert.ok(
      items.some((i) => i.id === seed.id && i.name === seed.name),
      "the list contains the seeded item",
    );
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
  });

  test("creating one item raises the count by one and it still equals the list length", async () => {
    const first = await withStableList(readCount);
    const c0 = first.value;
    const created = await createItem(unique("count-plus-one"));
    const second = await withStableList(readCount);
    const c1 = second.value;
    const added = second.items.filter((i) => !first.items.some((p) => p.id === i.id));
    assert.ok(added.some((i) => i.id === created.id), "the created item is listed");
    // Other tests may add items to the same app at the same time: the count rises with the list.
    assert.strictEqual(c1, c0 + added.length, "count rises by exactly the items added (1 when nothing else writes)");
    assert.strictEqual(c1, second.items.length, "count equals the length of GET /api/items");
  });

  test("a second created item raises the count by one again and a rejected create changes nothing", async () => {
    const s0 = await withStableList(readCount);
    const a = await createItem(unique("count-a"));
    const s1 = await withStableList(readCount);
    const b = await createItem(unique("count-b"));
    const s2 = await withStableList(readCount);
    const addedBy = (from: typeof s0, to: typeof s0) =>
      to.items.filter((i) => !from.items.some((p) => p.id === i.id)).length;
    assert.ok(s1.items.some((i) => i.id === a.id), "first item is listed");
    assert.ok(s2.items.some((i) => i.id === b.id), "second item is listed");
    assert.strictEqual(s1.value, s0.value + addedBy(s0, s1), "first create raises the count by one");
    assert.strictEqual(s2.value, s1.value + addedBy(s1, s2), "second create raises the count by one");
    assert.strictEqual(s2.value, s2.items.length, "count equals the length of GET /api/items");

    const rejected = await sendJson("POST", "/api/items", {});
    assert.strictEqual(rejected.statusCode, 400, "POST /api/items {} is refused");
    const s3 = await withStableList(readCount);
    assert.strictEqual(s3.value, s2.value + addedBy(s2, s3), "a rejected create does not change the count");
    assert.strictEqual(s3.value, s3.items.length, "count still equals the length of GET /api/items");
  });

  test("count is the number of listed items, not one more", async () => {
    const { items, value: count } = await withStableList(readCount);
    assert.notStrictEqual(count, items.length + 1, "count is not one more than the listed items");
    assert.strictEqual(count, items.length, "count equals the number of listed items, not one more");
  });

  test("count matches the list after an item is created", async () => {
    const created = await createItem(unique("f1"));
    const { items, value: count } = await withStableList(readCount);
    assert.ok(items.some((i) => i.id === created.id), "the created item is listed");
    assert.strictEqual(count, items.length, "count equals the number of listed items");
  });
});
