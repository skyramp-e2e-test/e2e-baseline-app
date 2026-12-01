// Shared calls to the app's items API for the Testbot tests.
// The app has no route that deletes an item, so items a test creates stay in the database;
// each test names its items uniquely and only asserts on what it made itself.
import { expect, type APIRequestContext } from "@playwright/test";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export interface ItemsSnapshot {
  count: number;
  items: Item[];
}

export async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${appUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

export async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${appUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count as number;
}

/**
 * GET /api/items/count read between two identical GET /api/items lists, so the count and the list are of the
 * same moment even while other tests add items. Retries until the list holds still around the count.
 */
export async function stableSnapshot(request: APIRequestContext): Promise<ItemsSnapshot> {
  let snapshot: ItemsSnapshot | undefined;
  await expect(async () => {
    const before = await listItems(request);
    const count = await readCount(request);
    const after = await listItems(request);
    expect(after.map((i) => i.id)).toEqual(before.map((i) => i.id));
    snapshot = { count, items: after };
  }).toPass({ timeout: 15_000 });
  return snapshot as ItemsSnapshot;
}

/** Items in `later` that were not in `earlier`. */
export function addedSince(earlier: ItemsSnapshot, later: ItemsSnapshot): Item[] {
  const seen = new Set(earlier.items.map((i) => i.id));
  return later.items.filter((i) => !seen.has(i.id));
}
