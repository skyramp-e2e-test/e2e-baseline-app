// Started from a Skyramp contract draft for POST /api/items.
import { test, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { body, createItem, listItems, newClient, send, unique } from "../support/http";

const expectedItemsPostResponseBody = `{
  "created_at": "2026-12-05T18:00:00.000Z",
  "id": 7,
  "name": "widget"
}`;

test.describe("items API", () => {
  test("POST /api/items creates an item with the trimmed name", async () => {
    const client = newClient();
    const name = unique("widget");
    const itemsPostResponse = await createItem(client, `  ${name}  `);
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
    const created = body(itemsPostResponse);
    assert.strictEqual(created.name, name, "name is trimmed");
    assert.ok(Number.isInteger(created.id), "id is an integer");
    assert.ok(!Number.isNaN(Date.parse(created.created_at)), "created_at is a timestamp");

    const stored = (await listItems(client)).find((item) => item.id === created.id);
    assert.deepStrictEqual(stored, created, "the created item is stored as returned");
  });

  test("POST /api/items without a usable name returns 400 and stores nothing", async () => {
    const client = newClient();
    const bodies: unknown[] = [{}, { name: "" }, { name: "   " }, { name: 123 }];
    const before = await listItems(client);
    for (const requestBody of bodies) {
      const resp = await send(client, "POST", "/api/items", { body: requestBody });
      assert.strictEqual(resp.statusCode, 400, `status for ${JSON.stringify(requestBody)}`);
      assert.deepStrictEqual(body(resp), { error: "name is required" }, `error for ${JSON.stringify(requestBody)}`);
    }
    const after = await listItems(client);
    const beforeIds = new Set(before.map((item) => item.id));
    const stored = after.filter((item) => !beforeIds.has(item.id) && (item.name.trim() === "" || item.name === "123"));
    assert.deepStrictEqual(stored, [], "no refused body was stored");
  });

  test("a malformed JSON body is refused with 400, not a server error", async () => {
    const client = newClient();
    const before = await listItems(client);
    const resp = await send(client, "POST", "/api/items", { raw: "{bad", headers: { "Content-Type": "application/json" } });
    assert.strictEqual(resp.statusCode, 400, "POST /api/items with malformed JSON");
    const after = await listItems(client);
    const beforeIds = new Set(before.map((item) => item.id));
    assert.deepStrictEqual(after.filter((item) => item.name.includes("{bad") && !beforeIds.has(item.id)), [], "nothing stored");

    const ping = await send(client, "GET", "/api/ping", { raw: "{bad", headers: { "Content-Type": "application/json" } });
    assert.ok(ping.statusCode < 500, `GET /api/ping with malformed JSON answered ${ping.statusCode}`);
    if (ping.statusCode !== 400) {
      assert.strictEqual(ping.statusCode, 200, "GET /api/ping answers 400 or 200");
      assert.deepStrictEqual(body(ping), { pong: true });
    }
  });
});
