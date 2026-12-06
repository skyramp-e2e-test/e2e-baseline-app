// POST /login, GET /api/me and POST /logout with the seeded user.
// Started from Skyramp draft auth.spec.js (GET /api/me 401 -> POST /logout).
import { test } from "@playwright/test";
import assert from "assert";
import { credentials, json, postForm, send, signIn } from "../support/app-api";

function sessionCookie(setCookie: unknown): string | undefined {
  return String(setCookie ?? "").split(";")[0] || undefined;
}

test.describe("sign-in", () => {
  test("valid credentials sign in and /api/me returns the email", async () => {
    const { email, password } = credentials();
    const res = await postForm("/login", { email, password });
    assert.strictEqual(res.statusCode, 303);
    assert.strictEqual(res.responseHeaders["Location"], "/items");
    const cookie = sessionCookie(res.responseHeaders["Set-Cookie"]);
    assert.ok(cookie?.startsWith("session=") && cookie.length > "session=".length, "a session cookie is set");
    const me = await send("GET", "/api/me", { headers: { Cookie: cookie! } });
    assert.strictEqual(me.statusCode, 200);
    assert.deepStrictEqual(json(me), { email: email.toLowerCase() });

    const padded = await postForm("/login", { email: `  ${email.toUpperCase()} `, password });
    assert.strictEqual(padded.statusCode, 303);
    assert.strictEqual(padded.responseHeaders["Location"], "/items");
  });

  test("POST /logout clears the session cookie and redirects home", async () => {
    const cookie = await signIn();
    const res = await postForm("/logout", {}, cookie);
    assert.strictEqual(res.statusCode, 303);
    assert.strictEqual(res.responseHeaders["Location"], "/");
    const setCookie = String(res.responseHeaders["Set-Cookie"]);
    assert.ok(setCookie.startsWith("session=;"), `session cleared: ${setCookie}`);
    const expires = /Expires=([^;]+)/.exec(setCookie)?.[1];
    assert.ok(expires && Date.parse(expires) < Date.now(), "cookie expires in the past");
  });
});
