// GET /api/items/count: the number of stored items, checked against GET /api/items.
// Started from a Skyramp integration draft (count -> create -> count -> list).
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, jsonBody, listItems, itemsCount, Item } from "../support/app-api";

/**
 * Reads the count and the list with no create landing in between (another test may create items at the same
 * time): the count is read before and after the list and the read is repeated until both agree.
 */
async function countAndList(client: SkyrampClient): Promise<{ count: number; list: Item[] }> {
  let last = { count: NaN, list: [] as Item[] };
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await itemsCount(client);
    const list = await listItems(client);
    const after = await itemsCount(client);
    last = { count: after, list };
    if (before === after) return last;
  }
  return last;
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
  const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: uniqueSuffix(base) },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  return jsonBody(itemsPostResponse);
}

test("count is an integer equal to the number of items the list returns", async () => {
  const client = new SkyrampClient();
  const countGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(countGetResponse.statusCode, 200, "status code");
  const body = jsonBody(countGetResponse);
  assert.deepStrictEqual(Object.keys(body), ["count"], "body has only a count");
  assert.strictEqual(typeof body.count, "number", "count is a number");
  assert.ok(Number.isInteger(body.count), "count is an integer");

  const { count, list } = await countAndList(client);
  assert.ok(Array.isArray(list), "GET /api/items is an array");
  assert.strictEqual(count, list.length, "count equals the item list length");
});

test("a successful create raises the count by one and it still equals the list length", async () => {
  test.setTimeout(60000);
  const client = new SkyrampClient();
  const c0 = await itemsCount(client);
  const created = await createItem(client, "count-probe");
  assert.ok(Number.isInteger(created.id), "created item has an integer id");
  assert.match(created.name, /^count-probe/, "created item has the name sent");

  const c1 = await itemsCount(client);
  const list = await listItems(client);
  assert.strictEqual(c1, c0 + 1, "count rises by exactly one after one create");
  assert.ok(list.some((i) => i.id === created.id && i.name === created.name), "list contains the created item");
  assert.strictEqual(list.length, c1, "list length equals the count after the create");
});

test("a refused create leaves the count unchanged and equal to the list length", async () => {
  const client = new SkyrampClient();
  const c0 = await itemsCount(client);
  for (const body of [`{"name": "   "}`, `{}`]) {
    const refused = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "POST", body });
    assert.strictEqual(refused.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(jsonBody(refused), { error: "name is required" }, `error for ${body}`);
  }
  const c1 = await itemsCount(client);
  assert.strictEqual(c1, c0, "count unchanged after refused creates");
  const { count, list } = await countAndList(client);
  assert.strictEqual(count, list.length, "count equals the list length after refused creates");
});

test("count agrees with the list length once an item has been created", async () => {
  const client = new SkyrampClient();
  const created = await createItem(client, "count-agree");
  const { count, list } = await countAndList(client);
  assert.ok(list.some((i) => i.id === created.id && i.name === created.name), "list contains the created item");
  assert.strictEqual(count, list.length, "count equals the list length after a create");
});

test("count matches the list length both before and after a create", async () => {
  const client = new SkyrampClient();
  const first = await countAndList(client);
  assert.strictEqual(first.count, first.list.length, "count equals the list length before the create");
  const created = await createItem(client, "f1");
  const second = await countAndList(client);
  assert.ok(second.list.some((i) => i.id === created.id), "list contains the created item");
  assert.strictEqual(second.count, second.list.length, "count equals the list length after the create");
});
