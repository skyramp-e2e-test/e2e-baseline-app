// Functional tests for GET /api/items/count against the running app.
// Items created here cannot be deleted: the app has no DELETE route for items.
import { test, expect, type APIRequestContext, type APIResponse } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The cases read a shared count, so they run one after another.
test.describe.configure({ mode: "serial" });

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to sign in`);
  return value;
}

function uniqueName(label: string): string {
  return `count-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${label}`;
}

async function readCount(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${APP_URL}/api/items/count`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function createItem(request: APIRequestContext, name: string): Promise<APIResponse> {
  const response = await request.post(`${APP_URL}/api/items`, { data: { name } });
  expect(response.status()).toBe(201);
  expect((await response.json()).name).toBe(name);
  return response;
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items GET /api/items lists", async ({ request }) => {
    await createItem(request, uniqueName("listed"));

    const listResponse = await request.get(`${APP_URL}/api/items`);
    expect(listResponse.status()).toBe(200);
    const items = await listResponse.json();
    expect(Array.isArray(items)).toBe(true);

    const response = await request.get(`${APP_URL}/api/items/count`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBe(items.length);
  });

  test("each created item raises the count by exactly one", async ({ request }) => {
    const before = await readCount(request);
    const first = uniqueName("1");
    const second = uniqueName("2");

    await createItem(request, first);
    expect(await readCount(request)).toBe(before + 1);

    await createItem(request, second);
    expect(await readCount(request)).toBe(before + 2);

    const items: Array<{ name: string }> = await (await request.get(`${APP_URL}/api/items`)).json();
    expect(items.length).toBe(before + 2);
    expect(items.map((item) => item.name)).toEqual(expect.arrayContaining([first, second]));
  });

  test("a refused creation leaves the count unchanged", async ({ request }) => {
    const before = await readCount(request);

    for (const payload of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
      const response = await request.post(`${APP_URL}/api/items`, { data: payload });
      expect(response.status(), JSON.stringify(payload)).toBe(400);
      expect(await response.json(), JSON.stringify(payload)).toEqual({ error: "name is required" });
    }

    expect(await readCount(request)).toBe(before);
  });

  test("count is readable without signing in, the same as when signed in", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    const signedIn = await playwright.request.newContext();
    try {
      const anonymousResponse = await anonymous.get(`${APP_URL}/api/items/count`);
      expect(anonymousResponse.status()).toBe(200);
      const anonymousBody = await anonymousResponse.json();
      expect(Number.isInteger(anonymousBody.count)).toBe(true);

      const login = await signedIn.post(`${APP_URL}/login`, {
        form: { email: requiredEnv("SKYRAMP_UI_USERNAME"), password: requiredEnv("SKYRAMP_UI_PASSWORD") },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get(`${APP_URL}/api/me`);
      expect(me.status()).toBe(200);

      const signedInResponse = await signedIn.get(`${APP_URL}/api/items/count`);
      expect(signedInResponse.status()).toBe(200);
      expect(await signedInResponse.json()).toEqual({ count: anonymousBody.count });
    } finally {
      await anonymous.dispose();
      await signedIn.dispose();
    }
  });

  test("count route leaves the item list and unknown subpaths as they were", async ({ request }) => {
    const list = await request.get(`${APP_URL}/api/items`);
    expect(list.status()).toBe(200);
    expect(Array.isArray(await list.json())).toBe(true);

    const count = await request.get(`${APP_URL}/api/items/count`);
    expect(count.status()).toBe(200);
    const countBody = await count.json();
    expect(Array.isArray(countBody)).toBe(false);
    expect(Object.keys(countBody)).toEqual(["count"]);

    const unknown = await request.get(`${APP_URL}/api/items/counts`);
    expect(unknown.status()).toBe(404);
    expect(await unknown.json()).toEqual({ error: "Not found" });
  });
});
