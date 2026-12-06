// GET /api/ping, added by this change. Started from a Skyramp contract draft.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, authHeaders, header, json, signIn } from "../support/services";

test("GET /api/ping answers 200 with {pong: true} for an anonymous caller", async () => {
  const client = new SkyrampClient();
  const pingGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET", headers: authHeaders() });

  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.ok((header(pingGetResponse, "content-type") || "").includes("application/json"), "content-type is JSON");
  const body = json(pingGetResponse);
  assert.deepStrictEqual(body, { pong: true });
  assert.strictEqual(typeof body.pong, "boolean", "pong is a boolean, not a string");
});

test("GET /api/ping answers the same for a signed-in caller and with a query string", async () => {
  const { response: login, session } = await signIn();
  assert.strictEqual(login.statusCode, 303, "sign-in status code");
  assert.ok(session, "sign-in sets the session cookie");

  const signedIn = await new SkyrampClient().sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
    headers: authHeaders({ Cookie: `session=${session}` }),
  });
  assert.strictEqual(signedIn.statusCode, 200, "status code with session");
  assert.deepStrictEqual(json(signedIn), { pong: true });

  const withQuery = await new SkyrampClient().sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
    queryParams: { x: "1" },
    headers: authHeaders(),
  });
  assert.strictEqual(withQuery.statusCode, 200, "status code with ?x=1");
  assert.deepStrictEqual(json(withQuery), { pong: true });
});
