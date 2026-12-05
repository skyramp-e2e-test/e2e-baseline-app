// Contract tests for GET /api/ping, started from a Skyramp-generated draft (Skyramp v1.3.56).

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Expected Response Body
const expectedPingGetResponseBody = `{
    "pong": true
}`;

type Response = Awaited<ReturnType<SkyrampClient["sendRequest"]>> & {
  statusCode?: number;
  responseBody?: string;
  responseHeaders?: { [name: string]: string | string[] };
  cookies?: { [name: string]: string };
};

function header(response: Response, name: string): string | undefined {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return undefined;
  const value = headers[key];
  return Array.isArray(value) ? value.join(", ") : value;
}

async function sendPing(client: SkyrampClient, headers: { [name: string]: string }): Promise<Response> {
  return (await client.sendRequest({
    url: URL,
    path: "/api/ping",
    method: "GET",
    headers,
  })) as Response;
}

// The answer the requirement names: 200 with a body that is exactly {"pong": true}.
function assertPong(pingGetResponse: Response, label: string) {
  assert.strictEqual(pingGetResponse.statusCode, 200, `${label}: status code`);
  assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), `${label}: schema should match`);
  assert.strictEqual(getResponseValue(pingGetResponse, "pong"), true, `${label}: pong is the boolean true`);
  assert.deepStrictEqual(JSON.parse(pingGetResponse.responseBody || "null"), { pong: true }, `${label}: body`);
}

// contract test for /api/ping GET
test("ping answers 200 with exactly {pong: true} as JSON, the same on a repeat call", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  // Execute Request: no headers, no body
  const pingGetResponse = await sendPing(client, {});

  assertPong(pingGetResponse, "first call");
  const contentType = header(pingGetResponse, "content-type") || "";
  assert.ok(contentType.startsWith("application/json"), `content type is JSON, got "${contentType}"`);
  const parsed = JSON.parse(pingGetResponse.responseBody || "null");
  assert.strictEqual(typeof parsed.pong, "boolean", "pong is a boolean, not a string");
  assert.deepStrictEqual(Object.keys(parsed), ["pong"], "no keys other than pong");

  const secondResponse = await sendPing(client, {});
  assertPong(secondResponse, "second call");
  assert.strictEqual(secondResponse.responseBody, pingGetResponse.responseBody, "second call gives the same body");
});

test("ping needs no sign-in: same answer with no cookie, a tampered cookie, and a signed-in session", async () => {
  const client = new SkyrampClient();

  // 1) No Cookie header
  assertPong(await sendPing(client, {}), "no cookie");

  // 2) A session cookie whose signature does not verify
  assertPong(await sendPing(client, { Cookie: "session=s%3Aevil.bad" }), "tampered cookie");

  // 3) Signed in as the user the app seeds at start-up (its login comes from the run's login variables)
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const loginResponse = (await client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    formParams: { email, password },
  })) as Response;
  const setCookie = header(loginResponse, "set-cookie") || "";
  const match = /(?:^|[\s,;])session=([^;,\s]+)/.exec(setCookie);
  const session = match ? match[1] : loginResponse.cookies?.session;
  assert.ok(session, `sign-in returned a session cookie (status ${loginResponse.statusCode})`);

  // The cookie really signs in: /api/me knows the user
  const meResponse = (await client.sendRequest({
    url: URL,
    path: "/api/me",
    method: "GET",
    headers: { Cookie: `session=${session}` },
  })) as Response;
  assert.strictEqual(meResponse.statusCode, 200, "signed-in /api/me status");

  assertPong(await sendPing(client, { Cookie: `session=${session}` }), "signed in");
});
