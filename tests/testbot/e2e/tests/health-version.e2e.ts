import { readFileSync } from "fs";
import { join } from "path";
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// The version the app should report: the one in the app's own package.json at the repository root.
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(join(__dirname, "..", "..", "..", "..", "package.json"), "utf8"),
).version;

const skyrampClient = new SkyrampClient();

function send(options: {
  path: string;
  method: string;
  headers?: { [name: string]: string };
  queryParams?: { [name: string]: string };
  formParams?: { [name: string]: string };
  body?: string;
}) {
  return skyrampClient.sendRequest({ url: BASE_URL, ...options });
}

test.describe("GET /api/health/version", () => {
  test("answers 200 with only the package.json version, the same on every call", async () => {
    expect(PACKAGE_VERSION).toBe("1.0.0");

    const first = await send({ path: "/api/health/version", method: "GET" });
    expect(first.statusCode).toBe(200);
    expect(JSON.parse(first.responseBody)).toStrictEqual({ version: PACKAGE_VERSION });

    const again = await send({ path: "/api/health/version", method: "GET" });
    expect(again.statusCode).toBe(200);
    expect(JSON.parse(again.responseBody)).toStrictEqual({ version: PACKAGE_VERSION });

    const withQuery = await send({ path: "/api/health/version", method: "GET", queryParams: { x: "1" } });
    expect(withQuery.statusCode).toBe(200);
    expect(JSON.parse(withQuery.responseBody)).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("is public: a tampered or signed-in session cookie does not change the answer", async () => {
    const tampered = await send({
      path: "/api/health/version",
      method: "GET",
      headers: { Cookie: "session=s%3Abogus.sig" },
    });
    expect(tampered.statusCode).toBe(200);
    expect(JSON.parse(tampered.responseBody)).toStrictEqual({ version: PACKAGE_VERSION });

    // Sign in as the user the app seeds on start-up; the run supplies its credentials.
    const login = await send({
      path: "/login",
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    expect(login.statusCode).toBe(303);
    expect(login.responseHeaders["Location"]).toBe("/items");
    const session = login.cookies["session"];
    expect(session).toMatch(/^s%3A/);

    const signedIn = await send({
      path: "/api/health/version",
      method: "GET",
      headers: { Cookie: `session=${session}` },
    });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody)).toStrictEqual({ version: PACKAGE_VERSION });
  });

  test("answers with a JSON content type", async () => {
    const response = await send({ path: "/api/health/version", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(response.responseHeaders["Content-Type"]).toMatch(/^application\/json/);
  });
});

test.describe("routes near /api/health/version", () => {
  test("other methods and neighbouring paths fall through to the JSON 404", async () => {
    const post = await send({
      path: "/api/health/version",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(post.statusCode).toBe(404);
    expect(JSON.parse(post.responseBody)).toStrictEqual({ error: "Not found" });

    const extra = await send({ path: "/api/health/version/extra", method: "GET" });
    expect(extra.statusCode).toBe(404);
    expect(JSON.parse(extra.responseBody)).toStrictEqual({ error: "Not found" });

    const parent = await send({ path: "/api/health", method: "GET" });
    expect(parent.statusCode).toBe(404);
    expect(JSON.parse(parent.responseBody)).toStrictEqual({ error: "Not found" });
  });
});
