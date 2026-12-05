// Contract tests for GET /api/items/count. Started from a Skyramp contract draft.
// Two tests empty the items table, so run this file on its own (its isolatedRun), not beside other files.
import assert from "assert";
import { createItem, deleteItemsNamed, itemsCount, listItems, truncateItems, uniqueName } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

const created: string[] = [];

async function create(label: string): Promise<string> {
  const name = uniqueName(label);
  created.push(name);
  const res = await createItem(name);
  assert.strictEqual(res.status, 201, `create ${name}: ${res.text}`);
  return name;
}

test.afterAll(async () => {
  await deleteItemsNamed(created);
});

test.describe("on an empty items table", () => {
  test.beforeAll(async () => {
    await truncateItems();
  });

  test("count is 0", async () => {
    assert.deepStrictEqual(await listItems(), []);
    const res = await itemsCount();
    assert.strictEqual(res.status, 200, "status code");
    const { count } = res.json;
    assert.strictEqual(count, 0, "count on an empty items table");
    assert.deepStrictEqual(res.json, { count: 0 });
  });
});

test("count equals the length of GET /api/items", async () => {
  await create("count-a");
  await create("count-b");
  const items = await listItems();
  const res = await itemsCount();
  assert.strictEqual(res.status, 200, "status code");
  const { count } = res.json;
  assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("creating one item raises the count by exactly one", async () => {
  const before = (await itemsCount()).json;
  await create("count-inc");
  const after = (await itemsCount()).json;
  const items = await listItems();
  assert.strictEqual(after.count, (before.count as number) + 1, "count rises by one after a create");
  assert.strictEqual(after.count, items.length, "count equals GET /api/items length");
});

test("count equals the list length with several items stored, as an integer", async () => {
  await create("count-seed-1");
  await create("count-seed-2");
  await create("count-seed-3");
  const items = await listItems();
  const res = await itemsCount();
  const { count } = res.json;
  assert.strictEqual(typeof count, "number");
  assert.ok(Number.isInteger(count), "count is an integer");
  assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count is 0 again after the table is emptied following inserts", async () => {
  await create("count-before-truncate");
  await truncateItems();
  assert.deepStrictEqual(await listItems(), []);
  const res = await itemsCount();
  assert.strictEqual(res.status, 200, "status code");
  const { count } = res.json;
  assert.strictEqual(count, 0, "count on an empty items table");
});

test("count equals the list length after a create", async () => {
  await create("count-after");
  const after = (await itemsCount()).json;
  const items = await listItems();
  assert.strictEqual(after.count, items.length, "count equals GET /api/items length after the create");
});

test("a rejected create (blank name) leaves the count unchanged", async () => {
  const before = await itemsCount();
  const rejected = await createItem("   ");
  const after = await itemsCount();
  assert.strictEqual(rejected.status, 400, "blank name status");
  assert.deepStrictEqual(rejected.json, { error: "name is required" });
  assert.strictEqual(after.json.count, before.json.count, "count unchanged after a rejected create");
});
