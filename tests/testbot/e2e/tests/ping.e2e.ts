// Started from a Skyramp contract draft for GET /api/ping.
import { test } from "@playwright/test";
import { checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { header, json, send, signIn } from "../support/app-api";

const expectedPingResponseBody = `{
    "pong": true
}`;

test.describe("GET /api/ping", () => {
  test("answers 200 with JSON {pong: true} without a session", async () => {
    const pingGetResponse = await send({ path: "/api/ping", method: "GET" });
    assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(pingGetResponse, expectedPingResponseBody), "schema should match");
    assert.match(header(pingGetResponse, "Content-Type") ?? "", /^application\/json/);
    assert.deepStrictEqual(json(pingGetResponse), { pong: true });
  });

  test("answers the same for a signed-in session", async () => {
    const login = await signIn();
    assert.strictEqual(login.statusCode, 303, "sign-in redirects");
    assert.ok(login.cookie, "sign-in sets a session cookie");
    const r = await send({ path: "/api/ping", method: "GET", headers: { Cookie: login.cookie! } });
    assert.strictEqual(r.statusCode, 200, "status code");
    assert.deepStrictEqual(json(r), { pong: true });
  });

  test("ignores a query string and Accept header", async () => {
    const r = await send({ path: "/api/ping?x=1", method: "GET", headers: { Accept: "application/json" } });
    assert.strictEqual(r.statusCode, 200, "status code");
    assert.deepStrictEqual(json(r), { pong: true });
  });

  test("only GET is routed: POST /api/ping gets the JSON 404 any unknown route gets", async () => {
    const ping = await send({ path: "/api/ping", method: "POST" });
    const unknown = await send({ path: "/api/does-not-exist", method: "POST" });
    assert.strictEqual(unknown.statusCode, 404);
    assert.deepStrictEqual(json(unknown), { error: "Not found" });
    assert.strictEqual(ping.statusCode, 404, "POST /api/ping status");
    assert.deepStrictEqual(json(ping), { error: "Not found" });
  });
});
