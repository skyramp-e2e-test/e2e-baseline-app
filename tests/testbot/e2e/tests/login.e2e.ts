// Started from a Skyramp v1.3.56 contract draft for POST /login.
// Signs in as the seeded test user, read from SKYRAMP_UI_USERNAME / SKYRAMP_UI_PASSWORD.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

function sessionCookie(response) {
  const setCookie = response.responseHeaders["Set-Cookie"];
  const all = Array.isArray(setCookie) ? setCookie : setCookie ? [String(setCookie)] : [];
  return all.find((c) => c.startsWith("session="));
}

async function signIn(client, email, password) {
  return client.sendRequest({
    url: URL,
    path: "/login",
    method: "POST",
    headers: FORM,
    formParams: { email, password },
  });
}

// contract test for /login POST
test("POST /login with valid credentials sets a session that GET /api/me reports", async () => {
  const client = new SkyrampClient();
  const email = process.env.SKYRAMP_UI_USERNAME;
  const loginPostResponse = await signIn(client, email, process.env.SKYRAMP_UI_PASSWORD);

  assert.strictEqual(loginPostResponse.statusCode, 303, "status code");
  assert.strictEqual(loginPostResponse.responseHeaders["Location"], "/items", "redirects to /items");
  const cookie = sessionCookie(loginPostResponse);
  assert.ok(cookie && !cookie.startsWith("session=;"), "sets a session cookie");

  const meResponse = await client.sendRequest({
    url: URL,
    path: "/api/me",
    method: "GET",
    headers: { Cookie: cookie.split(";")[0] },
  });
  assert.strictEqual(meResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(JSON.parse(meResponse.responseBody), { email: email.trim().toLowerCase() });
});
