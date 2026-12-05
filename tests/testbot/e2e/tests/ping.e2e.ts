// Contract test for GET /api/ping, from the Skyramp draft for that request.
import { test, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, client, body } from "../support/app-api";

test("GET /api/ping answers 200 {pong: true} without a session", async () => {
  // No cookies and no auth header: the route needs no sign-in.
  const response = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET" });

  assert.strictEqual(response.statusCode, 200, "status code");
  assert.match(response.responseHeaders?.["Content-Type"] ?? "", /application\/json/);
  assert.ok(checkSchema(response, `{"pong": true}`), "schema should match");
  assert.deepStrictEqual(body(response), { pong: true });
});
