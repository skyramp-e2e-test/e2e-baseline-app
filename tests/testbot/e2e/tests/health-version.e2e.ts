// Started from a Skyramp v1.3.56 contract test draft:
// skyramp generate contract rest http://localhost:3000/api/health/version \
// 		--framework playwright --language javascript --method GET \
// 		--response-data {"version":"1.0.0"} --response-status-code 200
//
// GET /api/health/version answers the version field of the app's package.json,
// without sign-in, and the other health checks and the items API answer as before.

// Import of required libraries
const { test, SkyrampClient, getResponseValue } = require('@skyramp/skyramp');
const assert = require('assert');
const path = require('path');

// URL for test requests
function requiredEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
}
const URL = requiredEnv("SKYRAMP_TEST_SERVICE_URL_APP");

// The version the endpoint must answer: package.json of the app checkout.
const EXPECTED_VERSION: string = require(path.join(__dirname, '..', '..', '..', '..', 'package.json')).version;

function authHeaders(): { [name: string]: string } {
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function getVersion(client: any, extraHeaders: { [name: string]: string } = {}) {
    return client.sendRequest({
        url: URL,
        path: "/api/health/version",
        method: "GET",
        headers: { ...authHeaders(), ...extraHeaders }
    });
}

function contentType(response: any): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((h) => h.toLowerCase() === 'content-type');
    return key ? headers[key] : '';
}

async function getItemsCount(client: any): Promise<number> {
    const response = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET", headers: authHeaders() });
    assert.strictEqual(response.statusCode, 200, 'items count status code');
    return JSON.parse(response.responseBody).count;
}

// contract test for /api/health/version GET
test('version endpoint answers the package.json version', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Expected Response Body
    assert.strictEqual(EXPECTED_VERSION, "1.0.0", 'package.json version');

    // Execute Request without any session cookie
    const versionGetResponse = await getVersion(client);

    // Assertions
    assert.strictEqual(versionGetResponse.statusCode, 200, 'status code');
    assert.ok(contentType(versionGetResponse).startsWith('application/json'), `content-type ${contentType(versionGetResponse)}`);
    assert.deepStrictEqual(JSON.parse(versionGetResponse.responseBody), { version: EXPECTED_VERSION });
    assert.strictEqual(typeof getResponseValue(versionGetResponse, "version"), 'string', 'version is a string');
});

test('version endpoint needs no sign-in and gives a signed-in caller the same answer', async () => {
    const client = new SkyrampClient();

    const anonymous = await getVersion(client);
    assert.strictEqual(anonymous.statusCode, 200, 'status code without a cookie');
    assert.deepStrictEqual(JSON.parse(anonymous.responseBody), { version: EXPECTED_VERSION });

    // Sign in as the seeded test user and take the session cookie
    const login = await client.sendRequest({
        url: URL,
        path: "/login",
        method: "POST",
        formParams: { email: requiredEnv("SKYRAMP_UI_USERNAME"), password: requiredEnv("SKYRAMP_UI_PASSWORD") }
    });
    assert.strictEqual(login.statusCode, 303, 'login status code');
    const session = (login.cookies || {})["session"];
    assert.ok(session, 'login set a session cookie');
    const cookie = { Cookie: `session=${session}` };
    const me = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: { ...authHeaders(), ...cookie } });
    assert.strictEqual(me.statusCode, 200, 'session cookie is accepted by /api/me');

    const signedIn = await getVersion(client, cookie);
    assert.strictEqual(signedIn.statusCode, 200, 'status code with a session cookie');
    assert.deepStrictEqual(JSON.parse(signedIn.responseBody), { version: EXPECTED_VERSION });
    assert.deepStrictEqual(JSON.parse(signedIn.responseBody), JSON.parse(anonymous.responseBody));
});

test('repeated version requests give the same answer and change no data', async () => {
    const client = new SkyrampClient();

    const countBefore = await getItemsCount(client);
    const first = await getVersion(client);
    const second = await getVersion(client);
    const countAfter = await getItemsCount(client);

    assert.strictEqual(first.statusCode, 200, 'first status code');
    assert.strictEqual(second.statusCode, 200, 'second status code');
    assert.deepStrictEqual(JSON.parse(first.responseBody), { version: EXPECTED_VERSION });
    assert.deepStrictEqual(JSON.parse(second.responseBody), JSON.parse(first.responseBody));
    assert.strictEqual(countAfter, countBefore, 'items count unchanged');
});

test('health and healthz still answer ok', async () => {
    const client = new SkyrampClient();
    for (const healthPath of ["/health", "/healthz"]) {
        const response = await client.sendRequest({ url: URL, path: healthPath, method: "GET", headers: authHeaders() });
        assert.strictEqual(response.statusCode, 200, `${healthPath} status code`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { status: 'ok' }, `${healthPath} body`);
    }
});
