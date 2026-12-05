// Started from a Skyramp contract draft for GET /api/me.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { body, newClient, send } from "../support/http";

test.describe("health, sign-in, session and pages", () => {
  test("GET /health and GET /healthz answer 200 {status: ok}", async () => {
    const client = newClient();
    for (const path of ["/health", "/healthz"]) {
      const resp = await send(client, "GET", path);
      assert.strictEqual(resp.statusCode, 200, `${path} status`);
      assert.deepStrictEqual(body(resp), { status: "ok" }, `${path} body`);
    }
  });
});
