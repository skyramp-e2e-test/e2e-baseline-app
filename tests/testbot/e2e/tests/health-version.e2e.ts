// Health routes: GET /api/health/version reports package.json's version beside /health and /healthz.
import { readFileSync } from "fs";
import * as path from "path";
import { test, expect, APIRequestContext } from "@playwright/test";

const BASE_URL =
  process.env.SKYRAMP_TEST_BASE_URL || process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The app's own manifest, at the repository root, four levels above this file.
const pkg = JSON.parse(readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf-8")) as {
  version: string;
};

async function getVersion(request: APIRequestContext, cookie?: string) {
  const response = await request.get(`${BASE_URL}/api/health/version`, {
    headers: cookie ? { Cookie: cookie } : {},
  });
  return { status: response.status(), contentType: response.headers()["content-type"], body: await response.json() };
}

test.describe("GET /api/health/version", () => {
  test("answers an anonymous caller 200 with only the package.json version", async ({ request }) => {
    const { status, contentType, body } = await getVersion(request);
    expect(status).toBe(200);
    expect(contentType).toContain("application/json");
    expect(pkg.version).toBe("1.0.0");
    expect(body).toStrictEqual({ version: pkg.version });
    expect(Object.keys(body)).toEqual(["version"]);
  });

  test("gives a signed-in caller the same answer as an anonymous one", async ({ playwright, request: anonymousRequest }) => {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    expect(email, "SKYRAMP_UI_USERNAME must name the seeded user").toBeTruthy();
    expect(password, "SKYRAMP_UI_PASSWORD must hold the seeded user's password").toBeTruthy();

    // The signed-in context keeps the session cookie; the anonymous fixture never sees it.
    const request = await playwright.request.newContext();
    try {
      const login = await request.post(`${BASE_URL}/login`, {
        form: { email: email as string, password: password as string },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const setCookie = login.headersArray().find((h) => h.name.toLowerCase() === "set-cookie");
      expect(setCookie?.value).toMatch(/^session=/);
      const cookie = (setCookie as { value: string }).value.split(";")[0];

      const anonymous = await getVersion(anonymousRequest);
      const signedIn = await getVersion(request, cookie);
      expect(signedIn.status).toBe(200);
      expect(signedIn.contentType).toContain("application/json");
      expect(signedIn.body).toStrictEqual({ version: pkg.version });
      expect(signedIn).toStrictEqual(anonymous);
    } finally {
      await request.dispose();
    }
  });

  test("is served by the app built from the Dockerfile once it is healthy", async ({ request }) => {
    // The suite runs against the app docker compose builds from the Dockerfile (src and package.json copied to /app).
    const health = await request.get(`${BASE_URL}/health`);
    expect(health.status()).toBe(200);

    const version = await request.get(`${BASE_URL}/api/health/version`);
    expect(version.status()).toBe(200);
    expect(await version.json()).toStrictEqual({ version: pkg.version });
  });
});

test.describe("existing health checks", () => {
  for (const route of ["/health", "/healthz"]) {
    test(`GET ${route} still answers 200 {"status":"ok"}`, async ({ request }) => {
      const response = await request.get(`${BASE_URL}${route}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("application/json");
      expect(await response.json()).toStrictEqual({ status: "ok" });
    });
  }
});
