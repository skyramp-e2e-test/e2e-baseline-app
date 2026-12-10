// Contract tests for GET /health, started from a Skyramp v1.3.56 draft:
// skyramp generate contract rest $SKYRAMP_TEST_SERVICE_URL_APP/health --framework playwright --language javascript \
//   --method GET --response-data {"status":"ok","service":"e2e-baseline-app"} --response-status-code 200

// Import of required libraries
const { test, SkyrampClient, checkSchema, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests: only from its variable, so the tests never quietly hit another address.
const URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
if (!URL) {
    throw new Error('$SKYRAMP_TEST_SERVICE_URL_APP is not set: set $SKYRAMP_TEST_SERVICE_URL_APP to the app base URL');
}

// Expected Response Body
const expectedHealthGetResponseBody = `{
    "service": "e2e-baseline-app",
    "status": "ok"
}`;

function headerValue(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    if (key === undefined) return undefined;
    const value = headers[key];
    return Array.isArray(value) ? value.join(', ') : value;
}

async function getHealth() {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    // /health is public: no cookie, no auth header, no body
    const headers = {};

    // Execute Request
    return client.sendRequest({
        url: URL,
        path: '/health',
        method: 'GET',
        headers: headers,
    });
}

// GET /health still answers 200 with a JSON body whose status is "ok"
test('health answers 200 with JSON status ok', async () => {
    const healthGetResponse = await getHealth();

    assert.strictEqual(healthGetResponse.statusCode, 200, 'status code');
    const contentType = headerValue(healthGetResponse, 'Content-Type');
    assert.ok(
        typeof contentType === 'string' && contentType.toLowerCase().startsWith('application/json'),
        `Content-Type should start with application/json, got ${contentType}`,
    );
    assert.ok(checkSchema(healthGetResponse, expectedHealthGetResponseBody), 'schema should match');
    assert.strictEqual(getResponseValue(healthGetResponse, 'status'), 'ok', 'body.status');
    assert.strictEqual(JSON.parse(healthGetResponse.responseBody).status, 'ok', 'parsed body.status');
});

// GET /health names the service, and the name is fixed across requests
test('health names the service e2e-baseline-app', async () => {
    const first = await getHealth();
    assert.strictEqual(first.statusCode, 200, 'status code');
    const firstBody = JSON.parse(first.responseBody);
    assert.strictEqual(firstBody.service, 'e2e-baseline-app', 'body.service');
    assert.strictEqual(firstBody.status, 'ok', 'body.status');
    assert.strictEqual(getResponseValue(first, 'service'), 'e2e-baseline-app', 'service value');

    const second = await getHealth();
    assert.strictEqual(second.statusCode, 200, 'second status code');
    assert.deepStrictEqual(JSON.parse(second.responseBody), firstBody, 'second body equals first');
});
