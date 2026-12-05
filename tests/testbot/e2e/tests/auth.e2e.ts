// Contract tests for sign-in, GET /api/me and sign-out, from the Skyramp draft for GET /api/me.
import { test, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, client, body } from "../support/app-api";

const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

async function login(email: string, password: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    headers: FORM,
    body: new URLSearchParams({ email, password }).toString(),
  });
}

async function me(cookie?: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/me",
    method: "GET",
    headers: cookie ? { Cookie: cookie } : {},
  });
}

function sessionCookie(response: { responseHeaders?: Record<string, string> }): string | undefined {
  return response.responseHeaders?.["Set-Cookie"];
}

test.describe("POST /login", () => {
  test("correct credentials redirect to /items with a signed session that /api/me reads", async () => {
    const { email, password } = credentials();
    const response = await login(email, password);

    assert.strictEqual(response.statusCode, 303);
    assert.strictEqual(response.responseHeaders?.Location, "/items");
    const setCookie = sessionCookie(response) ?? "";
    assert.match(setCookie, /^session=s%3A/);
    assert.match(setCookie, /HttpOnly/);

    const who = await me(setCookie.split(";")[0]);
    assert.strictEqual(who.statusCode, 200);
    assert.deepStrictEqual(body(who), { email: email.toLowerCase() });
  });
});

test.describe("GET /api/me", () => {
  test("without a session answers 401 {error: Not signed in}", async () => {
    const response = await me();
    assert.strictEqual(response.statusCode, 401, "status code");
    assert.ok(checkSchema(response, `{"error": "Not signed in"}`), "schema should match");
    assert.deepStrictEqual(body(response), { error: "Not signed in" });
  });
});

test("POST /logout redirects home and clears the session cookie", async () => {
  const { email, password } = credentials();
  const cookie = (sessionCookie(await login(email, password)) ?? "").split(";")[0];

  const response = await client.sendRequest({
    url: APP_URL,
    path: "/logout",
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.strictEqual(response.statusCode, 303);
  assert.strictEqual(response.responseHeaders?.Location, "/");
  const cleared = sessionCookie(response) ?? "";
  assert.match(cleared, /^session=;/);
  const expires = /Expires=([^;]+)/.exec(cleared)?.[1];
  assert.ok(expires && Date.parse(expires) < Date.now(), `cookie expires in the past: ${cleared}`);

  // A client that applies the cleared cookie sends none.
  const after = await me();
  assert.strictEqual(after.statusCode, 401);
  assert.deepStrictEqual(body(after), { error: "Not signed in" });
});
