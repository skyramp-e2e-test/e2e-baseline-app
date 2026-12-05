// Started from a Skyramp v1.3.56 contract draft for GET /api/health/version, then extended to the cases below.

// Import of required libraries
const { test, SkyrampClient, checkSchema, getBaseUrl, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The version the endpoint must report: the "version" field of the app's package.json.
const APP_PACKAGE_JSON = path.resolve(__dirname, '..', '..', '..', '..', 'package.json');
const PACKAGE_VERSION = JSON.parse(fs.readFileSync(APP_PACKAGE_JSON, 'utf8')).version;

function headerValue(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : String(headers[key]);
}

async function getVersion(client, cookies) {
    // The endpoint is public: no Authorization header.
    const headers = {};
    const request = { url: URL, path: "/api/health/version", method: "GET", headers: headers };
    if (cookies) request.cookies = cookies;
    return client.sendRequest(request);
}

function assertVersionBody(response, label) {
    assert.strictEqual(response.statusCode, 200, `${label}: status code`);
    assert.deepStrictEqual(JSON.parse(response.responseBody), { version: PACKAGE_VERSION }, `${label}: body`);
}

// contract test for /api/health/version GET
test('GET /api/health/version returns the package.json version as JSON', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Expected Response Body
    const expectedVersionGetResponseBody = `{
        "version": "1.0.0"
    }`;

    // Execute Request
    const versionGetResponse = await getVersion(client);

    assert.strictEqual(PACKAGE_VERSION, "1.0.0", 'package.json version this test was written against');
    assert.strictEqual(versionGetResponse.statusCode, 200, 'status code');
    assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), 'schema should match');
    assert.ok((headerValue(versionGetResponse, 'content-type') || '').includes('application/json'), 'content-type is JSON');
    const version = getResponseValue(versionGetResponse, "version");
    assert.strictEqual(typeof version, 'string', 'version is a string');
    assert.strictEqual(version, PACKAGE_VERSION, 'version equals package.json version');
    assert.deepStrictEqual(Object.keys(JSON.parse(versionGetResponse.responseBody)), ['version'], 'only the version key');
});

test('GET /api/health/version needs no session and answers the same with a valid or tampered session cookie', async () => {
    const client = new SkyrampClient();

    // 1) No cookie: not 401, the version.
    assertVersionBody(await getVersion(client), 'no cookie');

    // 2) Sign in as the seeded user; the app answers 303 and sets the signed session cookie.
    const loginResponse = await client.sendRequest({
        url: URL,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        formParams: { email: process.env.SKYRAMP_UI_USERNAME, password: process.env.SKYRAMP_UI_PASSWORD },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
    assert.strictEqual(headerValue(loginResponse, 'location'), '/items', 'login redirects to /items');
    const session = (loginResponse.cookies || {}).session;
    assert.ok(session, 'login set the session cookie');

    // 3) With the session cookie: the same body.
    assertVersionBody(await getVersion(client, { session: session }), 'signed-in session');

    // 4) With a tampered cookie: the same body.
    assertVersionBody(await getVersion(client, { session: 's%3Afoo.bad' }), 'tampered session');
});

test('GET /health and GET /healthz still answer 200 {"status":"ok"}', async () => {
    const client = new SkyrampClient();
    for (const route of ['/health', '/healthz']) {
        const response = await client.sendRequest({ url: URL, path: route, method: "GET", headers: {} });
        assert.strictEqual(response.statusCode, 200, `${route}: status code`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { status: 'ok' }, `${route}: body`);
    }
});
