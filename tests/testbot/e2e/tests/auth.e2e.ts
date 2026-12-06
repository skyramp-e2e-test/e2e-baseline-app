// Started from a Skyramp contract draft for GET /api/me.
import { test } from "@playwright/test";
import { checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { credentials, header, json, send, signIn } from "../support/app-api";

const expectedMeResponseBody = `{
    "email": "user@example.com"
}`;

test.describe("POST /login", () => {
  test("valid credentials, with the email in any case, sign in", async () => {
    const { email, password } = credentials();
    const mixedCase = email.replace(/^[^@]+/, (local) => local.toUpperCase());
    const login = await signIn(mixedCase, password);
    assert.strictEqual(login.statusCode, 303, "status code");
    assert.strictEqual(header(login, "Location"), "/items");
    assert.ok(login.cookie, "a session cookie is set");
    const me = await send({ path: "/api/me", method: "GET", headers: { Cookie: login.cookie! } });
    assert.strictEqual(me.statusCode, 200);
    assert.ok(checkSchema(me, expectedMeResponseBody), "schema should match");
    assert.deepStrictEqual(json(me), { email: email.toLowerCase() });
  });
});

test.describe("GET /api/me", () => {
  test("no cookie or a tampered cookie gets 401", async () => {
    for (const headers of [{}, { Cookie: "session=s%3Afoo.bad" }]) {
      const me = await send({ path: "/api/me", method: "GET", headers });
      assert.strictEqual(me.statusCode, 401);
      assert.deepStrictEqual(json(me), { error: "Not signed in" });
    }
  });
});
