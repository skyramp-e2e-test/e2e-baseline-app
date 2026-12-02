// GET /api/items/count answers {"count": <integer>}, the number of items stored.
// Other test files may add items at the same time, so each comparison reads the list on both
// sides of the count and only compares once the list did not change in between.
import { test, expect } from "@skyramp/skyramp";
import type { APIRequestContext } from "@playwright/test";
import { appUrl, uniqueSuffix } from "../support/items-data";

type Item = { id: number; name: string };
type Snapshot = { ids: number[]; count: unknown };

async function listIds(request: APIRequestContext): Promise<number[]> {
  const response = await request.get(`${appUrl}/api/items`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as Item[]).map((item) => item.id);
}

async function readCount(request: APIRequestContext) {
  const response = await request.get(`${appUrl}/api/items/count`);
  return { status: response.status(), contentType: response.headers()["content-type"] || "", body: await response.json() };
}

/** The item ids and the count, read while no item was added. */
async function stableSnapshot(request: APIRequestContext): Promise<Snapshot> {
  let snapshot: Snapshot | undefined;
  await expect
    .poll(async () => {
      const before = await listIds(request);
      const { status, body } = await readCount(request);
      expect(status).toBe(200);
      const after = await listIds(request);
      if (before.length !== after.length) return false;
      snapshot = { ids: after, count: body.count };
      return true;
    }, { timeout: 15000 })
    .toBe(true);
  return snapshot as Snapshot;
}

test.describe("GET /api/items/count", () => {
  test("answers 200 JSON with only a count equal to the number of listed items", async ({ request }) => {
    const { status, contentType, body } = await readCount(request);
    expect(status).toBe(200);
    expect(contentType).toContain("application/json");
    expect(Object.keys(body)).toEqual(["count"]);

    const snapshot = await stableSnapshot(request);
    expect(snapshot.count).toBe(snapshot.ids.length);
  });

  test("count is a non-negative JSON integer, not a string", async ({ request }) => {
    const { status, body } = await readCount(request);
    expect(status).toBe(200);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("adding an item raises the count by exactly one", async ({ request }) => {
    const before = await stableSnapshot(request);
    const created = await request.post(`${appUrl}/api/items`, { data: { name: `count-${uniqueSuffix()}` } });
    expect(created.status()).toBe(201);
    const createdId = ((await created.json()) as Item).id;

    const after = await stableSnapshot(request);
    expect(after.ids).toContain(createdId);
    const addedByOthers = after.ids.filter((id) => !before.ids.includes(id) && id !== createdId).length;
    expect(after.count).toBe((before.count as number) + 1 + addedByOthers);
    expect(after.count).toBe(after.ids.length);
  });

  test("a refused item does not change the count", async ({ request }) => {
    const before = await stableSnapshot(request);

    const blank = await request.post(`${appUrl}/api/items`, { data: { name: "   " } });
    expect(blank.status()).toBe(400);
    expect(await blank.json()).toEqual({ error: "name is required" });
    const missing = await request.post(`${appUrl}/api/items`, { data: {} });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "name is required" });

    const after = await stableSnapshot(request);
    const addedByOthers = after.ids.filter((id) => !before.ids.includes(id)).length;
    expect(after.count).toBe((before.count as number) + addedByOthers);
  });

  test("is readable without signing in, as the items list is", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    try {
      const list = await anonymous.get(`${appUrl}/api/items`);
      expect(list.status()).toBe(200);
      const countResponse = await anonymous.get(`${appUrl}/api/items/count`);
      expect(countResponse.status()).toBe(200);
      const body = await countResponse.json();
      expect(Object.keys(body)).toEqual(["count"]);
      expect(Number.isInteger(body.count)).toBe(true);
      expect((await anonymous.storageState()).cookies).toHaveLength(0);
    } finally {
      await anonymous.dispose();
    }
  });
});
