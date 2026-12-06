// GET /health and GET /healthz. Started from a Skyramp contract draft.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, authHeaders, json } from "../support/services";

test("GET /health and GET /healthz answer 200 with {status: ok}", async () => {
  const client = new SkyrampClient();
  for (const path of ["/health", "/healthz"]) {
    const healthGetResponse = await client.sendRequest({ url: APP_URL, path, method: "GET", headers: authHeaders() });
    assert.strictEqual(healthGetResponse.statusCode, 200, `${path} status code`);
    assert.deepStrictEqual(json(healthGetResponse), { status: "ok" }, `${path} body`);
  }
});
