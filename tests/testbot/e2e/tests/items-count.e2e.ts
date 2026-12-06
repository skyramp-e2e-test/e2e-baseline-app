// Started from a Skyramp integration draft (GET count, POST item, GET count, GET items).
import { test, expect } from "@playwright/test";
import { uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { createItem, json, listItems, send, uniqueName, type ApiResponse } from "../support/app-api";

async function getCount(): Promise<number> {
  const r = await send({ path: "/api/items/count", method: "GET" });
  assert.strictEqual(r.statusCode, 200, "GET /api/items/count status code");
  const body = json(r);
  assert.deepStrictEqual(Object.keys(body), ["count"], "count body has only the count field");
  assert.strictEqual(typeof body.count, "number", "count is a number, not a string");
  return body.count;
}

/**
 * Reads count, list, count. Other test files may create items at the same time, so a read where the two counts
 * differ is retried; when they agree, nothing was written in between and the list is the same snapshot.
 */
async function consistentSnapshot() {
  let snapshot: { first: number; items: Awaited<ReturnType<typeof listItems>>; second: number } | undefined;
  await expect(async () => {
    const first = await getCount();
    const items = await listItems();
    const second = await getCount();
    expect(first, "no write landed between the two count reads").toBe(second);
    snapshot = { first, items, second };
  }).toPass({ timeout: 15000 });
  return snapshot!;
}

async function expectCreated(r: ApiResponse, name: string) {
  assert.strictEqual(r.statusCode, 201, `create ${name}: ${r.responseBody}`);
  const body = json(r);
  assert.strictEqual(body.name, name);
  return body.id as number;
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items GET /api/items returns", async () => {
    const { first, items } = await consistentSnapshot();
    assert.strictEqual(first, items.length, "count equals the length of GET /api/items");
  });

  test("count is stable across repeated reads and equals the list length", async () => {
    const { first, second, items } = await consistentSnapshot();
    assert.strictEqual(first, second, "two consecutive reads give the same count");
    assert.strictEqual(first, items.length, "count equals the length of GET /api/items");
  });

  test("count is a non-negative integer equal to the number of stored items", async () => {
    const r = await send({ path: "/api/items/count", method: "GET" });
    assert.strictEqual(r.statusCode, 200, "status code");
    expect(r.responseBody).toMatch(/^\{"count":\d+\}$/);
    const { first: count, items } = await consistentSnapshot();
    assert.ok(Number.isInteger(count) && count >= 0, "count is a non-negative integer");
    assert.strictEqual(count, items.length, "count equals the number of stored items");
  });

  test("one successful create raises the count by exactly one and it still equals the list length", async () => {
    await expect(async () => {
      const before = await getCount();
      const name = uniqueSuffix("cnt");
      await expectCreated(await createItem(name), name);
      const after = await getCount();
      const items = await listItems();
      const afterAgain = await getCount();
      expect(after, "no other write landed during the check").toBe(afterAgain);
      assert.ok(items.some((i) => i.name === name), "created item is listed");
      assert.strictEqual(after, before + 1, "count goes up by exactly one after the create");
      assert.strictEqual(after, items.length, "count equals the length of GET /api/items after the create");
    }).toPass({ timeout: 20000 });
  });

  test("two successful creates raise the count by two and it equals the list length", async () => {
    await expect(async () => {
      const before = await getCount();
      for (const name of [uniqueName("cnt-a"), uniqueName("cnt-b")]) {
        await expectCreated(await createItem(name), name);
      }
      const after = await getCount();
      const items = await listItems();
      expect(await getCount(), "no other write landed during the check").toBe(after);
      assert.strictEqual(after, before + 2, "count goes up by two");
      assert.strictEqual(after, items.length, "count equals the length of GET /api/items");
    }).toPass({ timeout: 20000 });
  });

  test("three creates in a row: the count tracks each one", async () => {
    await expect(async () => {
      const before = await getCount();
      const names = [uniqueName("cnt-1"), uniqueName("cnt-2"), uniqueName("cnt-3")];
      for (const name of names) await expectCreated(await createItem(name), name);
      const after = await getCount();
      const items = await listItems();
      expect(await getCount(), "no other write landed during the check").toBe(after);
      for (const name of names) assert.ok(items.some((i) => i.name === name), `${name} is listed`);
      assert.strictEqual(after, before + 3, "count goes up by three");
      assert.strictEqual(after, items.length, "count equals the length of GET /api/items");
    }).toPass({ timeout: 30000 });
  });

  test("a rejected create (missing or blank name) does not change the count", async () => {
    await expect(async () => {
      const before = await getCount();
      for (const body of ["{}", '{"name":"   "}']) {
        const r = await send({ path: "/api/items", method: "POST", body, headers: { "Content-Type": "application/json" } });
        assert.strictEqual(r.statusCode, 400, `POST ${body} status`);
        assert.deepStrictEqual(json(r), { error: "name is required" });
      }
      const after = await getCount();
      const items = await listItems();
      expect(await getCount(), "no other write landed during the check").toBe(after);
      assert.strictEqual(after, before, "count unchanged by rejected creates");
      assert.strictEqual(after, items.length, "count equals the length of GET /api/items");
    }).toPass({ timeout: 20000 });
  });

  test("a malformed JSON body is refused with 400, not a server error, and stores nothing", async () => {
    let r: ApiResponse | undefined;
    await expect(async () => {
      const before = await getCount();
      r = await send({ path: "/api/items", method: "POST", body: "not json", headers: { "Content-Type": "application/json" } });
      const after = await getCount();
      assert.strictEqual(after, before, "count unchanged: nothing stored");
    }).toPass({ timeout: 15000 });
    assert.strictEqual(r!.statusCode, 400, `malformed JSON status: ${r!.responseBody}`);
  });
});

test.describe("POST /api/items then GET /api/items/count", () => {
  test("count equals the list length after the create and the created id is listed", async () => {
    const name = uniqueName("cnt2");
    const id = await expectCreated(await createItem(name), name);
    assert.ok(Number.isInteger(id), "created item has a numeric id");
    const { first: count, items } = await consistentSnapshot();
    assert.ok(items.some((i) => i.id === id && i.name === name), "created id is in GET /api/items");
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items after the create");
  });
});
