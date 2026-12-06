// Started from a Skyramp v1.3.56 contract draft for GET /api/ping.
import { test, SkyrampClient, checkSchema, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// contract test for /api/ping GET
test("GET /api/ping answers 200 with {pong: true} without sign-in", async () => {
  // Invocation of Skyramp Client
  const client = new SkyrampClient();

  // Expected Response Body
  const expectedPingGetResponseBody = `{
    "pong": true
  }`;

  // Execute Request (no session cookie)
  const pingGetResponse = await client.sendRequest({
    url: URL,
    path: "/api/ping",
    method: "GET",
  });

  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
  assert.match(String(pingGetResponse.responseHeaders["Content-Type"]), /^application\/json/);
  assert.deepStrictEqual(JSON.parse(pingGetResponse.responseBody), { pong: true });
});

test("POST /api/ping is not routed", async () => {
  const client = new SkyrampClient();
  const pingPostResponse = await client.sendRequest({
    url: URL,
    path: "/api/ping",
    method: "POST",
  });
  assert.strictEqual(pingPostResponse.statusCode, 404, "status code");
  assert.deepStrictEqual(JSON.parse(pingPostResponse.responseBody), { error: "Not found" });
});

for (const healthPath of ["/health", "/healthz"]) {
  test(`GET ${healthPath} still answers 200 {status: ok}`, async () => {
    const client = new SkyrampClient();
    const healthResponse = await client.sendRequest({
      url: URL,
      path: healthPath,
      method: "GET",
    });
    assert.strictEqual(healthResponse.statusCode, 200, "status code");
    assert.deepStrictEqual(JSON.parse(healthResponse.responseBody), { status: "ok" });
  });
}
