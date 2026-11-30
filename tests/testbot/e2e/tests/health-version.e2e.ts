import { test, expect, request as playwrightRequest, APIRequestContext } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

// The account the app seeds on startup (src/db.js, README "seeds the test user").
const { TEST_USER } = require("../../../../src/db");

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
const PACKAGE_JSON = path.resolve(__dirname, "../../../../package.json");
const VERSION_PATH = "/api/health/version";

function declaredVersion(): string {
  return JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf-8")).version;
}

let api: APIRequestContext;

test.beforeEach(async () => {
  api = await playwrightRequest.newContext({ baseURL: BASE_URL });
});

test.afterEach(async () => {
  await api.dispose();
});

async function getVersion(headers: Record<string, string> = {}) {
  const response = await api.get(VERSION_PATH, { headers, maxRedirects: 0 });
  return { status: response.status(), contentType: response.headers()["content-type"] || "", body: await response.json() };
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with only the version declared in package.json", async () => {
    const expected = declaredVersion();
    expect(expected).toBe("1.0.0");

    const response = await api.get(VERSION_PATH);

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^application\/json/);
    const body = await response.json();
    expect(body).toStrictEqual({ version: expected });
    expect(Object.keys(body)).toEqual(["version"]);
    expect(typeof body.version).toBe("string");
  });

  test("is public: same answer without a session, with a signed-in session and with a tampered cookie", async () => {
    const expected = { version: declaredVersion() };

    const anonymous = await getVersion();
    expect(anonymous.status).toBe(200);
    expect(anonymous.body).toStrictEqual(expected);

    const login = await api.post("/login", {
      form: { email: TEST_USER.email, password: TEST_USER.password },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    expect(login.headers()["location"]).toBe("/items");
    const sessionCookie = login
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value.split(";")[0])
      .find((c) => c.startsWith("session="));
    expect(sessionCookie).toBeDefined();

    const signedIn = await getVersion({ cookie: sessionCookie as string });
    expect(signedIn.status).toBe(200);
    expect(signedIn.contentType).toMatch(/^application\/json/);
    expect(signedIn.body).toStrictEqual(anonymous.body);

    const tampered = await getVersion({ cookie: "session=s%3Afoo.bad" });
    expect(tampered.status).toBe(200);
    expect(tampered.contentType).toMatch(/^application\/json/);
    expect(tampered.body).toStrictEqual(anonymous.body);
  });

  test("answers the same on repeated calls and writes nothing to the items table", async () => {
    const expected = { version: declaredVersion() };

    const countBefore = await api.get("/api/items/count");
    expect(countBefore.status()).toBe(200);
    const before = (await countBefore.json()).count;

    const first = await getVersion();
    const second = await getVersion();

    const countAfter = await api.get("/api/items/count");
    expect(countAfter.status()).toBe(200);
    const after = (await countAfter.json()).count;

    expect(first.status).toBe(200);
    expect(first.body).toStrictEqual(expected);
    expect(second.status).toBe(200);
    expect(second.body).toStrictEqual(first.body);
    expect(after).toBe(before);
  });
});
