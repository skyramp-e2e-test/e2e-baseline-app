// Started from a Skyramp integration draft (health-and-ping.spec.js) and fitted to the new health and ping routes.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { readFileSync } from "fs";
import path from "path";
import { APP_URL } from "../support/app-api";

const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

test.describe("health, version and ping endpoints", () => {
  test("GET /api/health/version answers with the package.json version, unauthenticated", async () => {
    const client = new SkyrampClient();
    for (const queryParams of [undefined, { x: "1" }]) {
      const res = await client.sendRequest({ url: APP_URL, path: "/api/health/version", method: "GET", queryParams });
      assert.strictEqual(res.statusCode, 200, "status code");
      assert.match(res.responseHeaders["Content-Type"] || "", /^application\/json/);
      assert.deepStrictEqual(JSON.parse(res.responseBody), { version: PACKAGE_VERSION });
    }
  });

  test("GET /api/ping answers pong true, unauthenticated", async () => {
    const client = new SkyrampClient();
    const res = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET" });
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.deepStrictEqual(JSON.parse(res.responseBody), { pong: true });
  });

  test("GET /health still answers ok", async () => {
    const client = new SkyrampClient();
    const res = await client.sendRequest({ url: APP_URL, path: "/health", method: "GET" });
    assert.strictEqual(res.statusCode, 200, "status code");
    assert.deepStrictEqual(JSON.parse(res.responseBody), { status: "ok" });
  });

  test("near-miss paths under /api answer 404 Not found", async () => {
    const client = new SkyrampClient();
    for (const p of ["/api/pings", "/api/health/versions"]) {
      const res = await client.sendRequest({ url: APP_URL, path: p, method: "GET" });
      assert.strictEqual(res.statusCode, 404, `${p} status code`);
      assert.deepStrictEqual(JSON.parse(res.responseBody), { error: "Not found" }, `${p} body`);
    }
  });
});
