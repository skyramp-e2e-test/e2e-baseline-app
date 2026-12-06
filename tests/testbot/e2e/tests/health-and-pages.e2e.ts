// Started from a Skyramp contract draft for GET /health.
import { test } from "@playwright/test";
import { checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { json, send } from "../support/app-api";

const expectedHealthResponseBody = `{
    "status": "ok"
}`;

test.describe("health checks and pages", () => {
  test("GET /health and GET /healthz answer 200 {status: ok}", async () => {
    for (const path of ["/health", "/healthz"]) {
      const r = await send({ path, method: "GET" });
      assert.strictEqual(r.statusCode, 200, `${path} status`);
      assert.ok(checkSchema(r, expectedHealthResponseBody), "schema should match");
      assert.deepStrictEqual(json(r), { status: "ok" });
    }
  });
});
