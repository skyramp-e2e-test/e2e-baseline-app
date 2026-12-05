// Contract tests for sign-in, session and sign-out.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { send, header, signIn, credentials } from "../support/app-api";

const expectedMeGetResponseBody = `{
    "error": "Not signed in"
}`;

test("the seeded user signs in and GET /api/me returns their email; without a session it is 401", async () => {
  const client = new SkyrampClient();
  const { email, password } = credentials();
  const { reply, session } = await signIn(client, email, password);
  assert.strictEqual(reply.status, 303, "POST /login status");
  assert.strictEqual(header(reply, "location"), "/items", "redirects to /items");
  assert.notStrictEqual(session, "", "sets a session cookie");

  const me = await send(client, { path: "/api/me", method: "GET", headers: { Cookie: `session=${session}` } });
  assert.strictEqual(me.status, 200, "GET /api/me with session status");
  assert.deepStrictEqual(me.json, { email }, "GET /api/me returns the email");

  const meGetResponse: any = await client.sendRequest({ url: process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000", path: "/api/me", method: "GET" });
  assert.strictEqual(meGetResponse.statusCode, 401, "status code");
  assert.ok(checkSchema(meGetResponse, expectedMeGetResponseBody), "schema should match");
  assert.deepStrictEqual(JSON.parse(meGetResponse.responseBody), { error: "Not signed in" }, "401 body");
});
