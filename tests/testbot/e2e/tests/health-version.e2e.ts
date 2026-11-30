import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { SkyrampClient } from "@skyramp/skyramp";

// Health endpoints of the Express app: GET /api/health/version reports the app's
// version from package.json, beside the existing /health and /healthz checks.
const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The version the app should report: the version field of the repository's package.json.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../package.json"), "utf-8"),
).version;

const client = new SkyrampClient();

async function getVersion(cookies?: { [name: string]: string }) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/health/version",
    method: "GET",
    ...(cookies ? { cookies } : {}),
  });
}

test.describe("GET /api/health/version", () => {
  test("returns 200 with only the package.json version, without signing in", async () => {
    expect(PACKAGE_VERSION).toBe("1.0.0");

    const response = await getVersion();

    expect(response.statusCode).toBe(200);
    expect(response.responseHeaders?.["Content-Type"]).toContain("application/json");
    const body = JSON.parse(response.responseBody as string);
    expect(typeof body.version).toBe("string");
    expect(body).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("answers the same with and without a signed-in session", async () => {
    const anonymous = await getVersion();
    expect(anonymous.statusCode).toBe(200);
    const anonymousBody = JSON.parse(anonymous.responseBody as string);
    expect(anonymousBody).toStrictEqual({ version: PACKAGE_VERSION });

    const login = await client.sendRequest({
      url: APP_URL,
      path: "/login",
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    expect(login.statusCode).toBe(303);
    expect(login.responseHeaders?.["Location"]).toBe("/items");
    const session = login.cookies?.["session"];
    expect(session).toBeTruthy();

    const signedIn = await getVersion({ session: session as string });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody as string)).toStrictEqual(anonymousBody);
  });

  test("reports the same version on repeated requests", async () => {
    const bodies: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      const response = await getVersion();
      expect(response.statusCode).toBe(200);
      bodies.push(JSON.parse(response.responseBody as string));
    }
    expect(bodies).toHaveLength(3);
    expect(bodies[0]).toStrictEqual({ version: PACKAGE_VERSION });
    expect(bodies[1]).toStrictEqual(bodies[0]);
    expect(bodies[2]).toStrictEqual(bodies[0]);
  });
});

test.describe("existing health checks", () => {
  for (const healthPath of ["/health", "/healthz"]) {
    test(`GET ${healthPath} still returns 200 with status ok`, async () => {
      const response = await client.sendRequest({ url: APP_URL, path: healthPath, method: "GET" });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.responseBody as string)).toStrictEqual({ status: "ok" });
    });
  }
});
