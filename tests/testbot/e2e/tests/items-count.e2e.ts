import { test, expect, APIRequestContext } from "@playwright/test";

// GET /api/items/count: {"count": N}, N the number of stored items (the length of GET /api/items).
// The app has no route to delete an item: the items these tests create stay, named "count-probe-<run>-...".
const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function readCount(request: APIRequestContext, route = "/api/items/count"): Promise<number> {
  const response = await request.get(`${BASE_URL}${route}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^application\/json/);
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  return body.count;
}

async function listItems(request: APIRequestContext): Promise<Array<{ id: number; name: string }>> {
  const response = await request.get(`${BASE_URL}/api/items`);
  expect(response.status()).toBe(200);
  const items = await response.json();
  expect(Array.isArray(items)).toBe(true);
  return items;
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items GET /api/items lists", async ({ request }) => {
    const items = await listItems(request);
    const count = await readCount(request);
    expect(count).toBe(items.length);
  });

  test("count is a non-negative JSON integer and the only key", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/api/items/count`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("creating an item raises count by exactly one each time", async ({ request }) => {
    const c0 = await readCount(request);

    const nameA = `count-probe-${RUN}-a`;
    const createdA = await request.post(`${BASE_URL}/api/items`, { data: { name: nameA } });
    expect(createdA.status()).toBe(201);
    expect((await createdA.json()).name).toBe(nameA);
    expect(await readCount(request)).toBe(c0 + 1);

    const nameB = `count-probe-${RUN}-b`;
    const createdB = await request.post(`${BASE_URL}/api/items`, { data: { name: nameB } });
    expect(createdB.status()).toBe(201);
    expect((await createdB.json()).name).toBe(nameB);
    expect(await readCount(request)).toBe(c0 + 2);

    const items = await listItems(request);
    expect(items.map((item) => item.name)).toEqual(expect.arrayContaining([nameA, nameB]));
    expect(await readCount(request)).toBe(items.length);
  });

  test("a refused create leaves count unchanged", async ({ request }) => {
    const c0 = await readCount(request);

    const missingName = await request.post(`${BASE_URL}/api/items`, { data: {} });
    expect(missingName.status()).toBe(400);
    expect(await missingName.json()).toEqual({ error: "name is required" });

    const blankName = await request.post(`${BASE_URL}/api/items`, { data: { name: "   " } });
    expect(blankName.status()).toBe(400);
    expect(await blankName.json()).toEqual({ error: "name is required" });

    expect(await readCount(request)).toBe(c0);
  });

  test("answers without sign-in", async ({ request }) => {
    // The request context carries no session cookie.
    const response = await request.get(`${BASE_URL}/api/items/count`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("the count route answers /api/items/count and /api/items/count/, not a 404", async ({ request }) => {
    for (const route of ["/api/items/count", "/api/items/count/"]) {
      const response = await request.get(`${BASE_URL}${route}`);
      expect(response.status(), route).toBe(200);
      const body = await response.json();
      expect(body, route).not.toEqual({ error: "Not found" });
      expect(Object.keys(body), route).toEqual(["count"]);
      expect(Number.isInteger(body.count), route).toBe(true);
    }
  });
});
