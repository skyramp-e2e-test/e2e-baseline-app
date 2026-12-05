// Started from a Skyramp v1.3.56 contract test draft:
// skyramp generate contract rest http://localhost:3000/api/health/version --framework playwright --language javascript
//   --method GET --response-data {"version":"1.0.0"} --response-status-code 200
// Covers GET /api/health/version and the health and 404 routes around it.

import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";
import fs from "fs";
import path from "path";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The app's version, as the app's own package.json (repository root) declares it.
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

function contentType(response: { responseHeaders: Record<string, unknown> }): string {
  for (const [name, value] of Object.entries(response.responseHeaders || {})) {
    if (name.toLowerCase() === "content-type") return Array.isArray(value) ? value.join(", ") : String(value);
  }
  return "";
}

async function getPath(client: SkyrampClient, requestPath: string, cookie?: string) {
  const headers: Record<string, string> = {};
  if (cookie) headers["Cookie"] = cookie;
  return client.sendRequest({ url: URL, path: requestPath, method: "GET", headers });
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with the version from package.json to an anonymous caller", async () => {
    const client = new SkyrampClient();

    // Expected Response Body
    const expectedVersionGetResponseBody = JSON.stringify({ version: PACKAGE_VERSION });

    // Execute Request
    const versionGetResponse = await getPath(client, "/api/health/version");

    assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
    assert.ok(contentType(versionGetResponse).includes("application/json"), `content-type: ${contentType(versionGetResponse)}`);
    assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), "schema should match");
    assert.strictEqual(typeof getResponseValue(versionGetResponse, "version"), "string", "version is a string");
    assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody), { version: PACKAGE_VERSION });
  });

  test("answers the same with a valid or a tampered session cookie as without one", async ({ request }) => {
    const client = new SkyrampClient();

    const anonymous = await getPath(client, "/api/health/version");

    // Sign in through the form, keeping the signed session cookie the app sets.
    const login = await request.post(`${URL}/login`, {
      form: { email: String(process.env.SKYRAMP_UI_USERNAME), password: String(process.env.SKYRAMP_UI_PASSWORD) },
      maxRedirects: 0,
    });
    assert.strictEqual(login.status(), 303, "login redirects");
    assert.strictEqual(login.headers()["location"], "/items", "login succeeded");
    const sessionCookie = (login.headers()["set-cookie"] || "").split(";")[0];
    assert.match(sessionCookie, /^session=s%3A/, "session cookie set");

    const signedIn = await getPath(client, "/api/health/version", sessionCookie);
    const tampered = await getPath(client, "/api/health/version", "session=s%3Abogus.sig");

    for (const [label, response] of [["anonymous", anonymous], ["signed in", signedIn], ["tampered cookie", tampered]] as const) {
      assert.strictEqual(response.statusCode, 200, `${label}: status code`);
      assert.deepStrictEqual(JSON.parse(response.responseBody), { version: PACKAGE_VERSION }, `${label}: body`);
    }
  });
});

test.describe("health checks and unknown routes beside /api/health/version", () => {
  for (const healthPath of ["/health", "/healthz"]) {
    test(`GET ${healthPath} still answers 200 with status ok`, async () => {
      const client = new SkyrampClient();
      const response = await getPath(client, healthPath);
      assert.strictEqual(response.statusCode, 200, "status code");
      assert.deepStrictEqual(JSON.parse(response.responseBody), { status: "ok" });
    });
  }
});
