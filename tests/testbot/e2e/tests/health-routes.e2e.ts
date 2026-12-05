// Started from a Skyramp contract draft for GET /api/ping, extended to the other read-only routes.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
const APP_PACKAGE_JSON = path.join(__dirname, "..", "..", "..", "..", "package.json");

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
    headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function get(client: SkyrampClient, p: string, method = "GET") {
  return client.sendRequest({ url: URL, path: p, method, headers: authHeaders() });
}

function json(response: { responseBody: string }) {
  return JSON.parse(response.responseBody);
}

function contentType(response: { responseHeaders: Record<string, string> }): string {
  const entry = Object.entries(response.responseHeaders).find(([k]) => k.toLowerCase() === "content-type");
  return entry ? String(entry[1]) : "";
}

test("ping answers 200 with pong true", async () => {
  const client = new SkyrampClient();
  const pingResponse = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET", headers: {} });
  assert.strictEqual(pingResponse.statusCode, 200, "status code");
  assert.match(contentType(pingResponse), /^application\/json/);
  assert.deepStrictEqual(json(pingResponse), { pong: true });
});

test("version route reports the version from package.json", async () => {
  const { version } = JSON.parse(fs.readFileSync(APP_PACKAGE_JSON, "utf8"));
  assert.strictEqual(typeof version, "string");
  assert.ok(version.length > 0);
  const client = new SkyrampClient();
  const response = await get(client, "/api/health/version");
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.deepStrictEqual(json(response), { version });
});

test("version route does not change GET /health", async () => {
  const client = new SkyrampClient();
  const health = await get(client, "/health");
  const version = await get(client, "/api/health/version");
  assert.strictEqual(health.statusCode, 200);
  assert.deepStrictEqual(json(health), { status: "ok" });
  assert.strictEqual(version.statusCode, 200);
  assert.deepStrictEqual(Object.keys(json(version)), ["version"]);
});

test("uptime is a non-negative whole number of seconds", async () => {
  const client = new SkyrampClient();
  const response = await get(client, "/api/uptime");
  assert.strictEqual(response.statusCode, 200, "status code");
  const body = json(response);
  assert.deepStrictEqual(Object.keys(body), ["seconds"]);
  assert.strictEqual(typeof body.seconds, "number");
  assert.ok(Number.isInteger(body.seconds), `seconds ${body.seconds} is not an integer`);
  assert.ok(body.seconds >= 0);
});

test("uptime keeps counting between requests", async () => {
  const client = new SkyrampClient();
  const started = Date.now();
  const s1 = json(await get(client, "/api/uptime")).seconds;
  let s2 = s1;
  // Poll until at least 2.5 s have passed and the counter has moved on by 2.
  await expect
    .poll(
      async () => {
        s2 = json(await get(client, "/api/uptime")).seconds;
        return Date.now() - started >= 2500 && s2 >= s1 + 2;
      },
      { timeout: 8000, intervals: [250] },
    )
    .toBe(true);
  const elapsedSeconds = (Date.now() - started) / 1000;
  assert.ok(s2 - s1 >= 2, `uptime went from ${s1} to ${s2}`);
  assert.ok(s2 - s1 <= elapsedSeconds + 2, `uptime went from ${s1} to ${s2} in ${elapsedSeconds}s`);
});

test("time is the current ISO-8601 UTC time", async () => {
  const client = new SkyrampClient();
  const response = await get(client, "/api/time");
  assert.strictEqual(response.statusCode, 200, "status code");
  const body = json(response);
  assert.deepStrictEqual(Object.keys(body), ["now"]);
  assert.match(body.now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Math.abs(Date.parse(body.now) - Date.now()) < 60000, `now ${body.now} is far from the test clock`);
});

test("time is read on each request", async () => {
  const client = new SkyrampClient();
  const t1 = Date.parse(json(await get(client, "/api/time")).now);
  // Poll for at least 1.1 s; the server's clock must have moved on by 1 s.
  const started = Date.now();
  let t2 = t1;
  await expect
    .poll(
      async () => {
        t2 = Date.parse(json(await get(client, "/api/time")).now);
        return Date.now() - started >= 1100;
      },
      { timeout: 5000, intervals: [200] },
    )
    .toBe(true);
  assert.ok(t2 - t1 >= 1000, `second time ${t2} is not 1000 ms after ${t1}`);
});

test("time route is not swallowed by the 404 fallback", async () => {
  const client = new SkyrampClient();
  const time = await get(client, "/api/time");
  assert.strictEqual(time.statusCode, 200);
  assert.ok("now" in json(time));
  const extra = await get(client, "/api/time/extra");
  assert.strictEqual(extra.statusCode, 404);
  assert.deepStrictEqual(json(extra), { error: "Not found" });
});

test("health and healthz answer 200 ok", async () => {
  const client = new SkyrampClient();
  for (const p of ["/health", "/healthz"]) {
    const response = await client.sendRequest({ url: URL, path: p, method: "GET", headers: {} });
    assert.strictEqual(response.statusCode, 200, `${p} status code`);
    assert.deepStrictEqual(json(response), { status: "ok" }, `${p} body`);
  }
});

test("unknown path and POST to a GET-only route answer the JSON 404", async () => {
  const client = new SkyrampClient();
  const unknown = await get(client, "/api/nope");
  assert.strictEqual(unknown.statusCode, 404);
  assert.deepStrictEqual(json(unknown), { error: "Not found" });
  const postPing = await client.sendRequest({ url: URL, path: "/api/ping", method: "POST", body: "{}", headers: { ...authHeaders(), "Content-Type": "application/json" } });
  assert.strictEqual(postPing.statusCode, 404);
  assert.deepStrictEqual(json(postPing), { error: "Not found" });
});
