// Started from a Skyramp contract-test draft (GET /api/ping) and extended to the app's status endpoints.
import { test, expect, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { readFileSync } from "fs";
import path from "path";
import { bodyJson, serviceUrl, signIn } from "../support/app-api";

const URL = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");

function contentType(response: { responseHeaders?: { [name: string]: string } }): string {
  return Object.entries(response.responseHeaders ?? {}).find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
}

test("GET /api/ping answers 200 {pong: true} with and without a session", async () => {
  const client = new SkyrampClient();
  const expectedPingGetResponseBody = `{
        "pong": true
    }`;

  const pingGetResponse = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET", headers: {} });
  assert.strictEqual(pingGetResponse.statusCode, 200, "status code");
  assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
  assert.match(contentType(pingGetResponse), /^application\/json/);
  assert.deepStrictEqual(bodyJson(pingGetResponse), { pong: true });

  const cookie = await signIn(client, URL);
  const signedInResponse = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET", headers: { Cookie: cookie } });
  assert.strictEqual(signedInResponse.statusCode, 200, "status code when signed in");
  assert.match(contentType(signedInResponse), /^application\/json/);
  assert.deepStrictEqual(bodyJson(signedInResponse), { pong: true });
});

test("GET /api/uptime answers a non-negative whole number of seconds", async () => {
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: URL, path: "/api/uptime", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "status code");
  const body = bodyJson(response);
  assert.deepStrictEqual(Object.keys(body), ["seconds"]);
  assert.ok(Number.isInteger(body.seconds), `seconds is an integer: ${body.seconds}`);
  assert.ok(body.seconds >= 0, `seconds is >= 0: ${body.seconds}`);
});

test("GET /api/uptime grows with the process uptime", async () => {
  const client = new SkyrampClient();
  const first = bodyJson(await client.sendRequest({ url: URL, path: "/api/uptime", method: "GET" })).seconds;
  assert.ok(first >= 1, `an app that has been up a while reports >= 1 s: ${first}`);
  // Poll until the reported uptime has moved on by about 2.2 s, then check it moved by 1-5 s.
  let second = first;
  await expect
    .poll(async () => {
      second = bodyJson(await client.sendRequest({ url: URL, path: "/api/uptime", method: "GET" })).seconds;
      return second;
    }, { timeout: 10000 })
    .toBeGreaterThanOrEqual(first + 2);
  assert.ok(second >= first + 1 && second <= first + 5, `after 2.2 s uptime went from ${first} to ${second}`);
});

test("GET /api/health/version answers the version in package.json", async () => {
  const { version } = JSON.parse(readFileSync(path.resolve(__dirname, "../../../../package.json"), "utf8"));
  assert.strictEqual(version, "1.0.0");
  const client = new SkyrampClient();
  const response = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "status code");
  assert.deepStrictEqual(bodyJson(response), { version });
});

test("GET /api/time answers the current time as an ISO 8601 UTC string", async () => {
  const client = new SkyrampClient();
  const before = Date.now();
  const response = await client.sendRequest({ url: URL, path: "/api/time", method: "GET" });
  const after = Date.now();
  assert.strictEqual(response.statusCode, 200, "status code");
  const body = bodyJson(response);
  assert.deepStrictEqual(Object.keys(body), ["now"]);
  assert.match(body.now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const now = Date.parse(body.now);
  assert.ok(now >= before - 5000 && now <= after + 5000, `now ${body.now} is within 5 s of the test's clock`);
});

test("GET /api/time reads the clock on each request", async () => {
  const client = new SkyrampClient();
  const first = Date.parse(bodyJson(await client.sendRequest({ url: URL, path: "/api/time", method: "GET" })).now);
  // Poll until the server clock reads at least 1.1 s later, then check the gap.
  let second = first;
  await expect
    .poll(async () => {
      second = Date.parse(bodyJson(await client.sendRequest({ url: URL, path: "/api/time", method: "GET" })).now);
      return second - first;
    }, { timeout: 10000 })
    .toBeGreaterThanOrEqual(1100);
  const gap = second - first;
  assert.ok(gap >= 1000 && gap <= 3000, `second call is later by 1000-3000 ms: ${gap}`);
});

test("the app started from its image serves /health and /api/items", async () => {
  const client = new SkyrampClient();
  const health = await client.sendRequest({ url: URL, path: "/health", method: "GET" });
  assert.strictEqual(health.statusCode, 200, "health status");
  assert.deepStrictEqual(bodyJson(health), { status: "ok" });
  const items = await client.sendRequest({ url: URL, path: "/api/items", method: "GET" });
  assert.strictEqual(items.statusCode, 200, "items status");
  assert.ok(Array.isArray(bodyJson(items)), "items is a JSON array");
});

test("GET /health and GET /healthz both answer 200 {status: ok}", async () => {
  const client = new SkyrampClient();
  for (const p of ["/health", "/healthz"]) {
    const response = await client.sendRequest({ url: URL, path: p, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${p} status`);
    assert.deepStrictEqual(bodyJson(response), { status: "ok" }, `${p} body`);
  }
});

test("unknown /api paths next to the new routes answer 404 Not found", async () => {
  const client = new SkyrampClient();
  for (const p of ["/api/health", "/api/ping/extra", "/api/health/version/x", "/api/nope"]) {
    const response = await client.sendRequest({ url: URL, path: p, method: "GET" });
    assert.strictEqual(response.statusCode, 404, `${p} status`);
    assert.deepStrictEqual(bodyJson(response), { error: "Not found" }, `${p} body`);
  }
});

test("the home, login and items pages and the stylesheet are served", async () => {
  const client = new SkyrampClient();
  const pages: [string, string][] = [
    ["/", 'data-testid="home-heading"'],
    ["/login", 'data-testid="login-form"'],
    ["/items", 'data-testid="items-list"'],
  ];
  for (const [p, marker] of pages) {
    const response = await client.sendRequest({ url: URL, path: p, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${p} status`);
    assert.match(contentType(response), /^text\/html/, `${p} content type`);
    assert.ok((response.responseBody ?? "").includes(marker), `${p} contains ${marker}`);
  }
  const css = await client.sendRequest({ url: URL, path: "/static/styles.css", method: "GET" });
  assert.strictEqual(css.statusCode, 200, "stylesheet status");
});
