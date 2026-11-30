// Contract tests for GET /api/items/count: the number of stored items, as JSON {"count": <integer>},
// answered without sign-in like GET /api/items.
import { test, expect, APIRequestContext } from "@playwright/test";

const APP_URL = (process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000").replace(/\/$/, "");

// The tests read and change the shared item count, so they run one after another.
test.describe.configure({ mode: "serial" });

function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function readCount(request: APIRequestContext, headers: Record<string, string> = {}): Promise<number> {
  const res = await request.get(`${APP_URL}/api/items/count`, { headers });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return body.count;
}

async function listItems(request: APIRequestContext): Promise<Array<{ id: number; name: string }>> {
  const res = await request.get(`${APP_URL}/api/items`);
  expect(res.status()).toBe(200);
  return res.json();
}

test.describe("GET /api/items/count", () => {
  test("anonymous caller gets 200 JSON {count} equal to the number of items GET /api/items lists", async ({ playwright }) => {
    // A fresh context carries no cookie: the caller is anonymous.
    const anon = await playwright.request.newContext();
    try {
      const listed = await listItems(anon);
      const res = await anon.get(`${APP_URL}/api/items/count`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/json");
      const body = await res.json();
      expect(Object.keys(body)).toEqual(["count"]);
      expect(body).toEqual({ count: listed.length });
    } finally {
      await anon.dispose();
    }
  });

  test("count is a non-negative JSON integer, not a string", async ({ request }) => {
    const res = await request.get(`${APP_URL}/api/items/count`);
    expect(res.status()).toBe(200);
    const raw = await res.text();
    // The raw JSON value is a number literal, with no quotes around it.
    expect(raw).toMatch(/^\{"count":\d+\}$/);
    const body = JSON.parse(raw);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("count goes up by one after each item is created and matches the list", async ({ request }) => {
    const c0 = await readCount(request);

    const firstName = uniqueName("count-probe");
    const first = await request.post(`${APP_URL}/api/items`, { data: { name: firstName } });
    expect(first.status()).toBe(201);
    expect((await first.json()).name).toBe(firstName);

    const c1 = await readCount(request);
    expect(c1).toBe(c0 + 1);
    const listAfterFirst = await listItems(request);
    expect(listAfterFirst.map((i) => i.name)).toContain(firstName);
    expect(c1).toBe(listAfterFirst.length);

    const secondName = uniqueName("count-probe");
    const second = await request.post(`${APP_URL}/api/items`, { data: { name: secondName } });
    expect(second.status()).toBe(201);
    expect((await second.json()).name).toBe(secondName);

    const c2 = await readCount(request);
    expect(c2).toBe(c0 + 2);
    const listAfterSecond = await listItems(request);
    expect(listAfterSecond.map((i) => i.name)).toContain(secondName);
    expect(c2).toBe(listAfterSecond.length);
  });

  test("rejected creates (missing, empty, whitespace-only or non-string name) leave the count unchanged", async ({ request }) => {
    const c0 = await readCount(request);
    const invalidBodies: Array<Record<string, unknown>> = [{}, { name: "" }, { name: "   " }, { name: 123 }];
    for (const data of invalidBodies) {
      const res = await request.post(`${APP_URL}/api/items`, { data });
      expect(res.status(), `POST /api/items ${JSON.stringify(data)}`).toBe(400);
      expect(await res.json()).toEqual({ error: "name is required" });
    }
    expect(await readCount(request)).toBe(c0);
  });

  test("a signed-in user gets the same count as an anonymous caller", async ({ playwright }) => {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must name the seeded user");

    const signedIn = await playwright.request.newContext();
    const anon = await playwright.request.newContext();
    try {
      const login = await signedIn.post(`${APP_URL}/login`, {
        form: { email, password },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get(`${APP_URL}/api/me`);
      expect(me.status()).toBe(200);
      expect(await me.json()).toEqual({ email });

      const withSession = await signedIn.get(`${APP_URL}/api/items/count`);
      const anonymous = await anon.get(`${APP_URL}/api/items/count`);
      expect(withSession.status()).toBe(200);
      expect(anonymous.status()).toBe(200);
      const signedInBody = await withSession.json();
      expect(Number.isInteger(signedInBody.count)).toBe(true);
      expect(await anonymous.json()).toEqual({ count: signedInBody.count });
    } finally {
      await signedIn.dispose();
      await anon.dispose();
    }
  });
});
