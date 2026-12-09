// Started from a Skyramp v1.3.56 contract draft (skyramp generate contract rest
// http://localhost:3000/api/health/version --framework playwright --method GET
// --response-data {"version":"1.0.0"} --response-status-code 200).

// Import of required libraries
const { test, SkyrampClient, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

function requiredEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: it must hold the address or login this test uses`);
    }
    return value;
}

// URL for test requests
const URL = requiredEnv('SKYRAMP_TEST_SERVICE_URL_APP');

// The version the app declares in its own package.json (repository root).
const PACKAGE_VERSION = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'package.json'), 'utf8')
).version;

async function getVersion(client: any, cookies?: { [name: string]: string }) {
    return client.sendRequest({
        url: URL,
        path: '/api/health/version',
        method: 'GET',
        headers: {},
        ...(cookies ? { cookies } : {}),
    });
}

function assertVersionResponse(response: any, label: string) {
    assert.strictEqual(response.statusCode, 200, `${label}: status code`);
    const contentType = Object.entries(response.responseHeaders || {})
        .find(([name]) => name.toLowerCase() === 'content-type')?.[1];
    assert.match(String(contentType), /^application\/json/, `${label}: content type`);
    assert.deepStrictEqual(JSON.parse(response.responseBody), { version: PACKAGE_VERSION }, `${label}: body`);
}

// contract test for /api/health/version GET, anonymous
test('version endpoint answers anonymously with the package.json version', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    assert.strictEqual(typeof PACKAGE_VERSION, 'string');
    assert.strictEqual(PACKAGE_VERSION, '1.0.0');

    // Execute Request
    const versionGetResponse = await getVersion(client);

    assertVersionResponse(versionGetResponse, 'anonymous');
    assert.strictEqual(getResponseValue(versionGetResponse, 'version'), '1.0.0', 'version value');

    // A second request answers the same body.
    const again = await getVersion(client);
    assertVersionResponse(again, 'repeat');
    assert.strictEqual(again.responseBody, versionGetResponse.responseBody, 'repeat body');
});

test('version endpoint answers the same with a valid or a tampered session cookie', async () => {
    const client = new SkyrampClient();
    const email = requiredEnv('SKYRAMP_UI_USERNAME');
    const password = requiredEnv('SKYRAMP_UI_PASSWORD');

    const loginResponse = await client.sendRequest({
        url: URL,
        path: '/login',
        method: 'POST',
        headers: {},
        formParams: { email, password },
    });
    const session = loginResponse.cookies && loginResponse.cookies.session;
    assert.ok(session, `login set no session cookie (status ${loginResponse.statusCode})`);

    // The cookie signs the user in.
    const meResponse = await client.sendRequest({
        url: URL, path: '/api/me', method: 'GET', headers: {}, cookies: { session },
    });
    assert.strictEqual(meResponse.statusCode, 200, 'GET /api/me status');
    assert.strictEqual(JSON.parse(meResponse.responseBody).email, email.toLowerCase(), 'signed-in email');

    assertVersionResponse(await getVersion(client, { session }), 'signed in');
    assertVersionResponse(await getVersion(client, { session: 's:forged.bad' }), 'forged signed cookie');
    assertVersionResponse(await getVersion(client, { session: email }), 'unsigned cookie');
});

test('app started from source answers /health alongside the version route', async () => {
    const client = new SkyrampClient();

    const healthResponse = await client.sendRequest({ url: URL, path: '/health', method: 'GET', headers: {} });
    assert.strictEqual(healthResponse.statusCode, 200, '/health status');
    assert.deepStrictEqual(JSON.parse(healthResponse.responseBody), { status: 'ok' }, '/health body');

    assertVersionResponse(await getVersion(client), 'version');
});
