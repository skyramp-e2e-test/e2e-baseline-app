// Contract tests for GET and POST /api/items. Started from a Skyramp contract draft.
import assert from "assert";
import { ITEM_PREFIX, createItem, deleteItemsNamed, listItems, send, uniqueName } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

const created: string[] = [];

/** Items added after `maxId` that no test made (every test names its items with ITEM_PREFIX). */
async function strayItemsAfter(maxId: number) {
  return (await listItems()).filter((i) => i.id > maxId && !i.name.startsWith(ITEM_PREFIX));
}

async function maxItemId(): Promise<number> {
  return Math.max(0, ...(await listItems()).map((i) => i.id));
}

test.afterAll(async () => {
  await deleteItemsNamed(created);
});

test("GET /api/items lists {id, name, created_at} ascending by id, with a just-created item", async () => {
  const name = uniqueName("list");
  created.push(name);
  const made = await createItem(name);
  assert.strictEqual(made.status, 201, made.text);
  const res = await send({ path: "/api/items", method: "GET" });
  assert.strictEqual(res.status, 200, "status code");
  assert.ok(Array.isArray(res.json), "body is an array");
  for (const item of res.json) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
    assert.ok(Number.isInteger(item.id), `integer id ${item.id}`);
    assert.strictEqual(typeof item.name, "string");
    assert.ok(!Number.isNaN(Date.parse(item.created_at)), `ISO created_at ${item.created_at}`);
  }
  for (let i = 1; i < res.json.length; i++) {
    assert.ok(res.json[i].id > res.json[i - 1].id, `ids ascending at ${i}`);
  }
  const mine = res.json.find((i: any) => i.id === made.json.id);
  assert.ok(mine, "created item is listed");
  assert.strictEqual(mine.name, name);
});

test("POST /api/items creates an item from a trimmed name", async () => {
  const name = uniqueName("widget");
  created.push(name);
  const res = await send({
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: `  ${name}  ` }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(res.status, 201, "status code");
  assert.strictEqual(res.json.name, name);
  assert.ok(Number.isInteger(res.json.id), "integer id");
  assert.ok(!Number.isNaN(Date.parse(res.json.created_at)), "created_at is a date");
  const listed = (await listItems()).find((i) => i.id === res.json.id);
  assert.deepStrictEqual(listed, res.json);
});

test("POST /api/items answers malformed JSON with 400, not a server error", async () => {
  const maxBefore = await maxItemId();
  const res = await send({
    path: "/api/items",
    method: "POST",
    body: "{bad",
    headers: { "Content-Type": "application/json" },
  });
  assert.notStrictEqual(res.status, 500, `server error: ${res.text}`);
  assert.strictEqual(res.status, 400, "status code");
  assert.deepStrictEqual(await strayItemsAfter(maxBefore), [], "nothing was stored");
});
