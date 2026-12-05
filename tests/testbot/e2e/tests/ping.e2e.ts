// Started from a Skyramp contract draft for GET /api/ping.
import { test, checkSchema, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";
import { body, credentials, header, newClient, postLogin, send, sessionCookie } from "../support/http";

test.describe("GET /api/ping", () => {
  test("answers 200 with {pong: true}, signed out and signed in", async () => {
    const client = newClient();
    const expectedPingGetResponseBody = `{
      "pong": true
    }`;

    const pingGetResponse = await send(client, "GET", "/api/ping");
    assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
    assert.ok(header(pingGetResponse, "content-type").includes("application/json"), "content-type is JSON");
    assert.deepStrictEqual(body(pingGetResponse), { pong: true });
    assert.strictEqual(typeof getResponseValue(pingGetResponse, "pong"), "boolean", "pong is a boolean");

    const { email, password } = credentials();
    const login = await postLogin(client, { email, password });
    const cookie = sessionCookie(login);
    assert.ok(cookie.length > "session=".length, "signed in");
    const signedIn = await send(client, "GET", "/api/ping", { headers: { Cookie: cookie } });
    assert.strictEqual(signedIn.statusCode, 200, "status code with a session");
    assert.ok(header(signedIn, "content-type").includes("application/json"), "content-type is JSON with a session");
    assert.deepStrictEqual(body(signedIn), { pong: true });
  });

  test("other methods fall to the 404 handler like an unknown route", async () => {
    const client = newClient();
    const post = await send(client, "POST", "/api/ping", { body: {} });
    assert.strictEqual(post.statusCode, 404, "POST /api/ping status");
    assert.deepStrictEqual(body(post), { error: "Not found" });

    const unknown = await send(client, "GET", "/api/does-not-exist");
    assert.strictEqual(unknown.statusCode, 404, "unknown route status");
    assert.deepStrictEqual(body(unknown), { error: "Not found" });
  });
});
