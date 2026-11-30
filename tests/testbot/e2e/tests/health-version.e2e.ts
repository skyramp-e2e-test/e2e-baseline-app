import { test, expect, APIRequestContext } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const PACKAGE_JSON = join(__dirname, "..", "..", "..", "..", "package.json");
const packageVersion: string = JSON.parse(readFileSync(PACKAGE_JSON, "utf8")).version;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set to the seeded user's sign-in`);
  return value;
}

async function getVersion(request: APIRequestContext) {
  const response = await request.get(`${APP_URL}/api/health/version`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  return response.json();
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with the version from package.json", async ({ request }) => {
    expect(packageVersion).toBe("1.0.0");
    const body = await getVersion(request);
    expect(body).toEqual({ version: "1.0.0" });
    expect(body.version).toBe(packageVersion);
  });

  test("needs no sign-in and answers the same when signed in", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    try {
      const anonymousBody = await getVersion(anonymous);
      expect(anonymousBody).toEqual({ version: packageVersion });
    } finally {
      await anonymous.dispose();
    }

    const signedIn = await playwright.request.newContext();
    try {
      const login = await signedIn.post(`${APP_URL}/login`, {
        form: { email: requiredEnv("SKYRAMP_UI_USERNAME"), password: requiredEnv("SKYRAMP_UI_PASSWORD") },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get(`${APP_URL}/api/me`);
      expect(me.status()).toBe(200);

      const signedInBody = await getVersion(signedIn);
      expect(signedInBody).toEqual({ version: packageVersion });
    } finally {
      await signedIn.dispose();
    }
  });
});
