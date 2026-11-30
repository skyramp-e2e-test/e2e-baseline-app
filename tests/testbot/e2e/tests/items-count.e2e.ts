import { test, expect, APIRequestContext } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

type Item = { id: number; name: string; created_at: string };

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const response = await request.get(`${APP_URL}/api/items`);
  expect(response.status()).toBe(200);
  return response.json();
}

async function readCount(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${APP_URL}/api/items/count`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const response = await request.post(`${APP_URL}/api/items`, { data: { name } });
  expect(response.status()).toBe(201);
  const item = await response.json();
  expect(item.name).toBe(name);
  return item;
}

function uniqueName(label: string) {
  return `count-probe-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

test.describe("GET /api/items/count", () => {
  test("is an integer equal to the number of items listed", async ({ request }) => {
    const before = await listItems(request);
    const count = await readCount(request);
    const after = await listItems(request);
    expect(after.length).toBe(before.length);
    expect(count).toBe(before.length);
  });

  test("rises by one per created item and is unchanged by a refused create", async ({ request }) => {
    const c0 = await readCount(request);

    const first = await createItem(request, uniqueName("first"));
    const c1 = await readCount(request);
    expect(c1).toBe(c0 + 1);
    const listAfterFirst = await listItems(request);
    expect(c1).toBe(listAfterFirst.length);
    expect(listAfterFirst.map((i) => i.id)).toContain(first.id);

    const refused = await request.post(`${APP_URL}/api/items`, { data: { name: "   " } });
    expect(refused.status()).toBe(400);
    expect(await refused.json()).toEqual({ error: "name is required" });
    const c2 = await readCount(request);
    expect(c2).toBe(c0 + 1);
    expect(c2).toBe((await listItems(request)).length);

    const second = await createItem(request, uniqueName("second"));
    const third = await createItem(request, uniqueName("third"));
    const c3 = await readCount(request);
    expect(c3).toBe(c0 + 3);
    const listAfterAll = await listItems(request);
    expect(c3).toBe(listAfterAll.length);
    expect(listAfterAll.map((i) => i.id)).toEqual(expect.arrayContaining([first.id, second.id, third.id]));
  });

  test("needs no sign-in", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    try {
      const count = await readCount(anonymous);
      expect(count).toBe((await listItems(anonymous)).length);
    } finally {
      await anonymous.dispose();
    }
  });
});
