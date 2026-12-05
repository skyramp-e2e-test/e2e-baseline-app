// Started from a Skyramp v1.3.56 contract draft:
// skyramp generate contract rest http://localhost:3000/api/ping --framework playwright --language javascript
//   --method GET --response-data {"pong":true} --response-status-code 200

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type SkyrampResponse = { statusCode: number; responseHeaders: Record<string, unknown>; responseBody: string };

function headerValue(response: SkyrampResponse, name: string): string {
    const entry = Object.entries(response.responseHeaders || {}).find(([key]) => key.toLowerCase() === name);
    if (!entry) return "";
    return Array.isArray(entry[1]) ? String(entry[1][0]) : String(entry[1]);
}

// GET /api/ping must answer exactly 200 {"pong": true}, as JSON, with pong the boolean true.
function assertPong(response: SkyrampResponse, label: string) {
    assert.strictEqual(response.statusCode, 200, `${label}: status code`);
    assert.match(headerValue(response, "content-type"), /^application\/json/, `${label}: content-type`);
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(body, { pong: true }, `${label}: body`);
    assert.strictEqual(typeof body.pong, "boolean", `${label}: pong is a boolean`);
}

// contract test for /api/ping GET
test("GET /api/ping answers 200 with exactly {\"pong\": true}", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }

    // Expected Response Body
    const expectedPingGetResponseBody = `{
        "pong": true
    }`;

    // Execute Request
    const pingGetResponse = await client.sendRequest({
        url: URL,
        path: "/api/ping",
        method: "GET",
        headers: headers,
    });

    // Assertions
    assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), "schema should match");
    assert.strictEqual(getResponseValue(pingGetResponse, "pong"), true, "pong should be true");
    assertPong(pingGetResponse, "GET /api/ping");
});

test("GET /api/ping needs no sign-in and answers the same with a session cookie", async ({ request }) => {
    const client = new SkyrampClient();

    // Without any cookie or auth header: still 200 {"pong": true}, not 401 like /api/me.
    const anonymousResponse = await client.sendRequest({
        url: URL,
        path: "/api/ping",
        method: "GET",
        headers: {},
    });
    assertPong(anonymousResponse, "GET /api/ping without a session");

    // Sign in as the seeded user to get the signed session cookie.
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
    const loginResponse = await request.post(`${URL}/login`, {
        form: { email, password },
        maxRedirects: 0,
    });
    assert.strictEqual(loginResponse.status(), 303, "sign-in status");
    const setCookie = loginResponse.headers()["set-cookie"] || "";
    const sessionCookie = setCookie.split(/[;\n]/).map((part) => part.trim()).find((part) => part.startsWith("session="));
    assert.ok(sessionCookie, "sign-in sets the session cookie");

    // The session is real: /api/me accepts it.
    const meResponse = await client.sendRequest({
        url: URL,
        path: "/api/me",
        method: "GET",
        headers: { Cookie: sessionCookie },
    });
    assert.strictEqual(meResponse.statusCode, 200, "GET /api/me with the session cookie");

    const signedInResponse = await client.sendRequest({
        url: URL,
        path: "/api/ping",
        method: "GET",
        headers: { Cookie: sessionCookie },
    });
    assertPong(signedInResponse, "GET /api/ping with a session");
});
