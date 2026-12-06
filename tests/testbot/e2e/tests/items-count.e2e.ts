// GET /api/items/count: the number of stored items, equal to the length of GET /api/items.
// Started from a Skyramp contract draft for GET /api/items/count.
import assert from "assert";
import { test, checkSchema } from "@skyramp/skyramp";
import { Item, createItem, getCount, getItems, header, json, postItem, send, uniqueName } from "../app-api";

/**
 * Count and list read together. Items are only ever added, so when the count read before and after the list agree,
 * nothing was added in between and the three reads describe the same table, even with other tests creating items.
 */
async function snapshot(): Promise<{ count: number; items: Item[] }> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const before = await getCount();
    const items = await getItems();
    const after = await getCount();
    if (before === after) return { count: after, items };
  }
  throw new Error("items kept changing while reading the count and the list");
}

function addedSince(before: Item[], after: Item[]): Item[] {
  const known = new Set(before.map((i) => i.id));
  return after.filter((i) => !known.has(i.id));
}

test("count answers 200 JSON with an integer equal to the items list length", async () => {
  await createItem(uniqueName("cf1"));

  const response = await send("GET", "/api/items/count");
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.match(header(response, "content-type") || "", /^application\/json/);
  assert.ok(checkSchema(response, `{"count": 1}`), "schema should match");
  const body = json<Record<string, unknown>>(response);
  assert.deepStrictEqual(Object.keys(body), ["count"]);
  assert.strictEqual(typeof body.count, "number");
  assert.ok(Number.isInteger(body.count), "count is an integer");

  const { count, items } = await snapshot();
  assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count rises by exactly one per created item and equals the items list length", async () => {
  for (const sent of [uniqueName("cf2"), `  ${uniqueName("cf2b")}  `]) {
    const s0 = await snapshot();
    const response = await postItem({ name: sent });
    assert.strictEqual(response.statusCode, 201, "create status");
    const created = json<Item>(response);
    assert.strictEqual(created.name, sent.trim(), "name stored trimmed");
    const s1 = await snapshot();

    const added = addedSince(s0.items, s1.items);
    assert.ok(added.some((i) => i.id === created.id && i.name === sent.trim()), "created item is listed");
    const byOthers = added.filter((i) => i.id !== created.id).length;
    assert.strictEqual(s1.count, s0.count + 1 + byOthers, "count rose by one for this item");
    assert.strictEqual(s1.count, s1.items.length, "count equals GET /api/items length");
  }
});

test("a missing, blank or non-string name answers 400 name is required, stores nothing and leaves the count equal to the items list length", async () => {
  const s0 = await snapshot();
  for (const body of [{}, { name: "" }, { name: "   " }, { name: 42 }, { name: null }]) {
    const response = await postItem(body);
    assert.strictEqual(response.statusCode, 400, `status for ${JSON.stringify(body)}`);
    assert.deepStrictEqual(json(response), { error: "name is required" }, `body for ${JSON.stringify(body)}`);
  }
  const s1 = await snapshot();

  const added = addedSince(s0.items, s1.items);
  assert.ok(added.every((i) => i.name.trim() !== ""), "no blank item was stored");
  assert.strictEqual(s1.count, s0.count + added.length, "count unchanged by the refused creates");
  assert.strictEqual(s1.count, s1.items.length, "count equals GET /api/items length");
});

test("count is not off by one and ignores query parameters", async () => {
  await createItem(uniqueName("cf4"));
  const { count, items } = await snapshot();
  assert.notStrictEqual(count, items.length + 1, "count is not items.length + 1");
  assert.strictEqual(count, items.length, "count equals GET /api/items length");

  for (let attempt = 0; ; attempt++) {
    const plain = await getCount();
    const withQuery = await getCount("/api/items/count?x=1");
    const again = await getCount();
    if (plain !== again && attempt < 20) continue;
    assert.strictEqual(withQuery, plain, "?x=1 gives the same count");
    break;
  }
});

test("count is public: answers 200 with an integer count without a session cookie", async () => {
  const response = await send("GET", "/api/items/count", { headers: {} });
  assert.strictEqual(response.statusCode, 200, "status code");
  const body = json<{ count: unknown }>(response);
  assert.ok(Number.isInteger(body.count), "count is an integer");
});
