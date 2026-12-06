// POST /api/items and GET /api/items. Started from a Skyramp contract draft.
// Items have no delete route, so the item the create test makes stays (named item-<uuid>).
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { randomUUID } from "crypto";
import { APP_URL, authHeaders, json, listItems } from "../support/services";

test("POST /api/items creates a trimmed item that GET /api/items lists in id order", async () => {
  const client = new SkyrampClient();
  const name = `item-${randomUUID()}`;
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: `  ${name}  ` }),
    headers: authHeaders({ "Content-Type": "application/json" }),
  });

  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = json(itemsPostResponse);
  assert.deepStrictEqual(Object.keys(created).sort(), ["created_at", "id", "name"]);
  assert.strictEqual(created.name, name, "name is trimmed");
  assert.ok(Number.isInteger(created.id), "id is an integer");
  assert.ok(!Number.isNaN(Date.parse(created.created_at)), "created_at is a timestamp");

  const items = await listItems();
  const listed = items.filter((item) => item.id === created.id);
  assert.strictEqual(listed.length, 1, "the created item is listed once");
  assert.strictEqual(listed[0].name, name, "listed with the trimmed name");
  const ids = items.map((item) => item.id);
  assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), "list is ordered by ascending id");
});

test("POST /api/items with a malformed JSON body is refused with 400, not a server error", async () => {
  // SkyrampClient validates a JSON body before sending it, so the malformed body goes out through fetch.
  const response = await fetch(`${APP_URL}/api/items`, {
    method: "POST",
    body: '{"name": "broken"',
    headers: authHeaders({ "Content-Type": "application/json" }),
  });
  assert.strictEqual(response.status, 400, "status code");
});
