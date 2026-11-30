import { test, expect, request as playwrightRequest, APIRequestContext } from "@playwright/test";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

type Item = { id: number; name: string; created_at: string };

let api: APIRequestContext;

test.beforeEach(async () => {
  // No cookie: every request here is anonymous.
  api = await playwrightRequest.newContext({ baseURL: BASE_URL });
});

test.afterEach(async () => {
  await api.dispose();
});

async function readCount(): Promise<number> {
  const response = await api.get("/api/items/count");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^application\/json/);
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function readItems(): Promise<Item[]> {
  const response = await api.get("/api/items");
  expect(response.status()).toBe(200);
  const items = await response.json();
  expect(Array.isArray(items)).toBe(true);
  return items;
}

test.describe("GET /api/items/count", () => {
  test("answers an anonymous caller with the number of items GET /api/items lists", async () => {
    const items = await readItems();
    const count = await readCount();
    expect(count).toBe(items.length);
  });

  test("rises by exactly one when an item is created, and the new item is listed last", async () => {
    const c0 = await readCount();
    const name = `count-probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const created = await api.post("/api/items", { data: { name } });
    expect(created.status()).toBe(201);
    const item = await created.json();
    expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
    expect(Number.isInteger(item.id)).toBe(true);
    expect(item.name).toBe(name);
    expect(Number.isNaN(Date.parse(item.created_at))).toBe(false);

    const c1 = await readCount();
    expect(c1).toBe(c0 + 1);
    // Reading the count does not change it.
    expect(await readCount()).toBe(c1);
    expect(await readCount()).toBe(c1);

    const items = await readItems();
    expect(items.length).toBe(c1);
    expect(items[items.length - 1]).toEqual(item);
    const ids = items.map((i) => i.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  test("does not change when a create is refused for a missing or blank name", async () => {
    const c0 = await readCount();

    const missing = await api.post("/api/items", { data: {} });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "name is required" });

    const blank = await api.post("/api/items", { data: { name: "   " } });
    expect(blank.status()).toBe(400);
    expect(await blank.json()).toEqual({ error: "name is required" });

    expect(await readCount()).toBe(c0);
    expect((await readItems()).length).toBe(c0);
  });
});
