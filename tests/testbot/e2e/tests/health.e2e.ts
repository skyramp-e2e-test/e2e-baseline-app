// Contract tests for GET /health, which names the service alongside its status.
// Started from a Skyramp contract draft (Skyramp v1.3.56).

// Import of required libraries
const { test, SkyrampClient, checkSchema, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: it must name the value this test uses`);
    }
    return value;
}

// URL for test requests
const URL = requireEnv("SKYRAMP_TEST_SERVICE_URL_APP");

// Expected Response Body
const expectedHealthGetResponseBody = `{
    "service": "e2e-baseline-app",
    "status": "ok"
}`;

// Signs in as the seeded user and returns the signed session cookie the app sets.
async function signIn(client: any): Promise<string> {
    const loginResponse = await client.sendRequest({
        url: URL,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        formParams: {
            email: requireEnv("SKYRAMP_UI_USERNAME"),
            password: requireEnv("SKYRAMP_UI_PASSWORD"),
        },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
    assert.strictEqual(loginResponse.responseHeaders["Location"], "/items", 'login redirects to /items');
    const session = loginResponse.cookies && loginResponse.cookies["session"];
    assert.ok(session, 'login sets the session cookie');
    const meResponse = await client.sendRequest({
        url: URL,
        path: "/api/me",
        method: "GET",
        headers: {},
        cookies: { session: session }
    });
    assert.strictEqual(meResponse.statusCode, 200, 'the session cookie signs the user in');
    return session;
}

test('GET /health without a session names the service e2e-baseline-app', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request: no cookie, no credentials
    const healthGetResponse = await client.sendRequest({
        url: URL,
        path: "/health",
        method: "GET",
        headers: {}
    });

    assert.strictEqual(healthGetResponse.statusCode, 200, 'status code');
    assert.ok(
        String(healthGetResponse.responseHeaders["Content-Type"]).startsWith("application/json"),
        `content type is JSON, got ${healthGetResponse.responseHeaders["Content-Type"]}`
    );
    assert.ok(checkSchema(healthGetResponse, expectedHealthGetResponseBody), 'schema should match');
    assert.strictEqual(getResponseValue(healthGetResponse, "service"), "e2e-baseline-app", 'service');
    assert.strictEqual(JSON.parse(healthGetResponse.responseBody).service, "e2e-baseline-app", 'body.service is the exact string');
});

test('GET /health keeps status ok with exactly status and service, signed in or not', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const healthGetResponse = await client.sendRequest({
        url: URL,
        path: "/health",
        method: "GET",
        headers: {}
    });

    assert.strictEqual(healthGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(healthGetResponse.responseBody);
    assert.strictEqual(body.status, "ok", 'status stays "ok"');
    assert.deepStrictEqual(Object.keys(body).sort(), ["service", "status"], 'body has exactly status and service');

    // The same request with the seeded user's session gets the same answer.
    const session = await signIn(client);
    const signedInHealthGetResponse = await client.sendRequest({
        url: URL,
        path: "/health",
        method: "GET",
        headers: {},
        cookies: { session: session }
    });

    assert.strictEqual(signedInHealthGetResponse.statusCode, 200, 'signed-in status code');
    assert.deepStrictEqual(JSON.parse(signedInHealthGetResponse.responseBody), body, 'signed-in body equals signed-out body');
});
