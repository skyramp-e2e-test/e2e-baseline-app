// GET /api/items/count (R2): the count of stored items as {"count": <integer>}.
import { test, expect } from "@playwright/test";
import { createItem, send, stableSnapshot, uniqueName, type Item } from "../support/items-api";

const newSince = (before: Item[], after: Item[]) => {
  const seen = new Set(before.map((i) => i.id));
  return after.filter((i) => !seen.has(i.id));
};

test.describe("GET /api/items/count", () => {
  test("count equals the number of items GET /api/items lists", async () => {
    const { items, countRead } = await stableSnapshot();
    expect(countRead.status).toBe(200);
    expect(countRead.contentType).toMatch(/^application\/json/);
    expect(Object.keys(countRead.body)).toEqual(["count"]);
    expect(countRead.body.count).toBe(items.length);
  });

  test("count is a non-negative integer JSON number", async () => {
    const res = await send("GET", "/api/items/count");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/^\{"count":\d+\}$/);
    expect(typeof res.body.count).toBe("number");
    expect(Number.isInteger(res.body.count)).toBe(true);
    expect(res.body.count).toBeGreaterThanOrEqual(0);
  });

  test("count goes up by exactly one when an item is created", async () => {
    const before = await stableSnapshot();
    const c0 = before.countRead.body.count;
    expect(c0).toBe(before.items.length);

    const name = uniqueName("count");
    const created = await createItem(name);
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(name);

    const after = await stableSnapshot();
    const c1 = after.countRead.body.count;
    const added = newSince(before.items, after.items);
    expect(added.filter((i) => i.name === name).map((i) => i.id)).toEqual([created.body.id]);
    // Items other test files added meanwhile are counted too; this create adds exactly one.
    const othersAdded = added.filter((i) => i.id !== created.body.id).length;
    expect(c1).toBe(c0 + 1 + othersAdded);
    expect(c1).toBe(after.items.length);
  });

  test("refused creates leave the count unchanged", async () => {
    const before = await stableSnapshot();
    const c0 = before.countRead.body.count;

    for (const body of [{}, { name: "   " }, { name: 123 }]) {
      const res = await send("POST", "/api/items", body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body, JSON.stringify(body)).toEqual({ error: "name is required" });
    }

    const after = await stableSnapshot();
    const added = newSince(before.items, after.items);
    // Nothing these refused requests sent was stored.
    expect(added.filter((i) => i.name.trim() === "" || i.name === "123")).toEqual([]);
    expect(after.countRead.body.count).toBe(c0 + added.length);
    expect(after.countRead.body.count).toBe(after.items.length);
  });

  test("reading the count twice gives the same value and changes nothing", async () => {
    const before = await stableSnapshot();
    const { items, countRead, repeatRead } = await stableSnapshot();
    expect(countRead.status).toBe(200);
    expect(repeatRead.status).toBe(200);
    expect(repeatRead.body.count).toBe(countRead.body.count);
    expect(countRead.body.count).toBe(items.length);
    // The reads themselves added nothing: the only items new since the earlier snapshot are other tests' tb- items.
    const added = newSince(before.items, items);
    expect(added.filter((i) => !i.name.startsWith("tb-"))).toEqual([]);
  });
});
