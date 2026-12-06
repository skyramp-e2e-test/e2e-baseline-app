// Sign-in, the session cookie, /api/me and sign-out.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, header, json, postLogin, signIn, testUser } from "../support/app-api";

function getMe(client: SkyrampClient, session?: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/me",
    method: "GET",
    ...(session === undefined ? {} : { cookies: { session } }),
  });
}

test("signing in with the seeded user redirects to items and starts a session", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  const loginPostResponse = await postLogin(client, email, password);
  assert.strictEqual(loginPostResponse.statusCode, 303, "status code");
  assert.strictEqual(header(loginPostResponse, "location"), "/items", "redirects to /items");
  const session = (loginPostResponse.cookies || {})["session"];
  assert.ok(session, "sets the session cookie");

  const meGetResponse = await getMe(client, session);
  assert.strictEqual(meGetResponse.statusCode, 200, "me status code");
  assert.deepStrictEqual(json(meGetResponse), { email: email.trim().toLowerCase() }, "me body");
});

test("the email is matched ignoring surrounding spaces and letter case", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  const [local, domain] = email.split("@");
  const variant = `  ${local.toUpperCase()}@${domain.charAt(0).toUpperCase()}${domain.slice(1).toLowerCase()} `;
  const loginPostResponse = await postLogin(client, variant, password);
  assert.strictEqual(loginPostResponse.statusCode, 303, "status code");
  assert.strictEqual(header(loginPostResponse, "location"), "/items", "redirects to /items");
  const session = (loginPostResponse.cookies || {})["session"];
  assert.ok(session, "sets the session cookie");

  const meGetResponse = await getMe(client, session);
  assert.strictEqual(meGetResponse.statusCode, 200, "me status code");
  assert.deepStrictEqual(json(meGetResponse), { email: email.trim().toLowerCase() }, "me body");
});

test("a wrong password or an unknown email does not sign in", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  for (const [tryEmail, tryPassword] of [[email, `${password}-wrong`], ["nobody@example.com", password]]) {
    const response = await postLogin(client, tryEmail, tryPassword);
    assert.strictEqual(response.statusCode, 303, `${tryEmail} status code`);
    assert.strictEqual(header(response, "location"), "/login?error=1", `${tryEmail} redirects to the login error`);
    assert.strictEqual((response.cookies || {})["session"], undefined, `${tryEmail} sets no session cookie`);
    assert.strictEqual(header(response, "set-cookie"), undefined, `${tryEmail} sets no cookie`);
  }
  const meGetResponse = await getMe(client);
  assert.strictEqual(meGetResponse.statusCode, 401, "me status code afterwards");
});

test("me answers 401 without a session or with a tampered one", async () => {
  const client = new SkyrampClient();
  const noCookie = await getMe(client);
  assert.strictEqual(noCookie.statusCode, 401, "no cookie status code");
  assert.deepStrictEqual(json(noCookie), { error: "Not signed in" }, "no cookie body");

  const session = await signIn(client);
  const decoded = decodeURIComponent(session);
  const { email } = testUser();
  const tampered = decoded.replace(email.trim().toLowerCase(), "other@example.com");
  assert.notStrictEqual(tampered, decoded, "the cookie's email part was changed");
  const tamperedResponse = await getMe(client, encodeURIComponent(tampered));
  assert.strictEqual(tamperedResponse.statusCode, 401, "tampered cookie status code");
  assert.deepStrictEqual(json(tamperedResponse), { error: "Not signed in" }, "tampered cookie body");
});

test("signing out ends the session", async () => {
  const client = new SkyrampClient();
  const session = await signIn(client);

  const logoutPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/logout",
    method: "POST",
    cookies: { session },
  });
  assert.strictEqual(logoutPostResponse.statusCode, 303, "status code");
  assert.strictEqual(header(logoutPostResponse, "location"), "/", "redirects to /");
  const setCookie = header(logoutPostResponse, "set-cookie") || "";
  assert.match(setCookie, /^session=;/, "clears the session cookie");
  const expires = /Expires=([^;]+)/i.exec(setCookie);
  assert.ok(expires && new Date(expires[1]).getTime() < Date.now(), "the cleared cookie expires in the past");

  const meGetResponse = await getMe(client);
  assert.strictEqual(meGetResponse.statusCode, 401, "me without the cleared cookie");
});
