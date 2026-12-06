// GET /api/items and POST /api/items.
// Started from Skyramp draft items.spec.js (POST /api/items -> GET /api/items -> POST /api/items {}).
import { test } from "@playwright/test";
import assert from "assert";
import { createItem, json, listItems, postJson, send, uniqueName } from "../support/app-api";

test.describe("items API", () => {
  test("GET /api/items lists items in id order, including a newly created one", async () => {
    const name = uniqueName("list");
    const created = await createItem(name);
    const res = await send("GET", "/api/items");
    assert.strictEqual(res.statusCode, 200);
    const items = json(res);
    assert.ok(Array.isArray(items), "body is an array");
    for (let i = 1; i < items.length; i++) assert.ok(items[i].id > items[i - 1].id, "ids ascend");
    for (const it of items) {
      assert.strictEqual(typeof it.id, "number");
      assert.strictEqual(typeof it.name, "string");
      assert.ok(!Number.isNaN(Date.parse(it.created_at)), "created_at is a date");
    }
    assert.deepStrictEqual(items.find((i: any) => i.id === created.id), {
      id: created.id,
      name,
      created_at: created.created_at,
    });
  });

  test("POST /api/items creates the item with its name trimmed", async () => {
    const name = uniqueName("trim");
    const res = await postJson("/api/items", { name: `  ${name}  ` });
    assert.strictEqual(res.statusCode, 201);
    const body = json(res);
    assert.strictEqual(body.name, name);
    assert.strictEqual(typeof body.id, "number");
    assert.ok(!Number.isNaN(Date.parse(body.created_at)), "created_at is a date");
    const listed = (await listItems()).find((i) => i.id === body.id);
    assert.strictEqual(listed?.name, name);
  });

  test("POST /api/items with a malformed JSON body is a 400 client error", async () => {
    const res = await send("POST", "/api/items", {
      body: "{bad json",
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(res.statusCode, 400, `malformed JSON answered ${res.statusCode} ${res.responseBody}`);
    assert.deepStrictEqual(Object.keys(json(res)), ["error"], "answered with an error body");
  });
});
