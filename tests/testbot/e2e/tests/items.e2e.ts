// Started from a Skyramp contract draft for POST /api/items (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body, countWithList, added } from "../support/app-api";

test.describe("/api/items", () => {
  test("GET returns a JSON array of {id, name, created_at} ordered by id", async () => {
    const client = new SkyrampClient();
    // An item of its own, so the list is never empty.
    const name = `list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const createResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify({ name }),
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(createResponse.statusCode, 201);
    const created = body(createResponse);

    const listResponse = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
    assert.strictEqual(listResponse.statusCode, 200, "status code");
    assert.match(listResponse.responseHeaders?.["Content-Type"] || "", /application\/json/);
    const items = body(listResponse);
    assert.ok(Array.isArray(items), "body is an array");
    const mine = items.find((item: { id: number }) => item.id === created.id);
    assert.deepStrictEqual(mine, created, "the created item is listed as it was returned");
    for (const item of items) {
      assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
      assert.ok(Number.isInteger(item.id), "id is an integer");
      assert.strictEqual(typeof item.name, "string");
      assert.ok(!Number.isNaN(Date.parse(item.created_at)), "created_at is a timestamp");
    }
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].id > items[i - 1].id, "ids ascend");
    }
  });

  test("POST without a usable name returns 400 and stores nothing", async () => {
    const client = new SkyrampClient();
    const before = await countWithList(client);
    for (const requestBody of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
      const response = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify(requestBody),
        headers: { "Content-Type": "application/json" },
      });
      assert.strictEqual(response.statusCode, 400, `POST ${JSON.stringify(requestBody)} status`);
      assert.deepStrictEqual(body(response), { error: "name is required" }, `POST ${JSON.stringify(requestBody)} body`);
    }
    const after = await countWithList(client);
    // Other tests may add items at the same time; none of what was added may be one of these bodies.
    const gained = added(before.items, after.items);
    assert.ok(!gained.some((item) => item.name.trim() === "" || item.name === "123"), "no refused item was stored");
    assert.strictEqual(after.items.length, before.items.length + gained.length, "item list length unchanged by the refused creates");
  });
});
