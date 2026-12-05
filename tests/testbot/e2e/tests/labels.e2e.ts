// Started from a Skyramp contract draft for POST /api/labels on the e2e-repo-3 label service.
import { test } from "@skyramp/skyramp";
import assert from "assert";
import { LABELS_URL, bodyOf, send } from "../support/app-client";

test.describe("label service", () => {
  test("GET /health answers ok", async () => {
    const response = await send("GET", "/health", { url: LABELS_URL });
    assert.strictEqual(response.statusCode, 200);
    assert.deepStrictEqual(bodyOf(response), { status: "ok" });
  });
});
