// Started from a Skyramp v1.3.56 contract test draft:
// skyramp generate contract rest http://localhost:3000/api/health/version --framework playwright --language javascript --method GET \
//   --response-data {"version":"1.0.0"} --response-status-code 200
import * as fs from "fs";
import * as path from "path";
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The app's own manifest at the repository root: the version the endpoint must report.
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

const EXPECTED_BODY = { version: "1.0.0" };

type Response = { statusCode: number; responseHeaders: Record<string, string>; responseBody: string; cookies?: Record<string, string> };

function header(response: Response, name: string): string {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? response.responseHeaders[key] : "";
}

function assertVersionResponse(response: Response, label: string): void {
  assert.strictEqual(response.statusCode, 200, `${label}: status code`);
  assert.match(header(response, "content-type"), /^application\/json/, `${label}: content type`);
  assert.deepStrictEqual(JSON.parse(response.responseBody), EXPECTED_BODY, `${label}: body`);
}

async function getVersion(client: SkyrampClient, headers: Record<string, string>): Promise<Response> {
  return (await client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: headers,
  })) as unknown as Response;
}

// contract test for /api/health/version GET
test("version endpoint answers 200 with the package.json version as its only field", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  // Execute Request, with no cookies
  const versionGetResponse = await getVersion(client, {});

  assertVersionResponse(versionGetResponse, "GET /api/health/version");
  const body = JSON.parse(versionGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ["version"], "version is the only field");
  assert.strictEqual(typeof body.version, "string", "version is a string");
  assert.match(body.version, /^\d+\.\d+\.\d+/, "version looks like a semantic version");
  assert.strictEqual(body.version, PACKAGE_VERSION, "version equals package.json version");
});

test("version endpoint needs no sign-in and ignores an invalid session cookie", async () => {
  const client = new SkyrampClient();

  // 1) No Cookie header
  assertVersionResponse(await getVersion(client, {}), "without a cookie");

  // 2) A tampered session cookie: /api/me refuses it, the version endpoint still answers
  const bogus = { Cookie: "session=s%3Abogus.invalidsig" };
  const meWithBogus = (await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: bogus })) as unknown as Response;
  assert.strictEqual(meWithBogus.statusCode, 401, "GET /api/me with an invalid session cookie is refused");
  assertVersionResponse(await getVersion(client, bogus), "with an invalid session cookie");
});

test("version endpoint answers the same to a signed-in user", async () => {
  const client = new SkyrampClient();

  const loginResponse = (await client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    formParams: { email: process.env.SKYRAMP_UI_USERNAME, password: process.env.SKYRAMP_UI_PASSWORD },
  })) as unknown as Response;
  assert.strictEqual(loginResponse.statusCode, 303, "login status code");
  assert.strictEqual(header(loginResponse, "location"), "/items", "login redirects to /items");
  const session = loginResponse.cookies?.session;
  assert.ok(session, "login sets the session cookie");
  const signedIn = { Cookie: `session=${session}` };

  // The cookie is a valid session: /api/me accepts it
  const me = (await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: signedIn })) as unknown as Response;
  assert.strictEqual(me.statusCode, 200, "GET /api/me with the session cookie");

  assertVersionResponse(await getVersion(client, signedIn), "signed in");
});

test("app built from its Dockerfile starts and serves health and version", async () => {
  const client = new SkyrampClient();

  const health = (await client.sendRequest({ url: URL, path: "/health", method: "GET" })) as unknown as Response;
  assert.strictEqual(health.statusCode, 200, "GET /health status code");
  assert.deepStrictEqual(JSON.parse(health.responseBody), { status: "ok" }, "GET /health body");

  const version = await getVersion(client, {});
  assert.strictEqual(version.statusCode, 200, "GET /api/health/version status code");
});
