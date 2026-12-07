// Started from a Skyramp v1.3.56 contract test draft (GET /api/health/version), then fixed and strengthened.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The app's package.json, at the root of this checkout.
const PACKAGE_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

const TAMPERED_COOKIE = "session=s%3Abogus.invalid";

async function getVersion(client: SkyrampClient, headers: { [name: string]: string } = {}) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers,
  });
}

test.describe("GET /api/health/version", () => {
  test("anonymous request returns the package.json version", async () => {
    const client = new SkyrampClient();
    const response = await getVersion(client);

    assert.strictEqual(response.statusCode, 200, "status code");
    const contentType = Object.entries(response.responseHeaders || {}).find(
      ([name]) => name.toLowerCase() === "content-type",
    )?.[1];
    expect(String(contentType)).toContain("application/json");
    expect(PACKAGE_VERSION).toBe("1.0.0");
    expect(JSON.parse(response.responseBody as string)).toEqual({ version: PACKAGE_VERSION });
  });

  test("needs no sign-in: tampered and valid session cookies get the same version", async ({ request }) => {
    const client = new SkyrampClient();

    const anonymous = await getVersion(client);
    expect(anonymous.statusCode).toBe(200);

    // A tampered cookie is treated as not signed in ...
    const me = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: { Cookie: TAMPERED_COOKIE } });
    expect(me.statusCode).toBe(401);
    // ... yet the version endpoint still answers.
    const tampered = await getVersion(client, { Cookie: TAMPERED_COOKIE });
    expect(tampered.statusCode).toBe(200);
    expect(JSON.parse(tampered.responseBody as string)).toEqual({ version: "1.0.0" });
    expect(JSON.parse(tampered.responseBody as string)).toEqual(JSON.parse(anonymous.responseBody as string));

    // A real session gets the same answer.
    const login = await request.post(`${URL}/login`, {
      form: { email: process.env.SKYRAMP_UI_USERNAME as string, password: process.env.SKYRAMP_UI_PASSWORD as string },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    const session = login
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value.split(";")[0])
      .find((c) => c.startsWith("session="));
    expect(session).toBeTruthy();
    const signedIn = await getVersion(client, { Cookie: session as string });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody as string)).toEqual({ version: "1.0.0" });
  });

  test("repeated requests return the same version", async () => {
    const client = new SkyrampClient();
    const first = await getVersion(client);
    const second = await getVersion(client);
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(JSON.parse(first.responseBody as string)).toEqual({ version: "1.0.0" });
    expect(JSON.parse(second.responseBody as string)).toEqual(JSON.parse(first.responseBody as string));
  });
});

test.describe("routes beside /api/health/version", () => {
  for (const route of ["/health", "/healthz"]) {
    test(`${route} still answers ok`, async () => {
      const client = new SkyrampClient();
      const response = await client.sendRequest({ url: URL, path: route, method: "GET" });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.responseBody as string)).toEqual({ status: "ok" });
    });
  }
});
