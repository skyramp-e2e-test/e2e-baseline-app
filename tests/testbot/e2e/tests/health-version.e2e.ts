import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

// GET /api/health/version: the app's version as package.json declares it, readable without sign-in.
const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const PACKAGE_JSON = path.resolve(__dirname, "..", "..", "..", "..", "package.json");
const DECLARED_VERSION: string = JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf8")).version;

test.describe("GET /api/health/version", () => {
  test("returns the version declared in package.json as JSON", async ({ request }) => {
    expect(DECLARED_VERSION).toBe("1.0.0");

    const response = await request.get(`${BASE_URL}/api/health/version`);

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^application\/json/);
    const body = await response.json();
    expect(body).toEqual({ version: DECLARED_VERSION });
    expect(body).toEqual({ version: "1.0.0" });
    expect(typeof body.version).toBe("string");
  });

  test("answers without sign-in, also with a tampered session cookie", async ({ request }) => {
    const anonymous = await request.get(`${BASE_URL}/api/health/version`);
    expect(anonymous.status()).toBe(200);
    expect(await anonymous.json()).toEqual({ version: "1.0.0" });

    const tampered = await request.get(`${BASE_URL}/api/health/version`, {
      headers: { Cookie: "session=s%3Abogus.invalidsig" },
    });
    expect(tampered.status()).toBe(200);
    expect(tampered.headers()["content-type"]).toMatch(/^application\/json/);
    expect(await tampered.json()).toEqual({ version: "1.0.0" });
  });
});
