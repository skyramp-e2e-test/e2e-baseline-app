// Started from a Skyramp v1.3.56 contract draft for GET /api/health/version, then fixed and strengthened.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";
import fs from "fs";
import path from "path";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the app should report: the one in the application's own package.json.
const APP_PACKAGE_JSON = path.join(__dirname, "..", "..", "..", "..", "package.json");
const EXPECTED_VERSION: string = JSON.parse(fs.readFileSync(APP_PACKAGE_JSON, "utf8")).version;

function headerValue(headers: { [name: string]: string } | undefined, name: string): string {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers![key] : "";
}

async function getVersion(client: SkyrampClient, cookies?: { [name: string]: string }) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: {},
    ...(cookies ? { cookies } : {}),
  });
}

test("version route answers anonymously with only the package.json version", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  assert.strictEqual(EXPECTED_VERSION, "1.0.0", "package.json version on this branch");

  // Execute Request
  const versionGetResponse = await getVersion(client);

  assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
  assert.match(headerValue(versionGetResponse.responseHeaders, "Content-Type"), /^application\/json/, "content type");
  const body = JSON.parse(versionGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["version"], "only the version field");
  assert.strictEqual(typeof body.version, "string", "version is a string");
  assert.strictEqual(body.version, EXPECTED_VERSION, "version equals package.json version");
});

test("version route gives a signed-in user the same answer as an anonymous one", async () => {
  const client = new SkyrampClient();

  // Sign in with the login the run provides, keeping the session cookie.
  const loginResponse = await client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    formParams: { email: process.env.SKYRAMP_UI_USERNAME ?? "", password: process.env.SKYRAMP_UI_PASSWORD ?? "" },
  });
  assert.strictEqual(loginResponse.statusCode, 303, "login redirects");
  assert.strictEqual(headerValue(loginResponse.responseHeaders, "Location"), "/items", "login succeeded");
  const session = (loginResponse.cookies || {})["session"];
  assert.ok(session, "login set the session cookie");
  const cookies = { session };

  // The cookie really signs the user in.
  const meResponse = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: {}, cookies });
  assert.strictEqual(meResponse.statusCode, 200, "session cookie is accepted");

  const signedIn = await getVersion(client, cookies);
  const anonymous = await getVersion(client);

  assert.strictEqual(signedIn.statusCode, 200, "signed-in status code");
  assert.strictEqual(anonymous.statusCode, 200, "anonymous status code");
  assert.deepStrictEqual(JSON.parse(signedIn.responseBody), { version: EXPECTED_VERSION }, "signed-in body");
  assert.deepStrictEqual(JSON.parse(anonymous.responseBody), { version: EXPECTED_VERSION }, "anonymous body");
});

for (const healthPath of ["/health", "/healthz"]) {
  test(`${healthPath} still answers ok`, async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: URL, path: healthPath, method: "GET", headers: {} });
    assert.strictEqual(response.statusCode, 200, "status code");
    assert.deepStrictEqual(JSON.parse(response.responseBody), { status: "ok" }, "body");
  });
}
