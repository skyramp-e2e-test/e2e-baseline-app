// Started from a Skyramp contract draft for GET /api/ping (Skyramp v1.3.52), then strengthened.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, body, signIn } from "../support/app-api";

const expectedPingGetResponseBody = `{
    "pong": true
}`;

test.describe("GET /api/ping", () => {
  test("answers 200 with JSON {pong: true} without a session", async () => {
    const client = new SkyrampClient();
    const pingGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/ping",
      method: "GET",
      headers: {},
    });
    assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
    assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
    assert.match(pingGetResponse.responseHeaders?.["Content-Type"] || "", /application\/json/);
    assert.deepStrictEqual(body(pingGetResponse), { pong: true });
  });

  test("gives the same answer to a signed-in user", async () => {
    const client = new SkyrampClient();
    const session = await signIn(client);
    const pingGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/ping",
      method: "GET",
      cookies: { session },
    });
    assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
    assert.deepStrictEqual(body(pingGetResponse), { pong: true });
  });
});
