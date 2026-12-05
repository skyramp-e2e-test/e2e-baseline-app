// Started from a Skyramp contract draft for GET /api/ping.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, json, send, signIn } from "../support/app-api";

test.describe("GET /api/ping", () => {
  test("answers 200 with exactly {pong: true} as JSON without a session", async () => {
    const response = await send(APP_URL, "GET", "/api/ping");
    expect(response.statusCode).toBe(200);
    expect(response.responseHeaders["Content-Type"]).toMatch(/application\/json/);
    expect(json(response)).toEqual({ pong: true });
  });

  test("answers the same for a signed-in user", async () => {
    const cookie = await signIn();
    const response = await send(APP_URL, "GET", "/api/ping", { cookie });
    expect(response.statusCode).toBe(200);
    expect(json(response)).toEqual({ pong: true });
  });

  test("POST /api/ping and an unknown path answer 404 Not found", async () => {
    const post = await send(APP_URL, "POST", "/api/ping");
    expect(post.statusCode).toBe(404);
    expect(json(post)).toEqual({ error: "Not found" });
    const unknown = await send(APP_URL, "GET", "/api/does-not-exist");
    expect(unknown.statusCode).toBe(404);
    expect(json(unknown)).toEqual({ error: "Not found" });
  });
});

test.describe("health checks beside /api/ping", () => {
  test("GET /health answers 200 {status: ok}", async () => {
    const response = await send(APP_URL, "GET", "/health");
    expect(response.statusCode).toBe(200);
    expect(json(response)).toEqual({ status: "ok" });
  });
});
