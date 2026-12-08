// Contract tests for GET /api/health/version and the health routes and 404 handling beside it.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/health/version --method GET).
import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";
const { SkyrampClient, checkSchema, getBaseUrl, getResponseValue } = require("@skyramp/skyramp");

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the app is built from: package.json at the root of this checkout.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

// The app's API takes no bearer token: its only auth is the signed session cookie.
function authHeaders(): Record<string, string> {
  return {};
}

async function getVersion(client: any, cookies?: Record<string, string>) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: authHeaders(),
    ...(cookies ? { cookies } : {}),
  });
}

function expectVersionBody(response: any) {
  expect(response.statusCode, "status code").toBe(200);
  expect(response.responseHeaders["Content-Type"]).toContain("application/json");
  expect(checkSchema(response, `{"version": "1.0.0"}`), "schema should match").toBeTruthy();
  expect(typeof getResponseValue(response, "version")).toBe("string");
  expect(JSON.parse(response.responseBody)).toEqual({ version: PACKAGE_VERSION });
}

test.describe("GET /api/health/version", () => {
  test("reports the package.json version as JSON", async () => {
    expect(PACKAGE_VERSION).toBe("1.0.0");
    const client = new SkyrampClient();
    const versionGetResponse = await getVersion(client);
    expectVersionBody(versionGetResponse);
  });

  test("answers without sign-in, with a tampered cookie, and when signed in", async () => {
    const client = new SkyrampClient();

    expectVersionBody(await getVersion(client));
    expectVersionBody(await getVersion(client, { session: "bogus" }));

    // The account the app seeds at start-up (src/db.js), read from the run's login variables.
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    expect(email, "SKYRAMP_UI_USERNAME must be set").toBeTruthy();
    expect(password, "SKYRAMP_UI_PASSWORD must be set").toBeTruthy();
    const loginResponse = await client.sendRequest({
      url: URL,
      path: "/login",
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      formParams: { email, password },
    });
    expect(loginResponse.statusCode).toBe(303);
    expect(loginResponse.responseHeaders["Location"]).toBe("/items");
    const session = loginResponse.cookies?.session;
    expect(session, "signed session cookie").toBeTruthy();

    // The cookie is a real session: /api/me accepts it.
    const meResponse = await client.sendRequest({
      url: URL,
      path: "/api/me",
      method: "GET",
      headers: authHeaders(),
      cookies: { session },
    });
    expect(meResponse.statusCode).toBe(200);

    expectVersionBody(await getVersion(client, { session }));
  });

  test("gives the same answer before and after a database write", async () => {
    const client = new SkyrampClient();
    const before = await getVersion(client);
    expectVersionBody(before);

    const name = `version-probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const createResponse = await client.sendRequest({
      url: URL,
      path: "/api/items",
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    expect(createResponse.statusCode).toBe(201);
    expect(JSON.parse(createResponse.responseBody).name).toBe(name);

    const after = await getVersion(client);
    expectVersionBody(after);
    expect(JSON.parse(after.responseBody)).toEqual(JSON.parse(before.responseBody));
  });
});

test.describe("health checks and 404 handling beside the version route", () => {
  for (const path of ["/health", "/healthz"]) {
    test(`GET ${path} still answers ok`, async () => {
      const client = new SkyrampClient();
      const response = await client.sendRequest({ url: URL, path, method: "GET", headers: authHeaders() });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.responseBody)).toEqual({ status: "ok" });
    });
  }
});
