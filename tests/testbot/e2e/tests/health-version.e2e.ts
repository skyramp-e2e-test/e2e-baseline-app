// Started from a Skyramp v1.3.56 contract test draft for GET /api/health/version.
// Checks that the version route answers with the app's package.json version, publicly like /health and /healthz.

import { readFileSync } from "fs";
import { join } from "path";
import { expect } from "@playwright/test";
const { test, SkyrampClient, getBaseUrl, getResponseValue } = require("@skyramp/skyramp");

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the app reports is the one in its own package.json, at the repository root.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

async function getVersion(headers: Record<string, string>) {
  const client = new SkyrampClient();
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: headers,
  });
}

function headerValue(response: { responseHeaders: Record<string, string | string[]> }, name: string): string {
  const entry = Object.entries(response.responseHeaders || {}).find(([key]) => key.toLowerCase() === name);
  if (!entry) return "";
  return Array.isArray(entry[1]) ? entry[1].join(", ") : String(entry[1]);
}

function expectVersionBody(response: { statusCode: number; responseBody: string }) {
  expect(response.statusCode, "status code").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Object.keys(body)).toEqual(["version"]);
  expect(typeof body.version).toBe("string");
  expect(body.version).toBe(PACKAGE_VERSION);
  expect(getResponseValue(response, "version")).toBe("1.0.0");
}

test.describe("GET /api/health/version", () => {
  test("returns the version from package.json as JSON", async () => {
    // package.json is the source of truth; the plan names it as 1.0.0.
    expect(PACKAGE_VERSION).toBe("1.0.0");

    const versionGetResponse = await getVersion({});

    expectVersionBody(versionGetResponse);
    expect(headerValue(versionGetResponse, "content-type")).toMatch(/^application\/json/);
  });

  test("answers without sign-in, with a garbage session cookie, and when signed in", async ({ request }) => {
    // (a) no cookie at all
    const anonymous = await getVersion({});
    expectVersionBody(anonymous);

    // (b) a session cookie the app did not sign
    const tampered = await getVersion({ Cookie: "session=garbage" });
    expectVersionBody(tampered);

    // (c) the seeded user's real session cookie, from POST /login as .skyramp/sut/get-auth-token.sh does
    const login = await request.post(`${URL}/login`, {
      form: { email: process.env.SKYRAMP_UI_USERNAME!, password: process.env.SKYRAMP_UI_PASSWORD! },
      maxRedirects: 0,
    });
    expect(login.status(), "login status").toBe(303);
    const setCookie = login.headersArray().find((h) => h.name.toLowerCase() === "set-cookie");
    const sessionCookie = setCookie ? setCookie.value.split(";")[0] : "";
    expect(sessionCookie).toMatch(/^session=.+/);

    const signedIn = await getVersion({ Cookie: sessionCookie });
    expectVersionBody(signedIn);
  });
});
