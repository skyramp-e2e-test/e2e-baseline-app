// Liveness, version, page and catch-all routes of the app.
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import * as fs from "fs";
import * as path from "path";
import { APP_URL, signIn } from "../support/app-session";

function packageVersion(): string {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../../package.json"), "utf8")).version;
  } catch {
    return "1.0.0";
  }
}

test("GET /api/ping answers pong without sign-in", async () => {
  const client = new SkyrampClient();
  const pingGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET", headers: {} });
  expect(pingGetResponse.statusCode).toBe(200);
  expect(JSON.parse(pingGetResponse.responseBody)).toEqual({ pong: true });
});

test("GET /api/ping answers JSON with a signed-in session too", async ({ request }) => {
  const anon = await request.get(`${APP_URL}/api/ping`);
  expect(anon.headers()["content-type"]).toContain("application/json");
  await signIn(request);
  const res = await request.get(`${APP_URL}/api/ping`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ pong: true });
});

test("POST /api/ping is not routed and answers like an unknown route", async ({ request }) => {
  const post = await request.post(`${APP_URL}/api/ping`, { data: {} });
  expect(post.status()).toBe(404);
  expect(await post.json()).toEqual({ error: "Not found" });
  const unknown = await request.get(`${APP_URL}/api/does-not-exist`);
  expect(unknown.status()).toBe(404);
  expect(await unknown.json()).toEqual({ error: "Not found" });
});

test("GET /api/health/version answers the package.json version, signed in or not", async ({ request }) => {
  const expected = packageVersion();
  const anon = await request.get(`${APP_URL}/api/health/version`);
  expect(anon.status()).toBe(200);
  expect(anon.headers()["content-type"]).toContain("application/json");
  const body = await anon.json();
  expect(body).toEqual({ version: expected });
  expect(typeof body.version).toBe("string");
  await signIn(request);
  const signedIn = await request.get(`${APP_URL}/api/health/version`);
  expect(signedIn.status()).toBe(200);
  expect(await signedIn.json()).toEqual({ version: expected });
});

for (const route of ["/health", "/healthz"]) {
  test(`GET ${route} answers ok`, async ({ request }) => {
    const res = await request.get(`${APP_URL}${route}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
}

