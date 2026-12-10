// Contract tests for GET /api/ping: an unauthenticated liveness probe that answers {"pong": true}.
// Started from a Skyramp contract draft (skyramp generate contract rest .../api/ping --method GET).

// Import of required libraries
const { test, SkyrampClient, checkSchema, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests: only from the environment, so the package never tests the wrong place.
function appUrl(): string {
    const url = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
    if (!url) {
        throw new Error('SKYRAMP_TEST_SERVICE_URL_APP is not set: point it at the app under test');
    }
    return url;
}

// Expected Response Body
const expectedPingGetResponseBody = `{
    "pong": true
}`;

function headerValue(response: any, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? '' : headers[key];
    return Array.isArray(value) ? value.join('; ') : String(value);
}

function assertPong(response: any, label: string) {
    assert.strictEqual(response.statusCode, 200, `${label}: status code`);
    assert.ok(checkSchema(response, expectedPingGetResponseBody), `${label}: schema should match`);
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(body, { pong: true }, `${label}: body`);
    assert.strictEqual(typeof body.pong, 'boolean', `${label}: pong is a boolean`);
    assert.strictEqual(getResponseValue(response, 'pong'), true, `${label}: pong value`);
}

async function getPing(client: any, extra: { headers?: { [k: string]: string }; queryParams?: { [k: string]: string } } = {}) {
    return client.sendRequest({
        url: appUrl(),
        path: '/api/ping',
        method: 'GET',
        headers: extra.headers || {},
        ...(extra.queryParams ? { queryParams: extra.queryParams } : {}),
    });
}

// contract test for /api/ping GET
test('anonymous GET /api/ping answers 200 with JSON {"pong": true}', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request
    const pingGetResponse = await getPing(client);

    // Assertions
    assertPong(pingGetResponse, 'anonymous ping');
    assert.ok(
        headerValue(pingGetResponse, 'content-type').startsWith('application/json'),
        `content type should be application/json, got "${headerValue(pingGetResponse, 'content-type')}"`,
    );
});

test('GET /api/ping answers the same for a signed-in caller and for a tampered session cookie', async () => {
    const client = new SkyrampClient();
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) {
        throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
    }

    // Sign in as the seeded user and keep the session cookie it sets.
    const loginResponse = await client.sendRequest({
        url: appUrl(),
        path: '/login',
        method: 'POST',
        formParams: { email, password },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
    const sessionCookie = /session=[^;]+/.exec(headerValue(loginResponse, 'set-cookie'));
    assert.ok(sessionCookie, `login should set a session cookie, got "${headerValue(loginResponse, 'set-cookie')}"`);

    const anonymous = await getPing(client);
    const signedIn = await getPing(client, { headers: { Cookie: sessionCookie[0] } });
    const tampered = await getPing(client, { headers: { Cookie: 'session=s%3Aforged.invalidsig' } });

    assertPong(signedIn, 'signed-in ping');
    assertPong(tampered, 'tampered-cookie ping');
    assert.strictEqual(signedIn.statusCode, anonymous.statusCode, 'signed-in status matches anonymous');
    assert.deepStrictEqual(JSON.parse(signedIn.responseBody), JSON.parse(anonymous.responseBody), 'signed-in body matches anonymous');
    assert.strictEqual(tampered.statusCode, anonymous.statusCode, 'tampered status matches anonymous');
    assert.deepStrictEqual(JSON.parse(tampered.responseBody), JSON.parse(anonymous.responseBody), 'tampered body matches anonymous');
});

test('GET /api/ping ignores query parameters', async () => {
    const client = new SkyrampClient();

    const pingGetResponse = await getPing(client, { queryParams: { x: '1', pong: 'false' } });

    assertPong(pingGetResponse, 'ping with query parameters');
});
