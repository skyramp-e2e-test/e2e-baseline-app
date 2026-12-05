// Contract tests for the health routes, the JSON 404 and the served pages. Started from a Skyramp contract draft.
import assert from "assert";
import { send } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

test("GET /health and GET /healthz answer 200 {status: ok}", async () => {
  for (const path of ["/health", "/healthz"]) {
    const res = await send({ path, method: "GET" });
    assert.strictEqual(res.status, 200, `${path} status`);
    assert.deepStrictEqual(res.json, { status: "ok" });
  }
});
