// GET /health and GET /healthz: both still answer {status: "ok"} beside the new /api/ping route.
// Started from Skyramp draft health.spec.js.
import { test } from "@playwright/test";
import assert from "assert";
import { json, send } from "../support/app-api";

test.describe("health checks", () => {
  test("GET /health answers 200 {status: ok}", async () => {
    const res = await send("GET", "/health");
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.deepStrictEqual(json(res), { status: "ok" });
  });

  test("GET /healthz answers 200 {status: ok}", async () => {
    const res = await send("GET", "/healthz");
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.deepStrictEqual(json(res), { status: "ok" });
  });
});
