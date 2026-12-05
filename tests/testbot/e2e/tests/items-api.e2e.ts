// Started from a Skyramp contract draft for POST /api/items.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { bodyOf, listItems, send } from "../support/app-client";

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Items listed now whose id is above every id listed in `before`. */
async function itemsAddedSince(before: { id: number }[]) {
  const maxId = before.reduce((m, i) => Math.max(m, i.id), 0);
  return (await listItems()).filter((i) => i.id > maxId);
}

test.describe("items API", () => {
  test("GET /api/items returns the JSON list of items", async () => {
    const response = await send("GET", "/api/items");
    assert.strictEqual(response.statusCode, 200);
    const items = bodyOf<any[]>(response);
    assert.ok(Array.isArray(items));
    let previous = 0;
    for (const item of items) {
      assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
      assert.strictEqual(typeof item.id, "number");
      assert.strictEqual(typeof item.name, "string");
      assert.match(item.created_at, ISO);
      assert.ok(item.id > previous, "ids ascend");
      previous = item.id;
    }
  });

  test("a body that is not valid JSON, or is too large, is refused as a client error", async () => {
    const before = await listItems();
    const json = { "Content-Type": "application/json" };

    const malformed = await send("POST", "/api/items", { body: "{bad", headers: json });
    assert.strictEqual(malformed.statusCode, 400, "malformed JSON answers 400");
    assert.strictEqual(typeof bodyOf(malformed).error, "string", "with a JSON error");

    const notObject = await send("POST", "/api/items", { body: '"abc"', headers: json });
    assert.strictEqual(notObject.statusCode, 400, "a JSON string body answers 400");

    const big = "a".repeat(200000);
    const tooLarge = await send("POST", "/api/items", { body: JSON.stringify({ name: big }), headers: json });
    assert.strictEqual(tooLarge.statusCode, 413, "a 200 KB body answers 413");

    const added = await itemsAddedSince(before);
    assert.deepStrictEqual(added.filter((i) => i.name === big || i.name === "abc"), [], "nothing was stored");
  });

  test("malformed JSON to POST /api/items and POST /login is a client error, not a server error", async () => {
    const before = await listItems();
    const json = { "Content-Type": "application/json" };
    const items = await send("POST", "/api/items", { body: "{bad", headers: json });
    assert.strictEqual(items.statusCode, 400, "POST /api/items answers 400");
    const login = await send("POST", "/login", { body: "{bad", headers: json });
    assert.strictEqual(login.statusCode, 400, "POST /login answers 400");
    const after = await listItems();
    assert.deepStrictEqual(
      after.filter((i) => !before.some((b) => b.id === i.id) && i.name.includes("bad")),
      [],
      "nothing was stored",
    );
  });
});
