// The liveness, version and time routes, and the routes and 404 fallback beside them.
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import { readFileSync } from "fs";
import * as path from "path";
import { APP_URL, authHeaders, json, signIn } from "./api-client";

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test.describe("GET /api/ping", () => {
  test("answers an anonymous ping with {pong: true}", async () => {
    const client = new SkyrampClient();
    const pingGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/ping",
      method: "GET",
      headers: authHeaders(),
    });
    expect(pingGetResponse.statusCode).toBe(200);
    expect(pingGetResponse.responseHeaders?.["Content-Type"]).toContain("application/json");
    const body = json(pingGetResponse);
    expect(body).toStrictEqual({ pong: true });
    expect(typeof body.pong).toBe("boolean");
  });

  test("answers a signed-in caller the same way", async () => {
    const client = new SkyrampClient();
    const session = await signIn(client);
    const pingGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/ping",
      method: "GET",
      headers: authHeaders(),
      cookies: { session },
    });
    expect(pingGetResponse.statusCode).toBe(200);
    expect(json(pingGetResponse)).toStrictEqual({ pong: true });
  });

  // The Skyramp client refuses to send a malformed JSON body, so these use Playwright's request context.
  test("ignores a malformed JSON body instead of failing with a server error", async ({ request }) => {
    for (const [route, expected] of [
      ["/api/ping", { pong: true }],
      ["/api/health/version", { version: "1.0.0" }],
    ] as const) {
      const response = await request.get(`${APP_URL}${route}`, {
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        data: "{bad",
      });
      const status = response.status();
      expect(status, `${route} status`).toBeLessThan(500);
      if (status === 200) {
        expect(await response.json(), `${route} body`).toStrictEqual(expected);
      } else {
        expect(status, `${route} status`).toBe(400);
      }
    }
  });
});

test.describe("GET /api/health/version", () => {
  test("reports the version from package.json", async () => {
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, "../../../../package.json"), "utf8"));
    expect(typeof pkg.version).toBe("string");
    expect(pkg.version).toBe("1.0.0");
    const client = new SkyrampClient();
    const versionGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/health/version",
      method: "GET",
      headers: authHeaders(),
    });
    expect(versionGetResponse.statusCode).toBe(200);
    expect(versionGetResponse.responseHeaders?.["Content-Type"]).toContain("application/json");
    expect(json(versionGetResponse)).toStrictEqual({ version: pkg.version });
  });
});

test.describe("GET /api/time", () => {
  test("returns the current server time as an ISO-8601 UTC timestamp", async () => {
    const client = new SkyrampClient();
    const t0 = Date.now();
    const timeGetResponse = await client.sendRequest({
      url: APP_URL,
      path: "/api/time",
      method: "GET",
      headers: authHeaders(),
    });
    const t1 = Date.now();
    expect(timeGetResponse.statusCode).toBe(200);
    expect(timeGetResponse.responseHeaders?.["Content-Type"]).toContain("application/json");
    const body = json(timeGetResponse);
    expect(Object.keys(body)).toEqual(["now"]);
    expect(body.now).toMatch(ISO_UTC);
    const serverTime = Date.parse(body.now);
    expect(Number.isNaN(serverTime)).toBe(false);
    expect(Math.abs(serverTime - (t0 + t1) / 2)).toBeLessThan(60000);
  });

  test("computes the time afresh on each call", async () => {
    const client = new SkyrampClient();
    const first = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "GET", headers: authHeaders() });
    expect(first.statusCode).toBe(200);
    const firstNow = Date.parse(json(first).now);
    // Wait until the runner's clock has moved 1.1 s on; the check below is on the server's answer.
    const until = Date.now() + 1100;
    await expect.poll(() => Date.now() >= until, { intervals: [100] }).toBe(true);
    const second = await client.sendRequest({ url: APP_URL, path: "/api/time", method: "GET", headers: authHeaders() });
    expect(second.statusCode).toBe(200);
    expect(Date.parse(json(second).now) - firstNow).toBeGreaterThanOrEqual(1000);
  });
});

test.describe("existing routes beside the new ones", () => {
  test("GET /health and GET /healthz still return {status: ok}", async () => {
    const client = new SkyrampClient();
    for (const route of ["/health", "/healthz"]) {
      const healthGetResponse = await client.sendRequest({ url: APP_URL, path: route, method: "GET", headers: authHeaders() });
      expect(healthGetResponse.statusCode, route).toBe(200);
      expect(json(healthGetResponse), route).toStrictEqual({ status: "ok" });
    }
  });

});
