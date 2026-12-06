// Sign-in, /api/me and sign-out. Started from a Skyramp integration draft.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, SEEDED_EMAIL, SEEDED_PASSWORD, authHeaders, header, json, signIn } from "../support/services";

async function me(cookie?: string) {
  const client = new SkyrampClient();
  return client.sendRequest({
    url: APP_URL,
    path: "/api/me",
    method: "GET",
    headers: authHeaders(cookie ? { Cookie: `session=${cookie}` } : {}),
  });
}

test("POST /login with the seeded user signs in and /api/me reports the email", async () => {
  const { response: loginPostResponse, session } = await signIn("Test@Example.com", SEEDED_PASSWORD);
  assert.strictEqual(loginPostResponse.statusCode, 303, "status code");
  assert.strictEqual(header(loginPostResponse, "location"), "/items", "redirects to /items");
  assert.ok(session, "sets the session cookie");

  const meGetResponse = await me(session);
  assert.strictEqual(meGetResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(json(meGetResponse), { email: SEEDED_EMAIL });
});
