// GET /api/items/count and GET /api/items, the list route it sits beside.
// The app has no route that deletes an item, so the items these tests create stay in the
// items table; their names start with "count-test-" or "list-test-" and a run-unique id.
import { test, expect, APIRequestContext } from "@playwright/test";
import { randomUUID } from "crypto";

const APP_BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The count tests compare counts before and after their own writes, so they must not run
// alongside each other.
test.describe.configure({ mode: "serial" });

async function readCount(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${APP_BASE_URL}/api/items/count`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(typeof body.count).toBe("number");
  return body.count;
}

async function readItems(request: APIRequestContext): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const response = await request.get(`${APP_BASE_URL}/api/items`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Array.isArray(body)).toBe(true);
  return body;
}

async function createItem(request: APIRequestContext, name: string) {
  const response = await request.post(`${APP_BASE_URL}/api/items`, { data: { name } });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body.name).toBe(name);
  return body;
}

test.describe("GET /api/items/count", () => {
  test("answers 200 without a session with exactly {count: <non-negative integer>}", async ({ request }) => {
    const response = await request.get(`${APP_BASE_URL}/api/items/count`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("equals the number of items GET /api/items returns", async ({ request }) => {
    const runId = randomUUID();
    await createItem(request, `count-test-${runId}-1`);
    await createItem(request, `count-test-${runId}-2`);

    const items = await readItems(request);
    const count = await readCount(request);
    expect(count).toBe(items.length);
  });

  test("rises by exactly one for each created item", async ({ request }) => {
    const runId = randomUUID();
    const c0 = await readCount(request);

    await createItem(request, `count-test-${runId}-a`);
    const c1 = await readCount(request);
    expect(c1).toBe(c0 + 1);

    await createItem(request, `count-test-${runId}-b`);
    await createItem(request, `count-test-${runId}-c`);
    const c3 = await readCount(request);
    expect(c3).toBe(c0 + 3);
  });

  test("does not change when POST /api/items is refused", async ({ request }) => {
    const c0 = await readCount(request);

    for (const data of [{}, { name: "   " }, { name: 123 }]) {
      const response = await request.post(`${APP_BASE_URL}/api/items`, { data });
      expect(response.status(), `POST /api/items ${JSON.stringify(data)}`).toBe(400);
      expect(await response.json()).toEqual({ error: "name is required" });
    }

    expect(await readCount(request)).toBe(c0);
  });

  test("repeated reads return the same count and change no items", async ({ request }) => {
    const itemsBefore = await readItems(request);
    const first = await readCount(request);
    const second = await readCount(request);
    const itemsAfter = await readItems(request);

    expect(second).toBe(first);
    expect(itemsAfter.length).toBe(itemsBefore.length);
  });
});

test.describe("GET /api/items", () => {
  test("still returns the item list, not the count object", async ({ request }) => {
    const name = `list-test-${randomUUID()}`;
    const created = await createItem(request, name);

    const response = await request.get(`${APP_BASE_URL}/api/items`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const items = await response.json();
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
    }
    const found = items.filter((item: { name: string }) => item.name === name);
    expect(found).toEqual([{ id: created.id, name, created_at: created.created_at }]);
  });
});
