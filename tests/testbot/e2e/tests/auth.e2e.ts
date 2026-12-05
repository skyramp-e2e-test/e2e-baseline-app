// Started from a Skyramp contract draft for GET /api/me.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { bodyOf, credentials, header, postLogin, send, sessionCookie } from "../support/app-client";

async function me(cookie?: string) {
  return send("GET", "/api/me", { headers: cookie ? { Cookie: cookie } : {} });
}

test.describe("sign-in and session", () => {
  test("valid credentials sign the user in", async () => {
    const { email, password } = credentials();
    const login = await postLogin(email, password);
    assert.strictEqual(login.statusCode, 303);
    assert.strictEqual(header(login, "location"), "/items");
    const setCookie = header(login, "set-cookie");
    assert.ok(setCookie.includes("session=s%3A"), "signed session cookie");
    assert.match(setCookie, /HttpOnly/i);
    const response = await me(sessionCookie(login));
    assert.strictEqual(response.statusCode, 200);
    assert.deepStrictEqual(bodyOf(response), { email: email.toLowerCase() });
  });
});
