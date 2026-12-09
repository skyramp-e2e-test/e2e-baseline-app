// Contract tests for GET /api/health/version and the existing health checks.
// Started from a Skyramp draft (skyramp generate contract rest .../api/health/version --method GET).
import { readFileSync } from "fs";
import * as path from "path";
import { test, SkyrampClient, checkSchema, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set: it must hold the address of the app under test`);
  }
  return value;
}

// URL for test requests
const URL = requireEnv("SKYRAMP_TEST_BASE_URL");

// The version the app declares in its own package.json (the repository root).
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

async function getVersion(client: SkyrampClient, extraHeaders: Record<string, string> = {}) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: extraHeaders,
  });
}

function assertVersionAnswer(response: any, label: string) {
  assert.strictEqual(response.statusCode, 200, `${label}: status code`);
  const contentType = Object.entries(response.responseHeaders ?? {}).find(
    ([name]) => name.toLowerCase() === "content-type",
  )?.[1];
  assert.ok(
    String(contentType ?? "").startsWith("application/json"),
    `${label}: content-type should be application/json, got ${contentType}`,
  );
  assert.deepStrictEqual(JSON.parse(response.responseBody), { version: PACKAGE_VERSION }, `${label}: body`);
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with the version declared in package.json", async () => {
    assert.strictEqual(PACKAGE_VERSION, "1.0.0", "package.json version");
    const client = new SkyrampClient();

    // Expected Response Body
    const expectedVersionGetResponseBody = `{
        "version": "1.0.0"
    }`;

    const versionGetResponse = await getVersion(client);

    assert.strictEqual(versionGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), "schema should match");
    assert.strictEqual(getResponseValue(versionGetResponse, "version"), "1.0.0", "version");
    assertVersionAnswer(versionGetResponse, "no cookie");
    assert.deepStrictEqual(Object.keys(JSON.parse(versionGetResponse.responseBody)), ["version"], "only key");
  });

  test("answers the same without a session, with a tampered session and when signed in", async () => {
    const client = new SkyrampClient();

    const anonymous = await getVersion(client);
    assertVersionAnswer(anonymous, "no cookie");

    const tampered = await getVersion(client, { Cookie: "session=s%3Atest%40example.com.bad" });
    assertVersionAnswer(tampered, "tampered session cookie");

    const login = await client.sendRequest({
      url: URL,
      path: "/login",
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      formParams: {
        email: requireEnv("SKYRAMP_UI_USERNAME"),
        password: requireEnv("SKYRAMP_UI_PASSWORD"),
      },
    });
    const setCookie = Object.entries(login.responseHeaders ?? {}).find(
      ([name]) => name.toLowerCase() === "set-cookie",
    )?.[1];
    const session = login.cookies?.session ?? /session=([^;]+)/.exec(String(setCookie ?? ""))?.[1];
    assert.ok(session, `sign-in should set a session cookie (status ${login.statusCode})`);

    const signedIn = await getVersion(client, { Cookie: `session=${session}` });
    assertVersionAnswer(signedIn, "signed in");
    assert.strictEqual(signedIn.responseBody, anonymous.responseBody, "signed-in body equals cookieless body");
    assert.strictEqual(tampered.responseBody, anonymous.responseBody, "tampered body equals cookieless body");
  });

  test("returns the same version on repeated requests", async () => {
    const client = new SkyrampClient();
    const first = await getVersion(client);
    const second = await getVersion(client);
    assertVersionAnswer(first, "first request");
    assertVersionAnswer(second, "second request");
    assert.deepStrictEqual(JSON.parse(second.responseBody), JSON.parse(first.responseBody), "bodies identical");
  });
});

test.describe("existing health checks", () => {
  for (const route of ["/health", "/healthz"]) {
    test(`GET ${route} still answers 200 {"status":"ok"}`, async () => {
      const client = new SkyrampClient();
      const response = await client.sendRequest({ url: URL, path: route, method: "GET" });
      assert.strictEqual(response.statusCode, 200, `${route}: status code`);
      assert.deepStrictEqual(JSON.parse(response.responseBody), { status: "ok" }, `${route}: body`);
    });
  }
});
