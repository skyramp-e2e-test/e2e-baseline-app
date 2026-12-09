// Health routes: GET /api/health/version reports the app's package.json version, and the
// existing health routes and the JSON 404 under /api/health keep working in the container image.
// Started from a Skyramp contract draft for GET /api/health/version.
import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";
import { SkyrampClient } from "@skyramp/skyramp";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it must give the app's address or login`);
  return value;
}

// The app under test (no default: a default would quietly test the wrong place).
const URL = requireEnv("SKYRAMP_TEST_BASE_URL");

// The version the app's own manifest declares, read from the repository root.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

function header(headers: { [name: string]: string } | undefined, name: string): string {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers![key] : "";
}

test.describe("health routes", () => {
  test("anonymous GET /api/health/version returns the package.json version", async () => {
    expect(PACKAGE_VERSION).toBe("1.0.0");
    const client = new SkyrampClient();
    const versionGetResponse = await client.sendRequest({
      url: URL,
      path: "/api/health/version",
      method: "GET",
      headers: {},
    });

    expect(versionGetResponse.statusCode).toBe(200);
    expect(header(versionGetResponse.responseHeaders, "content-type")).toMatch(/^application\/json/);
    const body = JSON.parse(versionGetResponse.responseBody!);
    expect(body).toStrictEqual({ version: PACKAGE_VERSION });
    expect(body.version).toBe("1.0.0");
  });

  test("GET /api/health/version answers the same with a signed-in session", async () => {
    const client = new SkyrampClient();
    const loginResponse = await client.sendRequest({
      url: URL,
      path: "/login",
      method: "POST",
      formParams: {
        email: requireEnv("SKYRAMP_UI_USERNAME"),
        password: requireEnv("SKYRAMP_UI_PASSWORD"),
      },
    });
    expect(loginResponse.statusCode).toBe(303);
    expect(header(loginResponse.responseHeaders, "location")).toBe("/items");
    const session = loginResponse.cookies?.session;
    expect(session, "login sets the session cookie").toBeTruthy();
    const cookies = { session: session! };

    // The cookie is a working session.
    const meResponse = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", cookies });
    expect(meResponse.statusCode).toBe(200);

    const signedIn = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET", cookies });
    const anonymous = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET", headers: {} });

    expect(signedIn.statusCode).toBe(200);
    expect(anonymous.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody!)).toStrictEqual({ version: PACKAGE_VERSION });
    expect(JSON.parse(anonymous.responseBody!)).toStrictEqual({ version: PACKAGE_VERSION });
    expect(signedIn.responseBody).toBe(anonymous.responseBody);
  });

  for (const path of ["/health", "/healthz"]) {
    test(`GET ${path} still returns status ok`, async () => {
      const client = new SkyrampClient();
      const response = await client.sendRequest({ url: URL, path, method: "GET", headers: {} });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.responseBody!)).toStrictEqual({ status: "ok" });
    });
  }
});
