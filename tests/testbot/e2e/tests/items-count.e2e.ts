// GET /api/items/count: a public, live count of the rows GET /api/items lists.
import { test, expect, APIRequestContext, APIResponse } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://127.0.0.1:3000";

// The count is compared with exact deltas, so the tests in this file never overlap.
test.describe.configure({ mode: "serial" });

const uniqueName = (label: string) =>
  `count-probe-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function readCount(request: APIRequestContext, headers: Record<string, string> = {}): Promise<number> {
  const res = await request.get(`${APP_URL}/api/items/count`, { headers });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/json");
  const body = await res.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
  return body.count;
}

async function listItems(request: APIRequestContext): Promise<Array<{ id: number; name: string }>> {
  const res = await request.get(`${APP_URL}/api/items`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Array.isArray(body)).toBe(true);
  return body;
}

async function createItem(request: APIRequestContext, name: string): Promise<APIResponse> {
  return request.post(`${APP_URL}/api/items`, { data: { name } });
}

// Each request below goes out with no cookie, so it is anonymous.
test.use({ storageState: { cookies: [], origins: [] } });

test("anonymous count equals the length of the items list and reading it changes nothing", async ({ request }) => {
  for (let i = 0; i < 2; i++) {
    const list = await listItems(request);
    const res = await request.get(`${APP_URL}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
    expect(body).toEqual({ count: list.length });
  }
});

test("count rises by exactly one for each item created", async ({ request }) => {
  const c0 = await readCount(request);

  const firstName = uniqueName("a");
  const first = await createItem(request, firstName);
  expect(first.status()).toBe(201);
  expect((await first.json()).name).toBe(firstName);
  expect(await readCount(request)).toBe(c0 + 1);

  const secondName = uniqueName("b");
  const second = await createItem(request, secondName);
  expect(second.status()).toBe(201);
  expect((await second.json()).name).toBe(secondName);
  const c2 = await readCount(request);
  expect(c2).toBe(c0 + 2);

  const list = await listItems(request);
  expect(list.map((item) => item.name)).toEqual(expect.arrayContaining([firstName, secondName]));
  expect(c2).toBe(list.length);
});

test("a refused create leaves the count unchanged", async ({ request }) => {
  const c0 = await readCount(request);

  const blank = await request.post(`${APP_URL}/api/items`, { data: { name: "   " } });
  expect(blank.status()).toBe(400);
  expect(await blank.json()).toEqual({ error: "name is required" });

  const missing = await request.post(`${APP_URL}/api/items`, { data: {} });
  expect(missing.status()).toBe(400);
  expect(await missing.json()).toEqual({ error: "name is required" });

  const c1 = await readCount(request);
  expect(c1).toBe(c0);
  expect(c1).toBe((await listItems(request)).length);
});

test("count needs no sign-in and is the same with a valid or tampered session cookie", async ({ request, playwright }) => {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  expect(email, "SKYRAMP_UI_USERNAME must name the seeded test user").toBeTruthy();
  expect(password, "SKYRAMP_UI_PASSWORD must hold the seeded test user's password").toBeTruthy();

  // Sign in through a context of its own, so its cookie jar never reaches the anonymous requests below.
  const loginContext = await playwright.request.newContext();
  const login = await loginContext.post(`${APP_URL}/login`, {
    form: { email: email as string, password: password as string },
    maxRedirects: 0,
  });
  expect(login.status()).toBe(303);
  expect(login.headers()["location"]).toBe("/items");
  const setCookie = login.headersArray().find((h) => h.name.toLowerCase() === "set-cookie")?.value || "";
  const match = /(?:^|;\s*)session=([^;]+)/.exec(setCookie) || /^session=([^;]+)/.exec(setCookie);
  expect(match, "sign-in sets a session cookie").toBeTruthy();
  const token = (match as RegExpExecArray)[1];
  await loginContext.dispose();

  // The session really is valid: /api/me knows the user with it and refuses the tampered one.
  const me = await request.get(`${APP_URL}/api/me`, { headers: { Cookie: `session=${token}` } });
  expect(me.status()).toBe(200);
  const tamperedMe = await request.get(`${APP_URL}/api/me`, { headers: { Cookie: "session=garbage" } });
  expect(tamperedMe.status()).toBe(401);

  const anonymous = await readCount(request);
  const signedIn = await readCount(request, { Cookie: `session=${token}` });
  const tampered = await readCount(request, { Cookie: "session=garbage" });
  expect(signedIn).toBe(anonymous);
  expect(tampered).toBe(anonymous);
});
