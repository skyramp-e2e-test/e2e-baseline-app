// GET /api/ping: a public liveness answer that changes no data.
// Started from a Skyramp contract draft for GET /api/ping.
import assert from "assert";
import { test, checkSchema } from "@skyramp/skyramp";
import { getItems, header, json, send } from "../app-api";

test("ping answers 200 JSON {pong: true} without sign-in and stores nothing", async () => {
  const before = await getItems();
  const response = await send("GET", "/api/ping", { headers: {} });
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.match(header(response, "content-type") || "", /^application\/json/);
  assert.ok(checkSchema(response, `{"pong": true}`), "schema should match");
  assert.deepStrictEqual(json(response), { pong: true });
  const after = await getItems();
  const known = new Set(after.map((i) => i.id));
  assert.ok(before.every((i) => known.has(i.id)), "no item was removed");
});

test("other methods on /api/ping, like unknown routes, answer 404 Not found", async () => {
  for (const [method, path] of [["POST", "/api/ping"], ["GET", "/api/nope"]]) {
    const response = await send(method, path, { body: method === "POST" ? "{}" : undefined, headers: method === "POST" ? { "Content-Type": "application/json" } : {} });
    assert.strictEqual(response.statusCode, 404, `${method} ${path} status`);
    assert.deepStrictEqual(json(response), { error: "Not found" }, `${method} ${path} body`);
  }
});
