// API tests for GET /api/health/version and the health routes beside it.
import { readFileSync } from "fs";
import * as path from "path";
import { test, expect, request, APIRequestContext } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const PACKAGE_JSON = path.join(__dirname, "..", "..", "..", "..", "package.json");
const EXPECTED_VERSION = "1.0.0";

let api: APIRequestContext;

test.beforeEach(async () => {
  // A fresh context per test, so no cookie carries over from another request.
  api = await request.newContext({ baseURL: APP_URL });
});

test.afterEach(async () => {
  await api.dispose();
});

async function getVersion(cookie?: string) {
  const response = await api.get("/api/health/version", {
    headers: cookie ? { cookie } : {},
  });
  return { status: response.status(), contentType: response.headers()["content-type"], body: await response.json() };
}

test("GET /api/health/version answers 200 JSON with the version from package.json", async () => {
  const packageVersion = JSON.parse(readFileSync(PACKAGE_JSON, "utf-8")).version;
  expect(packageVersion).toBe(EXPECTED_VERSION);

  const { status, contentType, body } = await getVersion();

  expect(status).toBe(200);
  expect(contentType).toMatch(/^application\/json/);
  expect(typeof body.version).toBe("string");
  expect(body).toEqual({ version: packageVersion });
});

test("GET /api/health/version needs no sign-in and ignores the session cookie", async () => {
  const anonymous = await getVersion();
  expect(anonymous.status).toBe(200);
  expect(anonymous.body).toEqual({ version: EXPECTED_VERSION });

  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  expect(username, "SKYRAMP_UI_USERNAME must be set").toBeTruthy();
  expect(password, "SKYRAMP_UI_PASSWORD must be set").toBeTruthy();
  const login = await api.post("/login", {
    form: { email: username as string, password: password as string },
    maxRedirects: 0,
  });
  expect(login.status()).toBe(303);
  expect(login.headers()["location"]).toBe("/items");
  const setCookie = login.headers()["set-cookie"] || "";
  const sessionCookie = setCookie.split(";")[0];
  expect(sessionCookie).toMatch(/^session=s%3A/);

  // The cookie really signs the user in, so the version request below is a signed-in one.
  const me = await api.get("/api/me", { headers: { cookie: sessionCookie } });
  expect(me.status()).toBe(200);

  const signedIn = await getVersion(sessionCookie);
  expect(signedIn.status).toBe(200);
  expect(signedIn.body).toEqual(anonymous.body);

  const tampered = await getVersion("session=s%3Afoo.bar");
  expect(tampered.status).toBe(200);
  expect(tampered.body).toEqual({ version: EXPECTED_VERSION });
});

test("GET /api/health/version answers the same each time and leaves the item count alone", async () => {
  const countBefore = await api.get("/api/items/count");
  expect(countBefore.status()).toBe(200);
  const before = await countBefore.json();

  for (let i = 0; i < 3; i++) {
    const { status, body } = await getVersion();
    expect(status).toBe(200);
    expect(body).toEqual({ version: EXPECTED_VERSION });
  }

  const countAfter = await api.get("/api/items/count");
  expect(countAfter.status()).toBe(200);
  expect(await countAfter.json()).toEqual(before);
});

test('GET /health still answers 200 {"status":"ok"}', async () => {
  const response = await api.get("/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test('GET /healthz still answers 200 {"status":"ok"}', async () => {
  const response = await api.get("/healthz");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
