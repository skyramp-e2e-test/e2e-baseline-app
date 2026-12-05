// Contract tests for GET /api/ping and GET /api/health/version.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/ping --method GET).
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { APP_URL, authHeaders, signIn } from "../support/app-client";

const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

async function get(client: SkyrampClient, p: string, cookies?: Record<string, string>) {
  return client.sendRequest({ url: APP_URL, path: p, method: "GET", headers: authHeaders(), cookies });
}

test("ping answers pong true without a session", async () => {
  const client = new SkyrampClient();
  const expectedPingGetResponseBody = `{
        "pong": true
    }`;
  const pingGetResponse = await get(client, "/api/ping");
  expect(pingGetResponse.statusCode).toBe(200);
  expect(checkSchema(pingGetResponse, expectedPingGetResponseBody)).toBe(true);
  expect(pingGetResponse.responseHeaders["Content-Type"]).toContain("application/json");
  expect(JSON.parse(pingGetResponse.responseBody)).toStrictEqual({ pong: true });
});

test("ping answers the same with a signed-in session", async () => {
  const client = new SkyrampClient();
  const session = await signIn(client);
  const res = await get(client, "/api/ping", { session });
  expect(res.statusCode).toBe(200);
  expect(JSON.parse(res.responseBody)).toStrictEqual({ pong: true });
});

test("health version answers the package.json version without a session", async () => {
  expect(PACKAGE_VERSION).toBe("1.0.0");
  const client = new SkyrampClient();
  const res = await get(client, "/api/health/version");
  expect(res.statusCode).toBe(200);
  expect(res.responseHeaders["Content-Type"]).toContain("application/json");
  const body = JSON.parse(res.responseBody);
  expect(body).toStrictEqual({ version: PACKAGE_VERSION });
  expect(typeof body.version).toBe("string");
});

test("health version answers the same with a signed-in session", async () => {
  const client = new SkyrampClient();
  const session = await signIn(client);
  const res = await get(client, "/api/health/version", { session });
  expect(res.statusCode).toBe(200);
  expect(JSON.parse(res.responseBody)).toStrictEqual({ version: "1.0.0" });
});

test("ping and version answers stay the same across repeated calls and writes", async () => {
  const client = new SkyrampClient();
  for (let i = 0; i < 3; i++) {
    const version = await get(client, "/api/health/version");
    expect(version.statusCode).toBe(200);
    expect(JSON.parse(version.responseBody)).toStrictEqual({ version: "1.0.0" });
    const created = await client.sendRequest({
      url: APP_URL,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify({ name: `stable-probe-${Date.now()}-${i}` }),
      headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    expect(created.statusCode).toBe(201);
    const ping = await get(client, "/api/ping");
    expect(ping.statusCode).toBe(200);
    expect(JSON.parse(ping.responseBody)).toStrictEqual({ pong: true });
  }
});
