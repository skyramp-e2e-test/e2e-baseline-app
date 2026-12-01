// GET /api/items/count answers with the number of stored items as {"count": <number>}.
// The package runs one worker (playwright.config.ts), so no other test changes the items table meanwhile.
import { test, expect, APIRequestContext } from "@playwright/test";

const baseUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

type Item = { id: number; name: string; created_at: string };

function uniqueName(label: string): string {
  return `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${baseUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["count"]);
  return body.count;
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
  const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
  expect(res.status()).toBe(201);
  return res.json();
}

test.describe("GET /api/items/count", () => {
  test("answers a JSON integer equal to the number of listed items", async ({ request }) => {
    const res = await request.get(`${baseUrl}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBe((await listItems(request)).length);
  });

  test("each created item raises the count by one", async ({ request }) => {
    const c0 = await readCount(request);
    await createItem(request, uniqueName("Count Lamp A"));
    expect(await readCount(request)).toBe(c0 + 1);

    await createItem(request, uniqueName("Count Lamp B"));
    await createItem(request, uniqueName("Count Lamp C"));
    const c3 = await readCount(request);
    expect(c3).toBe(c0 + 3);
    expect(c3).toBe((await listItems(request)).length);
  });

  test("a refused create leaves the count unchanged", async ({ request }) => {
    const c0 = await readCount(request);
    const missing = await request.post(`${baseUrl}/api/items`, { data: {} });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: "name is required" });
    const empty = await request.post(`${baseUrl}/api/items`, { data: { name: "" } });
    expect(empty.status()).toBe(400);
    expect(await empty.json()).toEqual({ error: "name is required" });
    expect(await readCount(request)).toBe(c0);
  });

  test("answers the same count with and without a signed-in session", async ({ playwright }) => {
    const anon = await playwright.request.newContext();
    const signedIn = await playwright.request.newContext();
    try {
      const anonRes = await anon.get(`${baseUrl}/api/items/count`);
      expect(anonRes.status()).toBe(200);
      const anonCount = (await anonRes.json()).count;

      const email = process.env.SKYRAMP_UI_USERNAME;
      const password = process.env.SKYRAMP_UI_PASSWORD;
      if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
      const login = await signedIn.post(`${baseUrl}/login`, {
        form: { email, password },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get(`${baseUrl}/api/me`);
      expect(me.status()).toBe(200);

      const authRes = await signedIn.get(`${baseUrl}/api/items/count`);
      expect(authRes.status()).toBe(200);
      const authCount = (await authRes.json()).count;
      expect(authCount).toBe(anonCount);
      expect(authCount).toBe((await listItems(signedIn)).length);
    } finally {
      await anon.dispose();
      await signedIn.dispose();
    }
  });

  test("counts an item created with a padded name once, under its trimmed name", async ({ request }) => {
    const c0 = await readCount(request);
    const name = uniqueName("Count Trim");
    const created = await createItem(request, `  ${name}  `);
    expect(created.name).toBe(name);
    const items = await listItems(request);
    const count = await readCount(request);
    expect(count).toBe(c0 + 1);
    expect(count).toBe(items.length);
    expect(items.filter((i) => i.id === created.id).map((i) => i.name)).toEqual([name]);
  });

  test("an unknown path under the count route is not found", async ({ request }) => {
    const res = await request.get(`${baseUrl}/api/items/count/extra`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });
});
