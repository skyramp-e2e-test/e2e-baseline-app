// Started from a Skyramp v1.3.56 contract draft for GET /api/health/version (javascript, playwright).
import * as fs from "fs";
import * as path from "path";
import { expect } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the endpoint must report: the "version" field of the app's own package.json.
const APP_PACKAGE_JSON = path.resolve(__dirname, "..", "..", "..", "..", "package.json");
const PACKAGE_VERSION: string = JSON.parse(fs.readFileSync(APP_PACKAGE_JSON, "utf8")).version;

function header(response: { responseHeaders?: { [name: string]: string } }, name: string): string {
  const entry = Object.entries(response.responseHeaders ?? {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry ? entry[1] : "";
}

async function getVersion(client: SkyrampClient, headers: { [name: string]: string }) {
  return client.sendRequest({
    url: URL,
    path: "/api/health/version",
    method: "GET",
    headers: headers,
  });
}

// Signs in as the run's login user and returns the signed "session" cookie value.
async function signIn(): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const res = await fetch(`${URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email, password }).toString(),
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = /(?:^|,\s*)session=([^;]+)/.exec(setCookie);
  if (!match) throw new Error(`Sign-in failed: POST /login answered ${res.status} without a session cookie`);
  return match[1];
}

test.describe("GET /api/health/version", () => {
  test("reports the version from package.json as JSON, the same on every request", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request (no cookie)
    const versionGetResponse = await getVersion(client, {});

    expect(versionGetResponse.statusCode).toBe(200);
    expect(header(versionGetResponse, "content-type")).toMatch(/^application\/json/);
    const body = JSON.parse(versionGetResponse.responseBody ?? "");
    expect(typeof body.version).toBe("string");
    expect(body.version).toBe(PACKAGE_VERSION);
    expect(body).toEqual({ version: PACKAGE_VERSION });

    // The same request again gives the same body.
    const secondResponse = await getVersion(client, {});
    expect(secondResponse.statusCode).toBe(200);
    expect(secondResponse.responseBody).toBe(versionGetResponse.responseBody);
  });

  test("answers the same without a session, with a tampered one and with a valid one", async () => {
    const client = new SkyrampClient();
    const expectedBody = JSON.stringify({ version: PACKAGE_VERSION });

    const anonymous = await getVersion(client, {});
    expect(anonymous.statusCode).toBe(200);
    expect(anonymous.responseBody).toBe(expectedBody);

    const tampered = await getVersion(client, { Cookie: "session=s%3Abogus.sig" });
    expect(tampered.statusCode).toBe(200);
    expect(tampered.responseBody).toBe(expectedBody);

    const session = await signIn();
    const signedIn = await getVersion(client, { Cookie: `session=${session}` });
    expect(signedIn.statusCode).toBe(200);
    expect(signedIn.responseBody).toBe(expectedBody);
  });
});

test.describe("existing routes still answer beside the version route", () => {
  test("GET /health and GET /healthz answer 200 with status ok", async () => {
    const client = new SkyrampClient();
    for (const healthPath of ["/health", "/healthz"]) {
      const response = await client.sendRequest({ url: URL, path: healthPath, method: "GET", headers: {} });
      expect(response.statusCode, healthPath).toBe(200);
      expect(JSON.parse(response.responseBody ?? ""), healthPath).toEqual({ status: "ok" });
    }
  });

  test("GET /api/items answers 200 with a JSON array", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: {} });
    expect(response.statusCode).toBe(200);
    expect(Array.isArray(JSON.parse(response.responseBody ?? ""))).toBe(true);
  });

  test("an unknown path under /api/health answers 404 Not found", async () => {
    const client = new SkyrampClient();
    const response = await client.sendRequest({ url: URL, path: "/api/health/nope", method: "GET", headers: {} });
    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.responseBody ?? "").error).toBe("Not found");
  });
});
