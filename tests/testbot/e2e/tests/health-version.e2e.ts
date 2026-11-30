// API tests for the public health endpoints: GET /api/health/version, /health and /healthz.
import { readFileSync } from "fs";
import * as path from "path";
import { test, expect } from "@playwright/test";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The version the app should report is the one in the application's own package.json.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf-8"),
).version;

test.describe("GET /api/health/version", () => {
  test("answers 200 with the package.json version as JSON", async ({ request }) => {
    expect(PACKAGE_VERSION).toBe("1.0.0");

    const response = await request.get(`${APP_URL}/api/health/version`);

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const body = await response.json();
    expect(typeof body.version).toBe("string");
    expect(body).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("needs no sign-in: no cookie, a bogus cookie and a signed-in session all get the version", async ({
    request,
    playwright,
  }) => {
    // /api/me refuses a request without a valid session, so these cookies do matter elsewhere.
    const bogusMe = await request.get(`${APP_URL}/api/me`, { headers: { Cookie: "session=bogus" } });
    expect(bogusMe.status()).toBe(401);

    const noCookie = await request.get(`${APP_URL}/api/health/version`);
    expect(noCookie.status()).toBe(200);
    expect(await noCookie.json()).toStrictEqual({ version: PACKAGE_VERSION });

    const bogus = await request.get(`${APP_URL}/api/health/version`, { headers: { Cookie: "session=bogus" } });
    expect(bogus.status()).toBe(200);
    expect(await bogus.json()).toStrictEqual({ version: PACKAGE_VERSION });

    const signedIn = await playwright.request.newContext();
    try {
      const login = await signedIn.post(`${APP_URL}/login`, {
        form: { email: process.env.SKYRAMP_UI_USERNAME!, password: process.env.SKYRAMP_UI_PASSWORD! },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get(`${APP_URL}/api/me`);
      expect(me.status()).toBe(200);

      const withSession = await signedIn.get(`${APP_URL}/api/health/version`);
      expect(withSession.status()).toBe(200);
      expect(await withSession.json()).toStrictEqual({ version: PACKAGE_VERSION });
    } finally {
      await signedIn.dispose();
    }
  });
});

test.describe("GET /health and GET /healthz", () => {
  for (const route of ["/health", "/healthz"]) {
    test(`${route} still answers 200 with status ok`, async ({ request }) => {
      const response = await request.get(`${APP_URL}${route}`);
      expect(response.status()).toBe(200);
      expect(await response.json()).toStrictEqual({ status: "ok" });
    });
  }
});
