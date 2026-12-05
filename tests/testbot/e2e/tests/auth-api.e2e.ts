// Started from a Skyramp contract draft (auth-api.spec.js): sign in, who am I, sign out.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, credentials } from "../support/app-api";

async function signIn(client: SkyrampClient, email: string, password: string) {
  return client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams: { email, password } });
}

async function me(client: SkyrampClient, cookies?: Record<string, string>) {
  return client.sendRequest({ url: APP_URL, path: "/api/me", method: "GET", cookies });
}

test.describe("sign-in API", () => {
  test("POST /login with correct credentials sets a session that /api/me reports", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const res = await signIn(client, email, password);
    assert.strictEqual(res.statusCode, 303, "status code");
    assert.strictEqual(res.responseHeaders["Location"], "/items");
    assert.match(res.responseHeaders["Set-Cookie"] || "", /^session=s%3A/);
    assert.ok(res.cookies?.session, "session cookie set");
    const who = await me(client, { session: res.cookies!.session });
    assert.strictEqual(who.statusCode, 200, "/api/me status");
    assert.deepStrictEqual(JSON.parse(who.responseBody), { email });
  });

  test("POST /login refuses a wrong password, a wrong-case password, an unknown email and an empty form", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const attempts: Record<string, Record<string, string>> = {
      "wrong password": { email, password: "wrong-password" },
      "password in other case": { email, password: password.toUpperCase() === password ? password.toLowerCase() : password.toUpperCase() },
      "unknown email": { email: `nobody-${Date.now()}@example.com`, password },
      "empty form": {},
    };
    for (const [label, formParams] of Object.entries(attempts)) {
      const res = await client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams });
      assert.strictEqual(res.statusCode, 303, `${label}: status code`);
      assert.strictEqual(res.responseHeaders["Location"], "/login?error=1", `${label}: Location`);
      assert.ok(!/session=/.test(res.responseHeaders["Set-Cookie"] || ""), `${label}: no session cookie`);
    }
  });

  test("GET /api/me without a validly signed session answers 401", async () => {
    const client = new SkyrampClient();
    const { email } = credentials();
    const cases: Record<string, Record<string, string> | undefined> = {
      "no cookie": undefined,
      "unsigned cookie": { session: email },
      "forged signature": { session: `s%3A${encodeURIComponent(email)}.forged` },
    };
    for (const [label, cookies] of Object.entries(cases)) {
      const res = await me(client, cookies);
      assert.strictEqual(res.statusCode, 401, `${label}: status code`);
      assert.deepStrictEqual(JSON.parse(res.responseBody), { error: "Not signed in" }, `${label}: body`);
    }
  });

  test("POST /logout clears the session and redirects home", async ({ request }) => {
    const { email, password } = credentials();
    // Playwright's request context keeps a cookie jar across the requests, as a browser would.
    const login = await request.post(`${APP_URL}/login`, { form: { email, password }, maxRedirects: 0 });
    assert.strictEqual(login.status(), 303, "login status");
    assert.strictEqual((await request.get(`${APP_URL}/api/me`)).status(), 200, "signed in before logout");
    const out = await request.post(`${APP_URL}/logout`, { maxRedirects: 0 });
    assert.strictEqual(out.status(), 303, "logout status");
    assert.strictEqual(out.headers()["location"], "/");
    const after = await request.get(`${APP_URL}/api/me`);
    assert.strictEqual(after.status(), 401, "/api/me after logout");
    assert.deepStrictEqual(await after.json(), { error: "Not signed in" });
  });
});
