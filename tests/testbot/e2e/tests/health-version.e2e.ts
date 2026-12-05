// Started from a Skyramp v1.3.56 contract test draft for GET /api/health/version.
import { readFileSync } from "fs";
import * as path from "path";
import { expect } from "@playwright/test";
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the app's own package.json declares (currently "1.0.0").
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

function header(response: any, name: string): string {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  const value = key ? response.responseHeaders[key] : "";
  return Array.isArray(value) ? value.join(", ") : String(value ?? "");
}

async function getVersion(client: any, headers: Record<string, string>) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: headers,
  });
}

function expectVersionAnswer(response: any) {
  expect(response.statusCode).toBe(200);
  expect(header(response, "content-type")).toMatch(/^application\/json/);
  const body = JSON.parse(response.responseBody);
  expect(body).toEqual({ version: PACKAGE_VERSION });
  expect(typeof body.version).toBe("string");
  return body;
}

test.describe("GET /api/health/version", () => {
  test("anonymous caller gets 200 with the package.json version", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const headers: Record<string, string> = {};

    // Expected Response Body
    const expectedVersionGetResponseBody = `{
        "version": "1.0.0"
    }`;

    // Execute Request
    const versionGetResponse = await getVersion(client, headers);

    assert200Schema(versionGetResponse, expectedVersionGetResponseBody);
    expect(PACKAGE_VERSION).toBe("1.0.0");
    const first = expectVersionAnswer(versionGetResponse);
    expect(getResponseValue(versionGetResponse, "version")).toBe(PACKAGE_VERSION);

    // A second identical request gives the same body.
    const again = await getVersion(client, headers);
    const second = expectVersionAnswer(again);
    expect(second).toEqual(first);
  });

  test("answer is the same for signed-in, anonymous and tampered-session callers", async () => {
    const client = new SkyrampClient();
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must name the seeded test user");
    }

    // Sign in as the seeded user, without following the redirect, and keep the session cookie.
    const loginResponse = await client.sendRequest({
      url: URL,
      path: "/login",
      method: "POST",
      headers: {},
      formParams: { email: username, password: password },
    });
    expect(loginResponse.statusCode).toBe(303);
    expect(header(loginResponse, "location")).toBe("/items");
    const session = loginResponse.cookies?.session;
    expect(session, "login sets the session cookie").toBeTruthy();

    const anonymous = expectVersionAnswer(await getVersion(client, {}));

    const signedIn = expectVersionAnswer(await getVersion(client, { Cookie: `session=${session}` }));
    expect(signedIn).toEqual(anonymous);

    const tampered = expectVersionAnswer(await getVersion(client, { Cookie: "session=s%3Abogus.sig" }));
    expect(tampered).toEqual(anonymous);
  });
});

function assert200Schema(response: any, expectedBody: string) {
  expect(response.statusCode).toBe(200);
  expect(checkSchema(response, expectedBody)).toBe(true);
}

test.describe("existing routes still answer with the version route added", () => {
  test("GET /health, /api/items and /api/items/count", async () => {
    const client = new SkyrampClient();

    const health = await client.sendRequest({ url: URL, path: "/health", method: "GET", headers: {} });
    expect(health.statusCode).toBe(200);
    expect(JSON.parse(health.responseBody)).toEqual({ status: "ok" });

    const items = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: {} });
    expect(items.statusCode).toBe(200);
    const list = JSON.parse(items.responseBody);
    expect(Array.isArray(list)).toBe(true);

    const count = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: {} });
    expect(count.statusCode).toBe(200);
    const countBody = JSON.parse(count.responseBody);
    expect(Object.keys(countBody)).toEqual(["count"]);
    expect(Number.isInteger(countBody.count)).toBe(true);
    expect(countBody.count).toBe(list.length);
  });
});
