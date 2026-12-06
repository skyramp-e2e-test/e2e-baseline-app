// Started from a Skyramp contract draft for POST /api/items.
import { test } from "@playwright/test";
import { checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { createItem, json, listItems, send, uniqueName } from "../support/app-api";

const expectedItemsPostResponseBody = `{
    "created_at": "2026-01-01T00:00:00.000Z",
    "id": 1,
    "name": "widget"
}`;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

test.describe("GET /api/items", () => {
  test("lists every item with id, name and created_at, ordered by id", async () => {
    const name = uniqueName("list");
    const created = json(await createItem(name));
    const items = await listItems();
    assert.ok(Array.isArray(items), "list is an array");
    for (const item of items) {
      assert.strictEqual(typeof item.id, "number");
      assert.strictEqual(typeof item.name, "string");
      assert.match(item.created_at, ISO);
    }
    for (let i = 1; i < items.length; i++) assert.ok(items[i].id > items[i - 1].id, "ids strictly ascending");
    const listed = items.find((i) => i.id === created.id);
    assert.deepStrictEqual(listed, { id: created.id, name, created_at: created.created_at });
  });
});

test.describe("POST /api/items", () => {
  test("a valid name creates the item, trimmed, and it is listed", async () => {
    const name = uniqueName("widget");
    const itemsPostResponse = await send({
      path: "/api/items",
      method: "POST",
      body: JSON.stringify({ name: `  ${name}  ` }),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
    const body = json(itemsPostResponse);
    assert.deepStrictEqual(Object.keys(body).sort(), ["created_at", "id", "name"]);
    assert.ok(Number.isInteger(body.id));
    assert.strictEqual(body.name, name, "name is trimmed");
    assert.match(body.created_at, ISO);
    const items = await listItems();
    assert.ok(items.some((i) => i.id === body.id && i.name === name), "created item is in GET /api/items");
  });
});
