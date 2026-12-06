// Health checks, the served pages and static assets.
// Started from a Skyramp contract draft for GET /health.
import assert from "assert";
import { test, checkSchema } from "@skyramp/skyramp";
import { json, send } from "../app-api";

test("health and healthz answer 200 {status: ok}", async () => {
  for (const path of ["/health", "/healthz"]) {
    const response = await send("GET", path);
    assert.strictEqual(response.statusCode, 200, `${path} status`);
    assert.ok(checkSchema(response, `{"status": "ok"}`), `${path} schema`);
    assert.deepStrictEqual(json(response), { status: "ok" }, `${path} body`);
  }
});
