// API tests for item creation (name trimming, EWA-7 AC1) and GET /api/items/count.
// The app has no route to delete items, so items these tests create stay in the app;
// each is named with the "Testbot API" prefix and a run-unique suffix.
import { test, expect, type APIRequestContext } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP || "http://localhost:3000";

type Item = { id: number; name: string; created_at: string };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to the seeded user's login`);
  return value;
}

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${baseUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

test.describe("POST /api/items name trimming", () => {
  test("saves a name without its leading and trailing spaces, keeping inner spaces", async ({ request }) => {
    const name = `Testbot API Trim Widget ${unique()}`;
    const res = await request.post(`${baseUrl}/api/items`, { data: { name: `  ${name}  ` } });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(name);

    const items = await listItems(request);
    const saved = items.filter((i) => i.id === created.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe(name);
    expect(items.filter((i) => i.name.trim() === name)).toHaveLength(1);
  });

  test("refuses a name of only spaces like a missing name, saving nothing", async ({ request }) => {
    const before = await readCount(request);

    const blank = await request.post(`${baseUrl}/api/items`, { data: { name: "    " } });
    const missing = await request.post(`${baseUrl}/api/items`, { data: {} });
    expect(blank.status()).toBe(400);
    expect(missing.status()).toBe(400);
    const blankBody = await blank.json();
    expect(blankBody).toEqual({ error: "name is required" });
    expect(blankBody).toEqual(await missing.json());

    expect(await readCount(request)).toBe(before);
    const items = await listItems(request);
    expect(items.filter((i) => i.name.trim() === "")).toHaveLength(0);
  });

  test("saves a name with no surrounding spaces exactly as sent", async ({ request }) => {
    const name = `Testbot API Plain ${unique()}`;
    const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(res.status()).toBe(201);
    const created: Item = await res.json();
    expect(created.name).toBe(name);

    const items = await listItems(request);
    const saved = items.filter((i) => i.id === created.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe(name);
  });
});

test.describe("GET /api/items/count", () => {
  test("answers a JSON integer count equal to the number of listed items", async ({ request }) => {
    const items = await listItems(request);
    const res = await request.get(`${baseUrl}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBe(items.length);
  });

  test("goes up by exactly one for each item created", async ({ request }) => {
    const c0 = await readCount(request);

    const first = await request.post(`${baseUrl}/api/items`, { data: { name: `Testbot API Count ${unique()}` } });
    expect(first.status()).toBe(201);
    const c1 = await readCount(request);
    expect(c1).toBe(c0 + 1);
    expect((await listItems(request)).length).toBe(c1);

    const second = await request.post(`${baseUrl}/api/items`, { data: { name: `Testbot API Count ${unique()}` } });
    expect(second.status()).toBe(201);
    const c2 = await readCount(request);
    expect(c2).toBe(c0 + 2);
    expect((await listItems(request)).length).toBe(c2);
  });

  test("does not change when a create is refused", async ({ request }) => {
    const c0 = await readCount(request);

    for (const data of [{}, { name: "" }, { name: 123 }]) {
      const res = await request.post(`${baseUrl}/api/items`, { data });
      expect(res.status(), JSON.stringify(data)).toBe(400);
      expect(await res.json(), JSON.stringify(data)).toEqual({ error: "name is required" });
    }

    expect(await readCount(request)).toBe(c0);
  });

  test("is readable without signing in, and the same when signed in", async ({ playwright }) => {
    const anon = await playwright.request.newContext();
    try {
      const list = await anon.get(`${baseUrl}/api/items`);
      expect(list.status()).toBe(200);
      const res = await anon.get(`${baseUrl}/api/items/count`);
      expect(res.status()).toBe(200);
      const anonCount = (await res.json()).count;
      expect(Number.isInteger(anonCount)).toBe(true);
      expect(anonCount).toBe((await list.json()).length);

      const signedIn = await playwright.request.newContext();
      try {
        const login = await signedIn.post(`${baseUrl}/login`, {
          form: { email: requiredEnv("SKYRAMP_UI_USERNAME"), password: requiredEnv("SKYRAMP_UI_PASSWORD") },
          maxRedirects: 0,
        });
        expect(login.status()).toBe(303);
        expect(login.headers()["location"]).toBe("/items");
        const me = await signedIn.get(`${baseUrl}/api/me`);
        expect(me.status()).toBe(200);
        const signedCount = await signedIn.get(`${baseUrl}/api/items/count`);
        expect(signedCount.status()).toBe(200);
        expect((await signedCount.json()).count).toBe(anonCount);
      } finally {
        await signedIn.dispose();
      }
    } finally {
      await anon.dispose();
    }
  });
});
