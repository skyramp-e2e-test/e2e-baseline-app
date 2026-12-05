// Contract tests for GET /api/items/count (started from a Skyramp contract draft).
// The count must equal the number of items GET /api/items lists.
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { send, json, header, itemsCount, itemsList, createItem, uniqueName } from "../support/app-api";

// These tests compare the count with the whole list, so they run one at a time.
test.describe.configure({ mode: "serial" });

test.describe("GET /api/items/count", () => {
  test("answers JSON with only an integer count", async () => {
    const reply = await send({ path: "/api/items/count", method: "GET" });
    assert.strictEqual(reply.statusCode, 200, "status code");
    assert.ok((header(reply, "content-type") || "").includes("application/json"), "JSON content type");
    const body = json(reply);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body holds only count");
    assert.ok(Number.isInteger(body.count), "count is an integer, not a string");
    assert.ok(body.count >= 0, "count is not negative");
  });

  test("equals the length of the item list", async () => {
    await createItem(uniqueName("count-seed"));
    const before = await itemsList();
    const reply = await send({ path: "/api/items/count", method: "GET" });
    assert.strictEqual(reply.statusCode, 200, "status code");
    const count = json(reply).count;
    assert.strictEqual(typeof count, "number", "count is a number");
    assert.ok(Number.isInteger(count), "count is an integer");
    assert.strictEqual(count, before.length, "count equals the item list length");
  });

  test("is stable across repeated reads and equals the list length", async () => {
    const first = await itemsCount();
    const second = await itemsCount();
    const list = await itemsList();
    assert.strictEqual(second, first, "two reads with no writes agree");
    assert.strictEqual(second, list.length, "count equals the item list length");
  });

  test("rises by exactly one after a created item", async () => {
    const name = uniqueName("count-probe");
    const c0 = await itemsCount();
    const created = await createItem(name);
    const c1 = await itemsCount();
    const list = await itemsList();
    assert.strictEqual(c1, c0 + 1, "count rose by exactly one");
    assert.strictEqual(list.length, c1, "list length equals the count");
    assert.ok(list.some((i) => i.id === created.id && i.name === name), "list holds the created item");
  });

  test("is unchanged by a refused create", async () => {
    const c0 = await itemsCount();
    for (const body of [{}, { name: "   " }]) {
      const reply = await send({ path: "/api/items", method: "POST", body });
      assert.strictEqual(reply.statusCode, 400, `POST ${JSON.stringify(body)} status`);
      assert.deepStrictEqual(json(reply), { error: "name is required" }, "refusal message");
    }
    const c1 = await itemsCount();
    const list = await itemsList();
    assert.strictEqual(c1, c0, "count unchanged after refused creates");
    assert.strictEqual(c1, list.length, "count equals the item list length");
  });

  test("tracks a sequence of creates and a refusal", async () => {
    const names = [uniqueName("count-seq-a"), uniqueName("count-seq-b")];
    const c0 = await itemsCount();
    for (const name of names) await createItem(name);
    const refused = await send({ path: "/api/items", method: "POST", body: { name: "  " } });
    assert.strictEqual(refused.statusCode, 400, "blank name refused");
    const c1 = await itemsCount();
    const list = await itemsList();
    assert.strictEqual(c1, c0 + 2, "count rose by the two created items");
    assert.strictEqual(list.length, c1, "list length equals the count");
    for (const name of names) assert.ok(list.some((i) => i.name === name), `list holds ${name}`);
  });
});
