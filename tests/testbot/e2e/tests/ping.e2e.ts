// GET /api/ping and the health routes beside it. Started from a Skyramp contract draft of GET /api/ping.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, jsonBody } from "../support/app-api";

const SIGN_IN_EMAIL = process.env.SKYRAMP_UI_USERNAME as string;
const SIGN_IN_PASSWORD = process.env.SKYRAMP_UI_PASSWORD as string;

async function ping(client: SkyrampClient, cookies?: Record<string, string>) {
  return client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET", ...(cookies ? { cookies } : {}) });
}

function assertPong(pingGetResponse: any, label: string) {
  assert.strictEqual(pingGetResponse.statusCode, 200, `${label}: status code`);
  assert.match(pingGetResponse.responseHeaders["Content-Type"], /application\/json/, `${label}: content type`);
  assert.deepStrictEqual(jsonBody(pingGetResponse), { pong: true }, `${label}: body`);
}

test("ping without a session answers 200 with pong true", async () => {
  const client = new SkyrampClient();
  assertPong(await ping(client), "no cookie");
});

test("ping answers the same with a signed-in session and with a tampered cookie", async () => {
  const client = new SkyrampClient();
  const loginPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    formParams: { email: SIGN_IN_EMAIL, password: SIGN_IN_PASSWORD },
  });
  assert.strictEqual(loginPostResponse.statusCode, 303, "login status code");
  assert.strictEqual(loginPostResponse.responseHeaders["Location"], "/items", "login redirect");
  const session = loginPostResponse.cookies["session"];
  assert.ok(session, "login set a session cookie");

  assertPong(await ping(client, { session }), "signed in");
  assertPong(await ping(client, { session: "s%3Afoo.bar" }), "tampered cookie");
});

test("health and healthz still answer status ok", async () => {
  const client = new SkyrampClient();
  for (const path of ["/health", "/healthz"]) {
    const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${path} status code`);
    assert.deepStrictEqual(jsonBody(response), { status: "ok" }, `${path} body`);
  }
});
