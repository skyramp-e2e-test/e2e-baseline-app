import { test, expect, request as playwrightRequest } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The version the app should report is the one in the app's own package.json.
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "..", "..", "..", "..", "package.json"), "utf-8"),
).version;

test.describe("GET /api/health/version", () => {
  test("answers an anonymous caller with exactly the package.json version", async () => {
    const api = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      expect(PACKAGE_VERSION).toBe("1.0.0");
      const response = await api.get("/api/health/version");
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toMatch(/^application\/json/);
      const body = await response.json();
      expect(typeof body.version).toBe("string");
      expect(body).toEqual({ version: PACKAGE_VERSION });
    } finally {
      await api.dispose();
    }
  });

  test("gives a signed-in user the same answer as an anonymous caller", async () => {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    expect(email, "SKYRAMP_UI_USERNAME must name the seeded user").toBeTruthy();
    expect(password, "SKYRAMP_UI_PASSWORD must hold its password").toBeTruthy();

    const anonymous = await playwrightRequest.newContext({ baseURL: BASE_URL });
    const signedIn = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      const login = await signedIn.post("/login", {
        form: { email: email as string, password: password as string },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      const me = await signedIn.get("/api/me");
      expect(me.status()).toBe(200);
      expect(await me.json()).toEqual({ email: (email as string).trim().toLowerCase() });

      const anonymousResponse = await anonymous.get("/api/health/version");
      const signedInResponse = await signedIn.get("/api/health/version");
      expect(signedInResponse.status()).toBe(200);
      expect(signedInResponse.status()).toBe(anonymousResponse.status());
      const signedInBody = await signedInResponse.json();
      expect(signedInBody).toEqual({ version: PACKAGE_VERSION });
      expect(signedInBody).toEqual(await anonymousResponse.json());
    } finally {
      await anonymous.dispose();
      await signedIn.dispose();
    }
  });
});
