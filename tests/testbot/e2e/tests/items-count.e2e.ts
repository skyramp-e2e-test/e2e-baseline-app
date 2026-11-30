// GET /api/items/count: answers with the number of items stored, as JSON {"count": <integer>}.
import { test, expect, APIRequestContext } from "@playwright/test";
import { randomUUID } from "crypto";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The app has no route that deletes an item, so the items these tests create stay behind;
// their names start with "count-seed-" or "count-inc-" and end in a run-unique uuid.

async function readCount(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${BASE_URL}/api/items/count`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function createItem(request: APIRequestContext, name: string) {
  const response = await request.post(`${BASE_URL}/api/items`, { data: { name } });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body.name).toBe(name);
  expect(Number.isInteger(body.id)).toBe(true);
  return body;
}

test.describe("GET /api/items/count", () => {
  test("answers 200 with JSON whose only field, count, is a non-negative integer", async ({ request }) => {
    const response = await request.get(`${BASE_URL}/api/items/count`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("count equals the number of items the list endpoint returns", async ({ request }) => {
    const first = await createItem(request, `count-seed-${randomUUID()}`);
    const second = await createItem(request, `count-seed-${randomUUID()}`);

    const listResponse = await request.get(`${BASE_URL}/api/items`);
    const count = await readCount(request);

    expect(listResponse.status()).toBe(200);
    const list = await listResponse.json();
    expect(Array.isArray(list)).toBe(true);
    const names = list.map((item: { name: string }) => item.name);
    expect(names).toContain(first.name);
    expect(names).toContain(second.name);
    expect(count).toBe(list.length);
    expect(count).toBeGreaterThanOrEqual(2);
  });

  test("creating an item raises the count by exactly one and reads alone do not change it", async ({ request }) => {
    const c0 = await readCount(request);
    expect(await readCount(request)).toBe(c0);

    await createItem(request, `count-inc-${randomUUID()}`);
    expect(await readCount(request)).toBe(c0 + 1);

    await createItem(request, `count-inc-${randomUUID()}`);
    expect(await readCount(request)).toBe(c0 + 2);
  });

  test("a create rejected for a missing or blank name leaves the count unchanged", async ({ request }) => {
    const c0 = await readCount(request);

    const missing = await request.post(`${BASE_URL}/api/items`, { data: {} });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "name is required" });

    const blank = await request.post(`${BASE_URL}/api/items`, { data: { name: "   " } });
    expect(blank.status()).toBe(400);
    expect(await blank.json()).toEqual({ error: "name is required" });

    expect(await readCount(request)).toBe(c0);
  });
});
