// GET /api/ping: an unauthenticated liveness answer of exactly {"pong": true}.
// Started from Skyramp draft ping.spec.js.
import { test } from "@playwright/test";
import assert from "assert";
import { json, send, signIn } from "../support/app-api";

test.describe("GET /api/ping", () => {
  test("answers 200 with exactly {pong: true} without sign-in", async () => {
    const res = await send("GET", "/api/ping");
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.ok(String(res.responseHeaders["Content-Type"]).includes("application/json"), "JSON content type");
    assert.deepStrictEqual(json(res), { pong: true });
  });

  test("answers the same with a valid or a tampered session cookie", async () => {
    const cookie = await signIn();
    for (const c of [cookie, "session=s%3Atampered.xyz"]) {
      const res = await send("GET", "/api/ping", { headers: { Cookie: c } });
      assert.strictEqual(res.statusCode, 200, "status code");
      assert.deepStrictEqual(json(res), { pong: true });
    }
  });
});
