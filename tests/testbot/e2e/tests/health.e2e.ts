// Started from a Skyramp contract draft for GET /healthz (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body } from "../support/app-api";

const expectedHealthResponseBody = `{
    "status": "ok"
}`;

async function expectHealthy(path: string) {
  const client = new SkyrampClient();
  const healthResponse = await client.sendRequest({ url: APP_URL, path, method: "GET", headers: {} });
  assert.strictEqual(healthResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(healthResponse, expectedHealthResponseBody), "schema should match");
  assert.deepStrictEqual(body(healthResponse), { status: "ok" });
}

test("GET /health returns 200 {status: ok}", async () => {
  await expectHealthy("/health");
});

test("GET /healthz returns 200 {status: ok}", async () => {
  await expectHealthy("/healthz");
});
