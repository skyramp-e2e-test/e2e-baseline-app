// Contract tests for GET /api/health/version: it answers the app's package.json version, signed in or not.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/health/version --method GET).
import { test, SkyrampClient, checkSchema, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";
import fs from "fs";
import path from "path";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it must hold the address or login these tests use`);
  return value;
}

// URL for test requests: the app, from its variable only.
const URL = requireEnv("SKYRAMP_TEST_BASE_URL");

// The version the endpoint must answer: the "version" field of the app's package.json (1.0.0).
const APP_PACKAGE_JSON = path.resolve(__dirname, "..", "..", "..", "..", "package.json");
const PACKAGE_VERSION: string = JSON.parse(fs.readFileSync(APP_PACKAGE_JSON, "utf8")).version;
const EXPECTED_VERSION = "1.0.0";

const expectedVersionGetResponseBody = `{
    "version": "1.0.0"
}`;

function headerValue(response: { responseHeaders?: { [name: string]: string } }, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  const value = key === undefined ? undefined : (headers[key] as unknown);
  return Array.isArray(value) ? value.join(", ") : String(value ?? "");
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

test("anonymous GET /api/health/version answers 200 JSON with the package.json version", async () => {
  assert.strictEqual(PACKAGE_VERSION, EXPECTED_VERSION, "package.json version");
  const client = new SkyrampClient();

  const versionGetResponse = await getVersion(client);

  assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
  assert.match(headerValue(versionGetResponse, "content-type"), /^application\/json/, "content-type");
  assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), "schema should match");
  assert.strictEqual(typeof getResponseValue(versionGetResponse, "version"), "string", "version is a string");
  assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody as string), { version: PACKAGE_VERSION });
});

test("GET /api/health/version answers the same with and without a signed-in session", async () => {
  const client = new SkyrampClient();

  // Sign in through the login form; the session cookie comes with its 303 answer.
  const loginResponse = await client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    headers: {},
    formParams: {
      email: requireEnv("SKYRAMP_UI_USERNAME"),
      password: requireEnv("SKYRAMP_UI_PASSWORD"),
    },
  });
  const session = (loginResponse.cookies || {})["session"];
  assert.ok(session, `login should set a session cookie (status ${loginResponse.statusCode})`);

  const signedIn = await getVersion(client, { session });
  const anonymous = await getVersion(client);

  assert.strictEqual(signedIn.statusCode, 200, "signed-in status code");
  assert.strictEqual(anonymous.statusCode, 200, "anonymous status code");
  assert.deepStrictEqual(JSON.parse(signedIn.responseBody as string), { version: EXPECTED_VERSION });
  assert.deepStrictEqual(JSON.parse(anonymous.responseBody as string), { version: EXPECTED_VERSION });
});

test("GET /api/health/version answers the same as anonymous with a session cookie that does not verify", async () => {
  const client = new SkyrampClient();

  const versionGetResponse = await getVersion(client, { session: "s%3Afoo.bar" });

  assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody as string), { version: EXPECTED_VERSION });
});

test("GET /api/health/version is stable across requests and /health and /healthz still answer ok", async () => {
  const client = new SkyrampClient();

  const first = await getVersion(client);
  const second = await getVersion(client);
  assert.strictEqual(first.statusCode, 200, "first status code");
  assert.strictEqual(second.statusCode, 200, "second status code");
  assert.deepStrictEqual(JSON.parse(first.responseBody as string), { version: EXPECTED_VERSION });
  assert.strictEqual(second.responseBody, first.responseBody, "same body on repeat");

  for (const healthPath of ["/health", "/healthz"]) {
    const health = await client.sendRequest({ url: URL, path: healthPath, method: "GET", headers: {} });
    assert.strictEqual(health.statusCode, 200, `${healthPath} status code`);
    assert.deepStrictEqual(JSON.parse(health.responseBody as string), { status: "ok" }, `${healthPath} body`);
  }
});
