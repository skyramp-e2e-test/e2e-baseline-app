// GET /api/items/count answers {"count": <integer>}, the number of items stored.
import { test, expect, type APIRequestContext } from "@playwright/test";
import { createItem, getCount, listItems, uniqueName } from "../support/items-api";

/** Another test wrote items between two reads, so the reads cannot be compared: the attempt is made again. */
class ForeignWrite extends Error {}

/** Runs `attempt` again, up to five times, only when another test's write landed between its reads. */
async function withoutForeignWrites(attempt: () => Promise<void>): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      return await attempt();
    } catch (err) {
      if (!(err instanceof ForeignWrite) || i === 5) throw err;
    }
  }
}

async function readCount(request: APIRequestContext): Promise<number> {
  const response = await getCount(request);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

/** The list, the count and the list again; the count is comparable with the list only when both lists agree. */
async function countBetweenLists(request: APIRequestContext): Promise<{ count: number; ids: number[] }> {
  const before = (await listItems(request)).map((item) => item.id);
  const count = await readCount(request);
  const after = (await listItems(request)).map((item) => item.id);
  if (before.join(",") !== after.join(",")) throw new ForeignWrite("items changed while counting");
  return { count, ids: after };
}

function added(from: number[], to: number[]): number[] {
  const known = new Set(from);
  return to.filter((id) => !known.has(id));
}

test.describe("GET /api/items/count", () => {
  test("answers 200 with a JSON object holding a non-negative integer count", async ({ request }) => {
    const response = await getCount(request);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("answers only the count object, never the items array", async ({ request }) => {
    const response = await getCount(request);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Array.isArray(body)).toBe(false);
    expect(Object.keys(body)).toEqual(["count"]);
  });

  test("count equals the number of items GET /api/items lists", async ({ request }) => {
    await withoutForeignWrites(async () => {
      const { count, ids } = await countBetweenLists(request);
      expect(count).toBe(ids.length);
    });
  });

  test("a created item raises the count by one and a refused create leaves it unchanged", async ({ request }) => {
    await withoutForeignWrites(async () => {
      const start = await countBetweenLists(request);

      const name = uniqueName("count");
      const created = await createItem(request, { name });
      expect(created.status()).toBe(201);
      const createdId = (await created.json()).id;
      const afterCreate = await countBetweenLists(request);
      if (added(start.ids, afterCreate.ids).join(",") !== String(createdId)) throw new ForeignWrite("another test created items");
      expect(afterCreate.count).toBe(start.count + 1);

      const refused = await createItem(request, {});
      expect(refused.status()).toBe(400);
      const afterRefused = await countBetweenLists(request);
      if (afterRefused.ids.join(",") !== afterCreate.ids.join(",")) throw new ForeignWrite("another test created items");
      expect(afterRefused.count).toBe(start.count + 1);
    });
  });

  test("count follows two creates and matches the list after each", async ({ request }) => {
    await withoutForeignWrites(async () => {
      const start = await countBetweenLists(request);
      let previous = start;
      for (const step of [1, 2]) {
        const created = await createItem(request, { name: uniqueName(`count${step}`) });
        expect(created.status()).toBe(201);
        const createdId = (await created.json()).id;
        const now = await countBetweenLists(request);
        if (added(previous.ids, now.ids).join(",") !== String(createdId)) throw new ForeignWrite("another test created items");
        expect(now.count).toBe(start.count + step);
        expect(now.count).toBe(now.ids.length);
        previous = now;
      }
    });
  });
});
