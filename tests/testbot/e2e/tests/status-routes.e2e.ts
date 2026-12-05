// Started from the Skyramp contract draft for GET /api/ping; covers the status routes the change adds
// (/api/ping, /api/uptime, /api/health/version, /api/time) and the routes around them.
import { test, expect } from "@skyramp/skyramp";
import * as fs from "fs";
import * as path from "path";
import { APP_URL, authHeaders, send } from "../support/app-api";

const PACKAGE_JSON = path.resolve(__dirname, "../../../../package.json");
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test.describe("status routes", () => {
  test("GET /api/ping answers pong true without a session", async () => {
    const res = await send("GET", "/api/ping");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.json).toStrictEqual({ pong: true });
    expect(typeof res.json.pong).toBe("boolean");
  });

  test("GET /api/uptime answers whole seconds only", async () => {
    const res = await send("GET", "/api/uptime");
    expect(res.status).toBe(200);
    expect(Object.keys(res.json)).toStrictEqual(["seconds"]);
    expect(Number.isInteger(res.json.seconds)).toBe(true);
    expect(res.json.seconds).toBeGreaterThanOrEqual(0);
  });

  test("GET /api/uptime advances with time", async () => {
    const first = await send("GET", "/api/uptime");
    const started = Date.now();
    // Read again until the reported uptime has moved on by two seconds; a constant or cached value never does.
    let second = first;
    await expect
      .poll(async () => {
        second = await send("GET", "/api/uptime");
        return second.json.seconds - first.json.seconds;
      }, { timeout: 10000, intervals: [250] })
      .toBeGreaterThanOrEqual(2);
    const elapsed = (Date.now() - started) / 1000;
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const diff = second.json.seconds - first.json.seconds;
    expect(diff).toBeGreaterThanOrEqual(2);
    expect(diff).toBeLessThanOrEqual(elapsed + 1);
  });

  test("GET /api/health/version answers the package.json version", async () => {
    const { version } = JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf8"));
    expect(version).toBe("1.0.0");
    const res = await send("GET", "/api/health/version");
    expect(res.status).toBe(200);
    expect(res.json).toStrictEqual({ version });
  });

  test("GET /api/time answers the current time as ISO-8601 UTC", async () => {
    const t0 = Date.now();
    const res = await send("GET", "/api/time");
    const t1 = Date.now();
    expect(res.status).toBe(200);
    expect(Object.keys(res.json)).toStrictEqual(["now"]);
    expect(res.json.now).toMatch(ISO_UTC);
    const now = Date.parse(res.json.now);
    expect(now).toBeGreaterThanOrEqual(t0 - 5000);
    expect(now).toBeLessThanOrEqual(t1 + 5000);
  });

  test("GET /api/time is fresh on every call", async () => {
    const first = await send("GET", "/api/time");
    // Read again until a second has passed on the server's clock; a cached value never moves.
    await expect
      .poll(async () => {
        const second = await send("GET", "/api/time");
        return Date.parse(second.json.now) - Date.parse(first.json.now);
      }, { timeout: 10000, intervals: [250] })
      .toBeGreaterThanOrEqual(1000);
  });

  test("unknown paths under /api answer the catch-all 404", async () => {
    for (const p of ["/api/does-not-exist", "/api/time/extra"]) {
      const res = await send("GET", p);
      expect(res.status, p).toBe(404);
      expect(res.json, p).toStrictEqual({ error: "Not found" });
    }
  });

  test("GET /health and GET /healthz answer ok", async () => {
    for (const p of ["/health", "/healthz"]) {
      const res = await send("GET", p);
      expect(res.status, p).toBe(200);
      expect(res.json, p).toStrictEqual({ status: "ok" });
    }
  });

  test("a malformed JSON body on the new GET routes is not a server error", async ({ request }) => {
    const headers = { ...authHeaders(), "Content-Type": "application/json" };
    const ping = await request.get(`${APP_URL}/api/ping`, { headers, data: "{" });
    expect(ping.status()).toBeLessThan(500);
    if (ping.status() === 200) expect(await ping.json()).toStrictEqual({ pong: true });
    else expect(ping.status()).toBe(400);
    const time = await request.get(`${APP_URL}/api/time`, { headers, data: "{" });
    expect(time.status()).toBeLessThan(500);
    if (time.status() === 200) expect((await time.json()).now).toMatch(ISO_UTC);
    else expect(time.status()).toBe(400);
  });
});
