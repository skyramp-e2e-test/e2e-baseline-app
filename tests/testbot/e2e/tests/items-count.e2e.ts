// GET /api/items/count (R1): the number of items as {"count": <integer>}.
// Other test files may add items at the same time, so each count check compares the count's change with the
// change in GET /api/items over the same window, and finds this test's own items by the names it sent.
import { test, expect } from "@skyramp/skyramp";
import type { APIRequestContext } from "@playwright/test";
import { appUrl, authHeaders, listItems, readCount, uniqueName, type Item } from "../support/items-api";

/** A count and a list read with no write landing between them: the count is read before and after the list. */
async function consistentSnapshot(request: APIRequestContext): Promise<{ count: number; items: Item[] }> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const before = await readCount(request);
    const items = await listItems(request);
    const after = await readCount(request);
    if (before === after) return { count: before, items };
  }
  throw new Error("items kept changing while the count was read");
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${appUrl}/api/items`, { headers: authHeaders(), data: { name } });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as Item;
  expect(body.name).toBe(name);
  return body;
}

test.describe("GET /api/items/count", () => {
  test("answers 200 with a JSON object holding a non-negative integer count", async ({ request }) => {
    const res = await request.get(`${appUrl}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("equals the number of items GET /api/items lists, before and after creating one", async ({ request }) => {
    const first = await consistentSnapshot(request);
    expect(first.count).toBe(first.items.length);

    const created = await createItem(request, uniqueName("testbot-count"));
    const second = await consistentSnapshot(request);
    expect(second.items.map((i) => i.id)).toContain(created.id);
    expect(second.count).toBe(second.items.length);
  });

  test("rises by exactly one for each item created", async ({ request }) => {
    const start = await consistentSnapshot(request);
    const startIds = new Set(start.items.map((i) => i.id));

    const one = await createItem(request, uniqueName("testbot-count"));
    const afterOne = await consistentSnapshot(request);
    const newAfterOne = afterOne.items.filter((i) => !startIds.has(i.id));
    expect(newAfterOne.map((i) => i.id)).toContain(one.id);
    // Only this test's item when nothing else writes; otherwise the others' items too, one each.
    expect(afterOne.count - start.count).toBe(newAfterOne.length);
    expect(afterOne.count).toBe(afterOne.items.length);

    const two = await createItem(request, uniqueName("testbot-count"));
    const three = await createItem(request, uniqueName("testbot-count"));
    const afterThree = await consistentSnapshot(request);
    const newAfterThree = afterThree.items.filter((i) => !startIds.has(i.id));
    expect(newAfterThree.map((i) => i.id)).toEqual(expect.arrayContaining([one.id, two.id, three.id]));
    expect(afterThree.count - start.count).toBe(newAfterThree.length);
    expect(afterThree.count).toBe(afterThree.items.length);
  });

  test("does not change when an item creation is rejected", async ({ request }) => {
    const start = await consistentSnapshot(request);
    const startIds = new Set(start.items.map((i) => i.id));

    for (const body of [{}, { name: "" }, { name: null }, { name: 5 }]) {
      const res = await request.post(`${appUrl}/api/items`, { headers: authHeaders(), data: body });
      expect(res.status(), `POST /api/items ${JSON.stringify(body)}`).toBe(400);
    }

    const end = await consistentSnapshot(request);
    const added = end.items.filter((i) => !startIds.has(i.id));
    // No rejected body left a row behind: none of the bodies sent could have made one of these names.
    expect(added.filter((i) => i.name === "" || i.name === null || i.name === "5")).toEqual([]);
    expect(end.count - start.count).toBe(added.length);
    expect(end.count).toBe(end.items.length);
  });

  test("reading the count changes nothing", async ({ request }) => {
    let result: { listBefore: Item[]; c1: number; c2: number; listAfter: Item[] } | undefined;
    for (let attempt = 0; attempt < 10 && !result; attempt += 1) {
      const listBefore = await listItems(request);
      const c1 = await readCount(request);
      const c2 = await readCount(request);
      const listAfter = await listItems(request);
      if (listAfter.length === listBefore.length) result = { listBefore, c1, c2, listAfter };
    }
    expect(result, "items kept changing while the count was read").toBeDefined();
    const { listBefore, c1, c2, listAfter } = result!;
    expect(c2).toBe(c1);
    expect(listAfter).toEqual(listBefore);
    expect(c1).toBe(listBefore.length);
  });
});
