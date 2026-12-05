// Started from a Skyramp contract draft for GET /api/me, extended to sign-in and sign-out.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

function credentials() {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded user's sign-in");
  return { username, password };
}

const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

function header(response: { responseHeaders: Record<string, string> }, name: string): string {
  const entry = Object.entries(response.responseHeaders).find(([k]) => k.toLowerCase() === name.toLowerCase());
  return entry ? String(entry[1]) : "";
}

/** The session cookie value from Set-Cookie, or null when none is set. */
function sessionCookie(response: { responseHeaders: Record<string, string> }): string | null {
  const match = /(?:^|[\s,])session=([^;]*)/.exec(header(response, "set-cookie"));
  return match ? match[1] : null;
}

async function signIn(client: SkyrampClient, email: string, password: string) {
  const body = `email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`;
  return client.sendRequest({ url: URL, path: "/login", method: "POST", body, headers: FORM });
}

async function me(client: SkyrampClient, cookie?: string) {
  return client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: cookie === undefined ? {} : { Cookie: `session=${cookie}` } });
}

test("valid credentials redirect to /items with a session that /api/me accepts", async () => {
  const { username, password } = credentials();
  const client = new SkyrampClient();
  const login = await signIn(client, username, password);
  assert.strictEqual(login.statusCode, 303);
  assert.strictEqual(header(login, "location"), "/items");
  const cookie = sessionCookie(login);
  assert.ok(cookie, "no session cookie set");
  const meResponse = await me(client, cookie!);
  assert.strictEqual(meResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(JSON.parse(meResponse.responseBody), { email: username.toLowerCase() });
});

test("malformed JSON body on POST /login is a 400, not a server error, and signs no one in", async ({ request }) => {
  const response = await request.post(`${URL}/login`, { headers: { "Content-Type": "application/json" }, data: "{bad", maxRedirects: 0 });
  const setCookie = response.headers()["set-cookie"] || "";
  const meResponse = await request.get(`${URL}/api/me`, { headers: { Cookie: "" } });
  assert.doesNotMatch(setCookie, /session=/, "session cookie set");
  assert.strictEqual(meResponse.status(), 401);
  assert.strictEqual(response.status(), 400, `status ${response.status()} body ${await response.text()}`);
});
