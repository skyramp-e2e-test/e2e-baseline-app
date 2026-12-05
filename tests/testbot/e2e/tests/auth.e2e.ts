// Sign-in, /api/me and sign-out. Started from a Skyramp integration draft (login -> me -> logout).
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, jsonBody } from "../support/app-api";

const SIGN_IN_EMAIL = process.env.SKYRAMP_UI_USERNAME as string;
const SIGN_IN_PASSWORD = process.env.SKYRAMP_UI_PASSWORD as string;

async function login(client: SkyrampClient, email: string, password: string) {
  return client.sendRequest({ url: APP_URL, path: "/login", method: "POST", formParams: { email, password } });
}

test("sign-in with the seeded user, in mixed case with spaces, gives a session /api/me reports", async () => {
  const client = new SkyrampClient();
  const loginPostResponse = await login(client, `  ${SIGN_IN_EMAIL.toUpperCase()}  `, SIGN_IN_PASSWORD);
  assert.strictEqual(loginPostResponse.statusCode, 303, "status code");
  assert.strictEqual(loginPostResponse.responseHeaders["Location"], "/items", "redirect");
  const session = loginPostResponse.cookies["session"];
  assert.ok(session, "session cookie set");

  const meGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/me", method: "GET", cookies: { session } });
  assert.strictEqual(meGetResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(jsonBody(meGetResponse), { email: SIGN_IN_EMAIL.toLowerCase() }, "me body");
});
