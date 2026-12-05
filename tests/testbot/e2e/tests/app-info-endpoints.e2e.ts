// Started from a Skyramp contract draft for GET /api/ping.
import * as fs from "fs";
import * as path from "path";
import { expect } from "@playwright/test";
import { test, SkyrampClient } from "@skyramp/skyramp";
import { APP_URL, signIn, testUser } from "../support/app-session";

const PACKAGE_JSON = path.join(__dirname, "..", "..", "..", "..", "package.json");
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const bodyOf = (res: any) => JSON.parse(res.responseBody);

test("GET /api/ping answers 200 with exactly {pong: true}", async () => {
  const client = new SkyrampClient();
  const pingGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET" });

  expect(pingGetResponse.statusCode).toBe(200);
  expect(pingGetResponse.responseHeaders["Content-Type"]).toContain("application/json");
  expect(bodyOf(pingGetResponse)).toStrictEqual({ pong: true });
});

test("GET /api/ping answers the same to a signed-in caller with a query string", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  const session = await signIn(client, email, password);

  const pingGetResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
    queryParams: { x: "1" },
    cookies: { session },
  });

  expect(pingGetResponse.statusCode).toBe(200);
  expect(bodyOf(pingGetResponse)).toStrictEqual({ pong: true });
});

test("GET /api/health/version answers the version declared in package.json", async () => {
  const pkgVersion = JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf8")).version;
  const client = new SkyrampClient();
  const versionGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/health/version", method: "GET" });

  expect(versionGetResponse.statusCode).toBe(200);
  expect(versionGetResponse.responseHeaders["Content-Type"]).toContain("application/json");
  const body = bodyOf(versionGetResponse);
  expect(body).toStrictEqual({ version: pkgVersion });
  expect(typeof body.version).toBe("string");
  expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
});

test("GET /api/time answers 200 with exactly one ISO-8601 UTC timestamp", async () => {
  const client = new SkyrampClient();
  const timeGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "GET" });

  expect(timeGetResponse.statusCode).toBe(200);
  expect(timeGetResponse.responseHeaders["Content-Type"]).toContain("application/json");
  const body = bodyOf(timeGetResponse);
  expect(Object.keys(body)).toStrictEqual(["now"]);
  expect(body.now).toMatch(ISO_UTC);
  expect(new Date(body.now).toISOString()).toBe(body.now);
});

test("GET /api/time is the current time and advances between calls", async () => {
  const client = new SkyrampClient();
  const t0 = Date.now();
  const first = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "GET" });
  const t1 = Date.now();
  expect(first.statusCode).toBe(200);
  const now1 = Date.parse(bodyOf(first).now);
  expect(now1).toBeGreaterThanOrEqual(t0 - 5000);
  expect(now1).toBeLessThanOrEqual(t1 + 5000);

  // The second call must come at least 1.1 s after the first: wait on the clock, not a fixed sleep.
  await expect.poll(() => Date.now() - t1, { intervals: [100] }).toBeGreaterThanOrEqual(1100);
  const second = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "GET" });
  expect(second.statusCode).toBe(200);
  expect(Date.parse(bodyOf(second).now)).toBeGreaterThan(now1);
});

test("GET /health still answers 200 {status: ok}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/health", method: "GET" });
  expect(res.statusCode).toBe(200);
  expect(bodyOf(res)).toStrictEqual({ status: "ok" });
});

test("GET /healthz still answers 200 {status: ok}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/healthz", method: "GET" });
  expect(res.statusCode).toBe(200);
  expect(bodyOf(res)).toStrictEqual({ status: "ok" });
});

test("GET /api/unknown answers 404 {error: Not found}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/unknown", method: "GET" });
  expect(res.statusCode).toBe(404);
  expect(bodyOf(res)).toStrictEqual({ error: "Not found" });
});

test("GET /api/pings answers 404 {error: Not found}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/pings", method: "GET" });
  expect(res.statusCode).toBe(404);
  expect(bodyOf(res)).toStrictEqual({ error: "Not found" });
});

test("GET /api/health answers 404 {error: Not found}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/health", method: "GET" });
  expect(res.statusCode).toBe(404);
  expect(bodyOf(res)).toStrictEqual({ error: "Not found" });
});

test("POST /api/ping answers 404 {error: Not found}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "POST" });
  expect(res.statusCode).toBe(404);
  expect(bodyOf(res)).toStrictEqual({ error: "Not found" });
});

test("POST /api/time answers 404 {error: Not found}", async () => {
  const client = new SkyrampClient();
  const res = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "POST" });
  expect(res.statusCode).toBe(404);
  expect(bodyOf(res)).toStrictEqual({ error: "Not found" });
});
