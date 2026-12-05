// Skyramp contract tests for GET /api/health/version and the health checks beside it.
// Started from a Skyramp-generated draft (skyramp generate contract rest .../api/health/version --method GET).
import * as fs from "fs";
import * as path from "path";
import { test } from "@playwright/test";
import * as assert from "assert";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { SkyrampClient, checkSchema, getBaseUrl, getResponseValue } = require("@skyramp/skyramp");

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the endpoint must report: the app's own package.json, at the repository root.
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../../package.json"), "utf8"),
).version;

// Expected Response Body
const expectedVersionGetResponseBody = `{
  "version": "1.0.0"
}`;

async function getVersion(client: any, headers: Record<string, string>) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: headers,
  });
}

function header(response: any, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : "";
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with only the version from package.json", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const headers: Record<string, string> = {};

    // Execute Request
    const versionGetResponse = await getVersion(client, headers);

    assert.strictEqual(PACKAGE_VERSION, "1.0.0", "package.json version");
    assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
    assert.match(header(versionGetResponse, "content-type"), /^application\/json/, "content type");
    assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), "schema should match");
    assert.strictEqual(getResponseValue(versionGetResponse, "version"), PACKAGE_VERSION, "version");
    // Only the version: no other package.json field (name, dependencies, scripts) leaks out.
    assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody), { version: "1.0.0" });
  });

  test("answers without sign-in, with a tampered cookie, and when signed in", async () => {
    const client = new SkyrampClient();

    const anonymous = await getVersion(client, {});
    assert.strictEqual(anonymous.statusCode, 200, "no cookie: status code");
    assert.deepStrictEqual(JSON.parse(anonymous.responseBody), { version: "1.0.0" }, "no cookie: body");

    const tampered = await getVersion(client, { Cookie: "session=bogus" });
    assert.strictEqual(tampered.statusCode, 200, "unsigned cookie: status code");
    assert.deepStrictEqual(JSON.parse(tampered.responseBody), { version: "1.0.0" }, "unsigned cookie: body");

    // Sign in as the account the app seeds, from the run's login variables.
    const login = await client.sendRequest({
      url: URL,
      path: "/login",
      method: "POST",
      headers: {},
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    assert.strictEqual(login.statusCode, 303, "login status code");
    assert.strictEqual(header(login, "location"), "/items", "login redirects to /items, not the error page");
    const sessionCookie = header(login, "set-cookie").split(";")[0];
    assert.match(sessionCookie, /^session=s%3A/, "signed session cookie");

    const signedIn = await getVersion(client, { Cookie: sessionCookie });
    assert.strictEqual(signedIn.statusCode, 200, "signed in: status code");
    assert.deepStrictEqual(JSON.parse(signedIn.responseBody), { version: "1.0.0" }, "signed in: body");
  });

  test("answers the same version on repeated calls and changes no data", async () => {
    const client = new SkyrampClient();

    const countBefore = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: {} });
    assert.strictEqual(countBefore.statusCode, 200, "count before: status code");

    const first = await getVersion(client, {});
    const second = await getVersion(client, {});
    assert.strictEqual(first.statusCode, 200, "first call: status code");
    assert.strictEqual(second.statusCode, 200, "second call: status code");
    assert.deepStrictEqual(JSON.parse(first.responseBody), { version: "1.0.0" }, "first call: body");
    assert.deepStrictEqual(JSON.parse(second.responseBody), { version: "1.0.0" }, "second call: body");

    const countAfter = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: {} });
    assert.strictEqual(countAfter.statusCode, 200, "count after: status code");
    assert.strictEqual(
      getResponseValue(countAfter, "count"),
      getResponseValue(countBefore, "count"),
      "item count unchanged",
    );
  });
});

test.describe("health checks beside the version endpoint", () => {
  for (const healthPath of ["/health", "/healthz"]) {
    test(`GET ${healthPath} still answers 200 status ok`, async () => {
      const client = new SkyrampClient();
      const response = await client.sendRequest({ url: URL, path: healthPath, method: "GET", headers: {} });
      assert.strictEqual(response.statusCode, 200, "status code");
      assert.deepStrictEqual(JSON.parse(response.responseBody), { status: "ok" });
    });
  }
});
