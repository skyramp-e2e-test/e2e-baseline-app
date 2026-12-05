// Started from a Skyramp integration draft (labels-service.spec.js): the labels service (e2e-repo-3).
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL } from "../support/app-api";

test.describe("labels service", () => {
  test("GET /health on the labels service answers ok", async () => {
    const client = new SkyrampClient();
    const res = await client.sendRequest({ url: LABELS_URL, path: "/health", method: "GET" });
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.deepStrictEqual(JSON.parse(res.responseBody), { status: "ok" });
  });
});
