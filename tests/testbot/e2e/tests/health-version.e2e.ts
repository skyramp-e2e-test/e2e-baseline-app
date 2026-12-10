// Started from a Skyramp v1.3.56 contract test draft for GET /api/health/version.

// Import of required libraries
const { test, SkyrampClient, checkSchema, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

// URL for test requests: the app under test, read only from its variable.
function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: it must point at the app under test`);
    }
    return value;
}
const URL = requireEnv('SKYRAMP_TEST_BASE_URL');

// The version the endpoint must report: the one in the application's own package.json.
const PACKAGE_JSON = path.resolve(__dirname, '..', '..', '..', '..', 'package.json');
const EXPECTED_VERSION: string = JSON.parse(fs.readFileSync(PACKAGE_JSON, 'utf8')).version;

// Expected Response Body
const expectedVersionGetResponseBody = `{
    "version": "1.0.0"
}`;

async function getVersion(client: any, headers: Record<string, string>) {
    return client.sendRequest({
        url: URL,
        path: '/api/health/version',
        method: 'GET',
        headers: headers,
    });
}

function assertVersionResponse(versionGetResponse: any) {
    assert.strictEqual(versionGetResponse.statusCode, 200, 'status code');
    assert.match(versionGetResponse.responseHeaders['Content-Type'], /^application\/json\b/, 'content type');
    assert.ok(checkSchema(versionGetResponse, expectedVersionGetResponseBody), 'schema should match');
    const version = getResponseValue(versionGetResponse, 'version');
    assert.strictEqual(typeof version, 'string', 'version is a string');
    assert.strictEqual(version, EXPECTED_VERSION, 'version equals package.json version');
    assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody), { version: EXPECTED_VERSION }, 'whole body');
}

test.describe('GET /api/health/version', () => {
    test('anonymous request returns the package.json version', async () => {
        // Invocation of Skyramp Client
        const client = new SkyrampClient();
        // No cookies, no auth header
        const versionGetResponse = await getVersion(client, {});
        assertVersionResponse(versionGetResponse);
    });

    test('request with a tampered session cookie still returns the version', async () => {
        const client = new SkyrampClient();
        const headers = { Cookie: 'session=s%3Afoo%40example.com.badsignature' };

        // The cookie really is rejected as a session: the signed-in endpoint refuses it.
        const meResponse = await client.sendRequest({ url: URL, path: '/api/me', method: 'GET', headers: headers });
        assert.strictEqual(meResponse.statusCode, 401, 'tampered cookie is not a session');

        const versionGetResponse = await getVersion(client, headers);
        assertVersionResponse(versionGetResponse);
    });

    test('signed-in request returns the same version', async () => {
        const client = new SkyrampClient();
        const email = requireEnv('SKYRAMP_UI_USERNAME');
        const password = requireEnv('SKYRAMP_UI_PASSWORD');

        const loginResponse = await client.sendRequest({
            url: URL,
            path: '/login',
            method: 'POST',
            formParams: { email: email, password: password },
        });
        assert.strictEqual(loginResponse.statusCode, 303, 'login redirects');
        assert.strictEqual(loginResponse.responseHeaders['Location'], '/items', 'login succeeded');
        const session = loginResponse.cookies['session'];
        assert.ok(session, 'login set a session cookie');
        const headers = { Cookie: `session=${session}` };

        const meResponse = await client.sendRequest({ url: URL, path: '/api/me', method: 'GET', headers: headers });
        assert.strictEqual(meResponse.statusCode, 200, 'session cookie signs in');

        const versionGetResponse = await getVersion(client, headers);
        assertVersionResponse(versionGetResponse);
    });

    test('app started from docker compose answers its health check and the version', async () => {
        const client = new SkyrampClient();

        const healthResponse = await client.sendRequest({ url: URL, path: '/health', method: 'GET', headers: {} });
        assert.strictEqual(healthResponse.statusCode, 200, 'health status code');
        assert.deepStrictEqual(JSON.parse(healthResponse.responseBody), { status: 'ok' }, 'health body');

        const versionGetResponse = await getVersion(client, {});
        assertVersionResponse(versionGetResponse);
    });
});
