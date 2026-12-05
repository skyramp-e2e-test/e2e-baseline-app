// Contract tests for GET /api/ping. Started from a Skyramp contract draft.
import assert from "assert";
import { credentials, send, signIn } from "../support/app-api";
const { test } = require("@skyramp/skyramp");

test("GET /api/ping answers 200 with exactly {pong: true} to an anonymous caller", async () => {
  const res = await send({ path: "/api/ping", method: "GET" });
  assert.strictEqual(res.status, 200, "status code");
  assert.ok((res.headers["content-type"] || "").includes("application/json"), `content-type ${res.headers["content-type"]}`);
  assert.deepStrictEqual(res.json, { pong: true });
});

test("GET /api/ping answers the same to a signed-in caller", async () => {
  const { username, password } = credentials();
  const { res: login, session } = await signIn(username, password);
  assert.strictEqual(login.status, 303, "sign-in status");
  assert.ok(session, "sign-in set a session cookie");
  const res = await send({ path: "/api/ping", method: "GET", headers: { Cookie: `session=${session}` } });
  assert.strictEqual(res.status, 200, "status code");
  assert.deepStrictEqual(res.json, { pong: true });
});

test("POST /api/ping is not routed and answers the app's JSON 404", async () => {
  const post = await send({
    path: "/api/ping",
    method: "POST",
    body: "{}",
    headers: { "Content-Type": "application/json" },
  });
  const unknown = await send({ path: "/api/does-not-exist", method: "GET" });
  assert.strictEqual(post.status, 404, "POST /api/ping status");
  assert.deepStrictEqual(post.json, { error: "Not found" });
  assert.strictEqual(unknown.status, 404, "unknown route status");
  assert.deepStrictEqual(unknown.json, { error: "Not found" });
});
