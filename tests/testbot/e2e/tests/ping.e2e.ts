// Contract tests for GET /api/ping, an unauthenticated liveness probe, and the health routes beside it.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { send, header, signIn, credentials } from "../support/app-api";

const expectedPingGetResponseBody = `{
    "pong": true
}`;

test("GET /api/ping answers 200 with exactly {pong: true}", async () => {
  const client = new SkyrampClient();
  const pingGetResponse: any = await client.sendRequest({ url: process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000", path: "/api/ping", method: "GET" });
  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
  const r = await send(client, { path: "/api/ping", method: "GET" });
  assert.strictEqual(r.status, 200, "status code");
  assert.match(header(r, "content-type"), /^application\/json/, "Content-Type is JSON");
  assert.deepStrictEqual(r.json, { pong: true }, "body is exactly {pong: true}");
  assert.strictEqual(typeof r.json.pong, "boolean", "pong is a boolean");
});

test("GET /api/ping needs no sign-in and ignores the session cookie", async () => {
  const client = new SkyrampClient();
  const { email, password } = credentials();
  const { reply, session } = await signIn(client, email, password);
  assert.strictEqual(reply.status, 303, "sign-in status");
  assert.notStrictEqual(session, "", "sign-in set a session cookie");
  const cases: Array<[string, Record<string, string>]> = [
    ["no cookie", {}],
    ["valid session", { Cookie: `session=${session}` }],
    ["tampered session", { Cookie: "session=s%3Atest%40example.com.forged" }],
  ];
  for (const [label, headers] of cases) {
    const r = await send(client, { path: "/api/ping", method: "GET", headers });
    assert.strictEqual(r.status, 200, `${label}: status`);
    assert.strictEqual(header(r, "location"), "", `${label}: no redirect`);
    assert.deepStrictEqual(r.json, { pong: true }, `${label}: body`);
  }
});

test("GET /health and GET /healthz still answer 200 {status: ok}", async () => {
  const client = new SkyrampClient();
  for (const path of ["/health", "/healthz"]) {
    const r = await send(client, { path, method: "GET" });
    assert.strictEqual(r.status, 200, `${path} status`);
    assert.deepStrictEqual(r.json, { status: "ok" }, `${path} body`);
  }
});
