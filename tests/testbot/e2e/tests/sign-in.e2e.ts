// Contract tests for sign-in, /api/me (started from a Skyramp contract draft of GET /api/me).
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { send, json, header, credentials } from "../support/app-api";

test.describe("sign-in", () => {
  test("POST /login with the seeded user sets a session that /api/me reports", async () => {
    const { email, password } = credentials();
    const reply = await send({ path: "/login", method: "POST", formParams: { email, password } });
    assert.strictEqual(reply.statusCode, 303, "status code");
    assert.strictEqual(header(reply, "location"), "/items", "redirects to /items");
    assert.ok(reply.cookies.session, "session cookie set");
    const me = await send({ path: "/api/me", method: "GET", cookie: `session=${reply.cookies.session}` });
    assert.strictEqual(me.statusCode, 200, "/api/me status");
    assert.deepStrictEqual(json(me), { email: email.trim().toLowerCase() });
  });
});
