// Started from a Skyramp contract draft for GET /api/ping.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { bodyOf, credentials, header, postLogin, send, sessionCookie } from "../support/app-client";

async function assertPage(path: string, text: string) {
  const response = await send("GET", path);
  assert.strictEqual(response.statusCode, 200);
  assert.match(header(response, "content-type"), /text\/html/);
  assert.ok(response.responseBody.includes(text), `${path} contains ${text}`);
}

test.describe("GET /api/ping", () => {
  test("an anonymous caller gets a pong", async () => {
    const response = await send("GET", "/api/ping");
    assert.strictEqual(response.statusCode, 200, "status code");
    assert.match(header(response, "content-type"), /application\/json/);
    assert.deepStrictEqual(bodyOf(response), { pong: true });
  });

  test("a signed-in caller and a tampered session get the same pong", async () => {
    const { email, password } = credentials();
    const login = await postLogin(email, password);
    assert.strictEqual(login.statusCode, 303, "sign-in status");
    const cookie = sessionCookie(login);
    assert.ok(cookie.startsWith("session=s%3A"), "sign-in sets a signed session cookie");

    for (const sent of [cookie, "session=s%3Aforged.invalidsig"]) {
      const response = await send("GET", "/api/ping", { headers: { Cookie: sent } });
      assert.strictEqual(response.statusCode, 200, `status with ${sent.slice(0, 20)}`);
      assert.deepStrictEqual(bodyOf(response), { pong: true });
    }
  });

  test("a malformed JSON body is refused as a client error, not a server error", async () => {
    const response = await send("GET", "/api/ping", {
      body: "{bad",
      headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(response.statusCode, 400, "malformed JSON answers 400");
  });
});

test.describe("health checks", () => {
  test("GET /health answers ok", async () => {
    const response = await send("GET", "/health");
    assert.strictEqual(response.statusCode, 200);
    assert.deepStrictEqual(bodyOf(response), { status: "ok" });
  });
});

test.describe("pages", () => {
  test("GET / serves its page", async () => {
    await assertPage("/", "E2E Baseline App");
  });

  test("GET /login serves its page", async () => {
    await assertPage("/login", "Sign in");
  });

  test("GET /items serves its page", async () => {
    await assertPage("/items", "<h1>Items</h1>");
  });
});
