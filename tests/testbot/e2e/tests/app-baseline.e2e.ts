// Contract tests for the app's health checks, pages, sign-in, session and 404 handling.
// Started from a Skyramp contract draft (skyramp generate contract rest .../health --method GET).
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, authHeaders, seededLogin } from "../support/app-client";

async function get(client: SkyrampClient, p: string, cookies?: Record<string, string>) {
  return client.sendRequest({ url: APP_URL, path: p, method: "GET", headers: authHeaders(), cookies });
}

async function login(client: SkyrampClient, formParams: Record<string, string>) {
  return client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams, headers: authHeaders() });
}

test("GET /health answers status ok", async () => {
  const client = new SkyrampClient();
  const expectedHealthGetResponseBody = `{
        "status": "ok"
    }`;
  const healthGetResponse = await get(client, "/health");
  expect(healthGetResponse.statusCode).toBe(200);
  expect(checkSchema(healthGetResponse, expectedHealthGetResponseBody)).toBe(true);
  expect(JSON.parse(healthGetResponse.responseBody)).toStrictEqual({ status: "ok" });
});

test("pages are served as HTML", async () => {
  const client = new SkyrampClient();
  for (const [p, testId] of [
    ["/", "home-heading"],
    ["/login", "login-form"],
    ["/items", "add-item-form"],
  ]) {
    const res = await get(client, p);
    expect(res.statusCode, p).toBe(200);
    expect(res.responseHeaders["Content-Type"], p).toContain("text/html");
    expect(res.responseBody, p).toContain(`data-testid="${testId}"`);
  }
});

test("sign-in with the seeded user redirects to items and sets a session", async () => {
  const client = new SkyrampClient();
  const { email, password } = seededLogin();
  const res = await login(client, { email, password });
  expect(res.statusCode).toBe(303);
  expect(res.responseHeaders["Location"]).toBe("/items");
  expect(res.responseHeaders["Set-Cookie"]).toMatch(/^session=s%3A.+HttpOnly/);
  const me = await get(client, "/api/me", { session: res.cookies.session });
  expect(me.statusCode).toBe(200);
  expect(JSON.parse(me.responseBody)).toStrictEqual({ email: "test@example.com" });
});

test("GET /api/me without a session answers 401", async () => {
  const client = new SkyrampClient();
  const res = await get(client, "/api/me");
  expect(res.statusCode).toBe(401);
  expect(JSON.parse(res.responseBody)).toStrictEqual({ error: "Not signed in" });
});

test("sign-out clears the session cookie and returns home", async ({ request }) => {
  const { email, password } = seededLogin();
  const signedIn = await request.post(`${APP_URL}/login`, { form: { email, password }, maxRedirects: 0 });
  expect(signedIn.status()).toBe(303);
  expect((await request.get(`${APP_URL}/api/me`)).status()).toBe(200);

  const res = await request.post(`${APP_URL}/logout`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/");
  expect(res.headers()["set-cookie"]).toMatch(/^session=;.*Expires=Thu, 01 Jan 1970/);
  const state = await request.storageState();
  expect(state.cookies.filter((c) => c.name === "session")).toHaveLength(0);
  const me = await request.get(`${APP_URL}/api/me`);
  expect(me.status()).toBe(401);
  expect(await me.json()).toStrictEqual({ error: "Not signed in" });
});

test("unknown routes and near-misses of the new routes answer 404 JSON", async () => {
  const client = new SkyrampClient();
  for (const p of ["/api/does-not-exist", "/api/pings", "/api/health"]) {
    const res = await get(client, p);
    expect(res.statusCode, p).toBe(404);
    expect(JSON.parse(res.responseBody), p).toStrictEqual({ error: "Not found" });
  }
});

test("sign-in with a truncated JSON body is not a server error", async ({ request }) => {
  const res = await request.post(`${APP_URL}/login`, {
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    data: '{"email":',
    maxRedirects: 0,
  });
  expect(res.headers()["set-cookie"]).toBeUndefined();
  if (res.status() === 303) {
    expect(res.headers()["location"]).toBe("/login?error=1");
  } else {
    expect(res.status()).toBe(400);
  }
});
