// Health and version endpoints of e2e-baseline-app: /api/ping, /api/health/version, /health, /healthz.
// Started from a Skyramp contract draft of GET /api/ping.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";
import { header, json, send, signIn, JSON_TYPE } from "../support/app-api";

const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

test.describe("GET /api/ping", () => {
  test("answers 200 with pong true when anonymous", async () => {
    const res = await send("GET", "/api/ping");
    expect(res.statusCode).toBe(200);
    expect(header(res, "content-type")).toContain("application/json");
    expect(json(res)).toStrictEqual({ pong: true });
  });

  test("answers the same with a signed-in session", async () => {
    const cookie = await signIn();
    const res = await send("GET", "/api/ping", { headers: { Cookie: cookie } });
    expect(res.statusCode).toBe(200);
    expect(json(res)).toStrictEqual({ pong: true });
  });

  test("is not a server error when a malformed JSON body is sent", async () => {
    const res = await send("GET", "/api/ping", { body: "{bad", headers: JSON_TYPE });
    expect(res.statusCode, res.responseBody).toBeLessThan(500);
    if (res.statusCode === 200) expect(json(res)).toStrictEqual({ pong: true });
    else expect(res.statusCode).toBe(400);
  });
});

test.describe("GET /api/health/version", () => {
  test("answers 200 with the version in package.json", async () => {
    expect(PACKAGE_VERSION).toBe("1.0.0");
    const res = await send("GET", "/api/health/version");
    expect(res.statusCode).toBe(200);
    expect(header(res, "content-type")).toContain("application/json");
    const body = json(res) as { version: unknown };
    expect(typeof body.version).toBe("string");
    expect(body).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("answers the same without, with, and with a forged session cookie", async () => {
    const cookie = await signIn();
    for (const headers of [{}, { Cookie: cookie }, { Cookie: "session=s%3Aforged.bad" }]) {
      const res = await send("GET", "/api/health/version", { headers });
      expect(res.statusCode, JSON.stringify(headers)).toBe(200);
      expect(json(res), JSON.stringify(headers)).toStrictEqual({ version: PACKAGE_VERSION });
    }
  });
});

test.describe("existing health checks", () => {
  test("GET /health answers 200 status ok", async () => {
    const res = await send("GET", "/health");
    expect(res.statusCode).toBe(200);
    expect(json(res)).toStrictEqual({ status: "ok" });
  });

});

test.describe("unknown routes", () => {
  for (const [method, path] of [
    ["GET", "/api/nope"],
    ["POST", "/api/ping"],
    ["POST", "/api/health/version"],
  ]) {
    test(`${method} ${path} answers 404 Not found`, async () => {
      const res = await send(method, path);
      expect(res.statusCode).toBe(404);
      expect(json(res)).toStrictEqual({ error: "Not found" });
    });
  }
});
