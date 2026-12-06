// GET /api/ping, the liveness endpoint.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, header, json, signIn } from "../support/app-api";

test("ping answers pong without a session", async () => {
  const client = new SkyrampClient();

  const expectedPingGetResponseBody = `{
        "pong": true
    }`;

  const pingGetResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
  });

  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.match(header(pingGetResponse, "content-type") || "", /^application\/json/, "content type");
  assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
  assert.deepStrictEqual(json(pingGetResponse), { pong: true }, "body is exactly {pong: true}");
});

test("ping answers pong for a signed-in user", async () => {
  const client = new SkyrampClient();
  const session = await signIn(client);

  const pingGetResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
    cookies: { session },
  });

  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(json(pingGetResponse), { pong: true }, "body is exactly {pong: true}");
});
