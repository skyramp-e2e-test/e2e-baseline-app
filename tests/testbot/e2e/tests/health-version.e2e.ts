import { readFileSync } from "fs";
import * as path from "path";
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";

const URL_base = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The version the endpoint must report: the "version" field of the app's package.json at the revision under test.
const APP_VERSION: string = JSON.parse(
  readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf-8"),
).version;

function header(headers: { [name: string]: string } | undefined, name: string): string | undefined {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers![key];
}

test.describe("GET /api/health/version", () => {
  test("anonymous request answers 200 with the package.json version as JSON", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({
      url: URL_base,
      path: "/api/health/version",
      method: "GET",
      headers: {},
    });

    expect(response.statusCode).toBe(200);
    expect(header(response.responseHeaders, "Content-Type")).toContain("application/json");
    expect(APP_VERSION).toBe("1.0.0");
    const body = JSON.parse(response.responseBody as string);
    expect(typeof body.version).toBe("string");
    expect(body).toStrictEqual({ version: APP_VERSION });
  });

  test("answers the same with a signed-in session and with a tampered session cookie", async () => {
    const client = new SkyrampClient();
    const login = await client.sendRequest({
      url: URL_base,
      path: "/login",
      method: "POST",
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    expect(login.statusCode).toBe(303);
    const session = (login.cookies || {})["session"];
    expect(session).toBeTruthy();

    // The cookie really is a signed-in session.
    const me = await client.sendRequest({
      url: URL_base,
      path: "/api/me",
      method: "GET",
      cookies: { session },
    });
    expect(me.statusCode).toBe(200);

    const signedIn = await client.sendRequest({
      url: URL_base,
      path: "/api/health/version",
      method: "GET",
      cookies: { session },
    });
    expect(signedIn.statusCode).toBe(200);
    expect(header(signedIn.responseHeaders, "Content-Type")).toContain("application/json");
    expect(JSON.parse(signedIn.responseBody as string)).toStrictEqual({ version: "1.0.0" });

    const tampered = await client.sendRequest({
      url: URL_base,
      path: "/api/health/version",
      method: "GET",
      headers: { Cookie: "session=tampered" },
    });
    expect(tampered.statusCode).toBe(200);
    expect(JSON.parse(tampered.responseBody as string)).toStrictEqual({ version: "1.0.0" });
  });

  test("repeated reads return the same version", async () => {
    const client = new SkyrampClient();
    const first = await client.sendRequest({ url: URL_base, path: "/api/health/version", method: "GET" });
    const second = await client.sendRequest({ url: URL_base, path: "/api/health/version", method: "GET" });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    const firstBody = JSON.parse(first.responseBody as string);
    const secondBody = JSON.parse(second.responseBody as string);
    expect(secondBody).toStrictEqual(firstBody);
    expect(firstBody).toStrictEqual({ version: "1.0.0" });
  });
});

test.describe("existing health checks", () => {
  test("GET /health and GET /healthz still answer 200 with status ok", async () => {
    const client = new SkyrampClient();
    for (const healthPath of ["/health", "/healthz"]) {
      const response = await client.sendRequest({ url: URL_base, path: healthPath, method: "GET" });
      expect(response.statusCode, healthPath).toBe(200);
      expect(JSON.parse(response.responseBody as string), healthPath).toStrictEqual({ status: "ok" });
    }
  });
});
