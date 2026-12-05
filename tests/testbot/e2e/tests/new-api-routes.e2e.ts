// Contract tests for the routes this change adds: GET /api/ping, GET /api/health/version, GET /api/time,
// and the JSON 404 that near-misses of them must still get.
// Started from a Skyramp contract draft (GET /api/ping) and extended to each route's stated outcome.
import { readFileSync } from "fs";
import * as path from "path";
import { expect } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
const PACKAGE_JSON = path.join(__dirname, "..", "..", "..", "..", "package.json");

async function get(client: SkyrampClient, route: string) {
  const response = await client.sendRequest({ url: URL, path: route, method: "GET", headers: {} });
  return {
    status: response.statusCode,
    contentType: String(headerValue(response.responseHeaders, "content-type")),
    body: JSON.parse(response.responseBody ?? "null"),
  };
}

function headerValue(headers: Record<string, string | string[]> | undefined, name: string) {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name);
  return key ? headers![key] : undefined;
}

test("ping answers 200 with pong true and no session", async () => {
  const client = new SkyrampClient();
  const ping = await get(client, "/api/ping");
  expect(ping.status).toBe(200);
  expect(ping.contentType).toContain("application/json");
  expect(ping.body).toStrictEqual({ pong: true });
  expect(typeof ping.body.pong).toBe("boolean");
});

test("health version reports the version in package.json", async () => {
  const pkgVersion = JSON.parse(readFileSync(PACKAGE_JSON, "utf8")).version;
  expect(pkgVersion).toBe("1.0.0");
  const client = new SkyrampClient();
  const version = await get(client, "/api/health/version");
  expect(version.status).toBe(200);
  expect(version.contentType).toContain("application/json");
  expect(version.body).toStrictEqual({ version: pkgVersion });
  expect(typeof version.body.version).toBe("string");
});

test("time answers 200 with now as an ISO-8601 UTC timestamp", async () => {
  const client = new SkyrampClient();
  const time = await get(client, "/api/time");
  expect(time.status).toBe(200);
  expect(time.contentType).toContain("application/json");
  expect(Object.keys(time.body)).toStrictEqual(["now"]);
  expect(time.body.now).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(new Date(time.body.now).toISOString()).toBe(time.body.now);
});

test("time reports the current time at each request", async () => {
  const client = new SkyrampClient();
  const before = Date.now();
  const first = await get(client, "/api/time");
  const after = Date.now();
  expect(first.status).toBe(200);
  const firstNow = Date.parse(first.body.now);
  expect(firstNow).toBeGreaterThanOrEqual(before - 5000);
  expect(firstNow).toBeLessThanOrEqual(after + 5000);

  // The second reading has to come at least 1.1 s later on the client's clock for "strictly later" to mean something.
  await expect.poll(() => Date.now() - after, { intervals: [100] }).toBeGreaterThanOrEqual(1100);
  const second = await get(client, "/api/time");
  expect(second.status).toBe(200);
  expect(Date.parse(second.body.now)).toBeGreaterThan(firstNow);
});

for (const route of ["/api/pings", "/api/health", "/api/health/version/x", "/api/times"]) {
  test(`near-miss ${route} still answers the JSON 404`, async () => {
    const client = new SkyrampClient();
    const miss = await get(client, route);
    expect(miss.status).toBe(404);
    expect(miss.body).toStrictEqual({ error: "Not found" });
  });
}
