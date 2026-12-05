// Started from a Skyramp contract draft of GET /api/ping.
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, body, header, postLogin, sessionCookie, credentials } from "../support/app-api";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { version: PACKAGE_VERSION } = require("../../../../package.json");

test.describe("ping, version and health routes", () => {
  test("GET /api/ping answers 200 with exactly {pong: true} without a session", async () => {
    const client = new SkyrampClient();
    const pingResponse = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET" });

    expect(pingResponse.statusCode).toBe(200);
    expect(header(pingResponse, "Content-Type")).toMatch(/^application\/json/);
    expect(body(pingResponse)).toStrictEqual({ pong: true });
  });

  test("GET /api/ping answers the same for a signed-in user", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const login = await postLogin(client, email, password);
    const cookie = sessionCookie(login);
    expect(cookie).toBeDefined();

    const pingResponse = await client.sendRequest({
      url: APP_URL, path: "/api/ping", method: "GET", headers: { Cookie: cookie as string },
    });
    expect(pingResponse.statusCode).toBe(200);
    expect(body(pingResponse)).toStrictEqual({ pong: true });
  });

  test("GET /api/health/version answers 200 with the package.json version", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/api/health/version", method: "GET" });

    expect(PACKAGE_VERSION).toBe("1.0.0");
    expect(response.statusCode).toBe(200);
    expect(header(response, "Content-Type")).toMatch(/^application\/json/);
    expect(body(response)).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("GET /api/health/version needs no sign-in, even with a tampered session cookie", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({
      url: APP_URL, path: "/api/health/version", method: "GET", headers: { Cookie: "session=s%3Afoo.bad" },
    });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toStrictEqual({ version: "1.0.0" });
  });

  test("GET /health still answers 200 {status: ok}", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/health", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toStrictEqual({ status: "ok" });
  });

  test("GET /healthz still answers 200 {status: ok}", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/healthz", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(body(response)).toStrictEqual({ status: "ok" });
  });

  test("GET / serves its page", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(header(response, "Content-Type")).toMatch(/^text\/html/);
    expect(response.responseBody).toContain('data-testid="home-heading"');
  });

  test("GET /login serves its page", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/login", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(header(response, "Content-Type")).toMatch(/^text\/html/);
    expect(response.responseBody).toContain('data-testid="login-form"');
  });

  test("GET /items serves its page", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/items", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(header(response, "Content-Type")).toMatch(/^text\/html/);
    expect(response.responseBody).toContain('data-testid="add-item-form"');
  });

  test("GET /static/styles.css serves its page", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: APP_URL, path: "/static/styles.css", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(header(response, "Content-Type")).toMatch(/^text\/css/);
    expect(response.responseBody).toContain("");
  });
});
