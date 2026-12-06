// GET /api/items and POST /api/items.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, json } from "../support/app-api";

async function listItems(client: SkyrampClient): Promise<any[]> {
  const itemsGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(itemsGetResponse.statusCode, 200, "list status code");
  const items = json(itemsGetResponse);
  assert.ok(Array.isArray(items), "list is a JSON array");
  return items;
}

function postItemRaw(client: SkyrampClient, body: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}

test("items are listed with id, name and created_at in id order", async () => {
  const client = new SkyrampClient();
  // Make sure there are at least two items to order.
  for (const prefix of ["order-a", "order-b"]) {
    const response = await client.sendRequest({
      url: APP_URL, path: "/api/items", method: "POST",
      body: `{"name": "${prefix}"}`, dataOverride: { name: uniqueSuffix(prefix) },
    });
    assert.strictEqual(response.statusCode, 201, "create status code");
  }
  const items = await listItems(client);
  assert.ok(items.length >= 2, "at least the two items just added are listed");
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"], "item fields");
    assert.ok(Number.isInteger(item.id), "id is an integer");
    assert.strictEqual(typeof item.name, "string", "name is a string");
    assert.strictEqual(typeof item.created_at, "string", "created_at is a string");
  }
  for (let i = 1; i < items.length; i++) {
    assert.ok(items[i].id > items[i - 1].id, `ids strictly increase at position ${i}`);
  }
});

test("adding an item trims its name, answers 201 and lists it", async () => {
  const client = new SkyrampClient();
  const name = uniqueSuffix("item");

  const itemsPostRequestBody = JSON.stringify({ name: `  ${name}  ` });
  const itemsPostResponse = await postItemRaw(client, itemsPostRequestBody);

  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = json(itemsPostResponse);
  assert.ok(Number.isInteger(created.id), "id is an integer");
  assert.strictEqual(created.name, name, "name is trimmed");
  assert.strictEqual(typeof created.created_at, "string", "created_at is a string");

  const items = await listItems(client);
  const listed = items.filter((item) => item.id === created.id);
  assert.strictEqual(listed.length, 1, "the created item is listed once");
  assert.strictEqual(listed[0].name, name, "the listed item has the trimmed name");
});

test("a missing, blank or non-string name is refused and nothing is stored", async () => {
  const client = new SkyrampClient();
  const before = await listItems(client);
  const maxIdBefore = before.reduce((max, item) => Math.max(max, item.id), 0);

  for (const body of ["{}", '{"name": ""}', '{"name": "   "}', '{"name": 123}', '{"name": null}']) {
    const response = await postItemRaw(client, body);
    assert.strictEqual(response.statusCode, 400, `${body} status code`);
    assert.deepStrictEqual(json(response), { error: "name is required" }, `${body} error`);
  }

  const after = await listItems(client);
  const stored = after.filter((item) => item.id > maxIdBefore && ["", "123", "null"].includes(item.name.trim()));
  assert.deepStrictEqual(stored, [], "no item was stored from a refused request");
});

test("a body that is not valid JSON is refused as a bad request", async () => {
  const client = new SkyrampClient();
  const before = await listItems(client);
  const maxIdBefore = before.reduce((max, item) => Math.max(max, item.id), 0);

  const response = await postItemRaw(client, "{bad");
  assert.strictEqual(response.statusCode, 400, "malformed JSON is a bad request, not a server error");

  const after = await listItems(client);
  const stored = after.filter((item) => item.id > maxIdBefore && item.name.includes("bad"));
  assert.deepStrictEqual(stored, [], "nothing was stored");
});
