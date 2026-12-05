// Started from a Skyramp contract draft for GET /api/me (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body, credentials } from "../support/app-api";

const expectedMeGetResponseBody = `{
    "email": "test@example.com"
}`;

test.describe("sign-in session", () => {
  test("POST /login with the seeded credentials redirects to /items and /api/me reports the user", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const loginResponse = await client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams: { email, password } });
    assert.strictEqual(loginResponse.statusCode, 303, "login status");
    assert.strictEqual(loginResponse.responseHeaders?.Location, "/items");
    const session = loginResponse.cookies?.session;
    assert.ok(session, "session cookie is set");

    const meGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/me", method: "GET", cookies: { session } });
    assert.strictEqual(meGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(meGetResponse, expectedMeGetResponseBody), "schema should match");
    assert.deepStrictEqual(body(meGetResponse), { email: "test@example.com" });
  });
});
