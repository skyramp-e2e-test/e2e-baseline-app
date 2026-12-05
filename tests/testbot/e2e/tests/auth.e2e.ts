// Contract tests for sign-in, GET /api/me and sign-out. Started from a Skyramp contract draft.
import assert from "assert";
import { APP_URL, credentials, send, signIn } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

test("POST /login with the seeded user (any case, padded) sets a signed session and redirects to /items", async () => {
  const { username, password } = credentials();
  const padded = ` ${username.charAt(0).toUpperCase()}${username.slice(1).replace("@e", "@E")} `;
  const { res, session } = await signIn(padded, password);
  assert.strictEqual(res.status, 303, "status code");
  assert.strictEqual(res.headers.get("location"), "/items");
  assert.ok(session && session.startsWith("s%3A"), `signed session cookie: ${session}`);
  const me = await send({ path: "/api/me", method: "GET", headers: { Cookie: `session=${session}` } });
  assert.strictEqual(me.status, 200, "GET /api/me status");
  assert.deepStrictEqual(me.json, { email: username.trim().toLowerCase() });
});

test("POST /login with a wrong password or an unknown email redirects to /login?error=1 without a session", async () => {
  const { username } = credentials();
  for (const [email, password] of [
    [username, "wrong"],
    ["nobody@example.com", "wrong"],
  ]) {
    const { res, session } = await signIn(email, password);
    assert.strictEqual(res.status, 303, `status for ${email}`);
    assert.strictEqual(res.headers.get("location"), "/login?error=1");
    assert.strictEqual(session, null, "no session cookie");
    assert.ok(!(res.headers.get("set-cookie") || "").includes("session="), "no session cookie set");
  }
});

test("POST /logout clears the session cookie and redirects home", async () => {
  const { username, password } = credentials();
  const { session } = await signIn(username, password);
  assert.ok(session, "sign-in set a session cookie");
  const res = await fetch(`${APP_URL}/logout`, {
    method: "POST",
    redirect: "manual",
    headers: { cookie: `session=${session}` },
  });
  assert.strictEqual(res.status, 303, "status code");
  assert.strictEqual(res.headers.get("location"), "/");
  const setCookie = res.headers.get("set-cookie") || "";
  assert.ok(/(^|,\s*)session=;/.test(setCookie), `clears session: ${setCookie}`);
  const expires = /Expires=([^;]+)/i.exec(setCookie);
  assert.ok(expires && Date.parse(expires[1]) < Date.now(), `expired cookie: ${setCookie}`);
});
