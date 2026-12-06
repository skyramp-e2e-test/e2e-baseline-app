// Started from a Skyramp v1.3.56 contract test draft of GET /api/health/version.

// Import of required libraries
const { test, SkyrampClient } = require('@skyramp/skyramp');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

// URL for test requests
const URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || process.env.SKYRAMP_TEST_BASE_URL || "http://localhost:3000";

// The version the app should report: the one in the app's own package.json.
const APP_VERSION = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'package.json'), 'utf8'),
).version;

function header(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? undefined : headers[key];
    return Array.isArray(value) ? value.join(', ') : value;
}

async function getVersion(client, headers) {
    return client.sendRequest({
        url: URL,
        path: "/api/health/version",
        method: "GET",
        headers: headers
    });
}

test('version endpoint answers 200 with exactly the package.json version', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request
    const versionGetResponse = await getVersion(client, {});

    assert.strictEqual(versionGetResponse.statusCode, 200, 'status code');
    assert.match(header(versionGetResponse, 'content-type') || '', /^application\/json/, 'content type');
    assert.strictEqual(typeof APP_VERSION, 'string');
    assert.notStrictEqual(APP_VERSION, '');
    assert.strictEqual(APP_VERSION, '1.0.0', 'package.json version');
    assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody), { version: APP_VERSION }, 'response body');
});

test('version endpoint is public and ignores an invalid session cookie', async () => {
    const client = new SkyrampClient();

    // Control: a route that needs a session refuses a request without one.
    const meResponse = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: {} });
    assert.strictEqual(meResponse.statusCode, 401, '/api/me without a session');

    const noCookie = await getVersion(client, {});
    assert.strictEqual(noCookie.statusCode, 200, 'status code without cookie');
    assert.deepStrictEqual(JSON.parse(noCookie.responseBody), { version: APP_VERSION }, 'body without cookie');

    const bogusCookie = await getVersion(client, { Cookie: "session=s%3Abogus.sig" });
    assert.strictEqual(bogusCookie.statusCode, 200, 'status code with invalid session cookie');
    assert.deepStrictEqual(JSON.parse(bogusCookie.responseBody), { version: APP_VERSION }, 'body with invalid session cookie');
});

test('deployed app still serves its health check and items list', async () => {
    const client = new SkyrampClient();

    const healthResponse = await client.sendRequest({ url: URL, path: "/health", method: "GET", headers: {} });
    assert.strictEqual(healthResponse.statusCode, 200, '/health status code');
    assert.deepStrictEqual(JSON.parse(healthResponse.responseBody), { status: 'ok' }, '/health body');

    const itemsResponse = await client.sendRequest({ url: URL, path: "/api/items", method: "GET", headers: {} });
    assert.strictEqual(itemsResponse.statusCode, 200, '/api/items status code');
    assert.ok(Array.isArray(JSON.parse(itemsResponse.responseBody)), '/api/items body is an array');
});
