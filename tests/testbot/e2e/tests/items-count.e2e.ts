// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright
// --language javascript) for GET /api/items, GET /api/items/count and POST /api/items, then fixed and strengthened.
//
// GET /api/items/count answers {"count": <integer>} for the items stored; GET /api/items keeps answering the list.
// The app has no route that deletes an item, so the items these tests create (names starting "count-probe-") stay.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is compared with the list and with itself across requests, so these tests must not interleave.
test.describe.configure({ mode: 'serial' });

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function header(response: { responseHeaders?: Record<string, string> }, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function getItems(headers: Record<string, string> = authHeaders()) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: headers
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers a JSON array');
    return items;
}

async function getCountResponse(headers: Record<string, string> = authHeaders()) {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers
    });
}

async function getCount(headers: Record<string, string> = authHeaders()): Promise<number> {
    const response = await getCountResponse(headers);
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    return JSON.parse(response.responseBody).count;
}

async function createItem(name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: authHeaders(),
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count answers 200 JSON {count} equal to the length of the item list', async () => {
    test.setTimeout(30000);
    const items = await getItems();

    const countGetResponse = await getCountResponse();
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /^application\/json/, 'content type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key count');
    assert.strictEqual(body.count, items.length, 'count equals GET /api/items length');
});

test('count is a non-negative JSON integer, not a string', async () => {
    test.setTimeout(30000);
    const countGetResponse = await getCountResponse();
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
    assert.match(countGetResponse.responseBody, /"count"\s*:\s*\d+/, 'count is sent unquoted');
});

test('count goes up by exactly one per created item and matches the list', async () => {
    test.setTimeout(30000);
    let previous = await getCount();
    const names: string[] = [];
    for (let i = 1; i <= 3; i++) {
        const name = uniqueSuffix("count-probe");
        names.push(name);
        const created = await createItem(name);
        const current = await getCount();
        assert.strictEqual(current, previous + 1, `count after create ${i}`);
        const items = await getItems();
        assert.strictEqual(items.length, current, `GET /api/items length after create ${i} equals count`);
        assert.ok(items.some((item: { id: number; name: string }) => item.id === created.id && item.name === name), `item ${i} listed`);
        previous = current;
    }
    assert.strictEqual(names.length, 3, 'three items created');
});

test('refused creates leave the count unchanged', async () => {
    test.setTimeout(30000);
    const c0 = await getCount();

    const refusedBodies = ['{}', '{"name": ""}', '{"name": "   "}', '{"name": 123}'];
    for (const itemsPost1RequestBody of refusedBodies) {
        // Execute Request
        const itemsPost1Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody,
            headers: { ...authHeaders(), "Content-Type": "application/json" }
        });
        assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' }, `error body for ${itemsPost1RequestBody}`);
    }

    assert.strictEqual(await getCount(), c0, 'count after refused creates');
});

test('count is readable without signing in, the same as when signed in', async () => {
    test.setTimeout(30000);
    // Sign in as the app's test user to get its session cookie.
    const loginResponse = await fetch(`${URL_localhost}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            email: process.env.SKYRAMP_UI_USERNAME || '',
            password: process.env.SKYRAMP_UI_PASSWORD || '',
        }).toString(),
        redirect: 'manual',
    });
    const sessionCookie = (loginResponse.headers.get('set-cookie') || '').match(/session=[^;]+/);
    assert.ok(sessionCookie, 'sign-in sets a session cookie');

    const anonymous = await getCountResponse({});
    assert.strictEqual(anonymous.statusCode, 200, 'status code without a cookie');
    const anonymousCount = JSON.parse(anonymous.responseBody).count;
    assert.strictEqual(typeof anonymousCount, 'number', 'count without a cookie is a number');

    const signedIn = await getCountResponse({ Cookie: sessionCookie[0] });
    assert.strictEqual(signedIn.statusCode, 200, 'status code with the session cookie');
    assert.strictEqual(JSON.parse(signedIn.responseBody).count, anonymousCount, 'same count signed in and out');
});

test('item list still answers 200 with {id, name, created_at} ordered by id', async () => {
    test.setTimeout(30000);
    // Make sure the list has at least two items to order.
    await createItem(uniqueSuffix("count-probe"));
    await createItem(uniqueSuffix("count-probe"));

    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders()
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    assert.match(header(itemsGetResponse, 'content-type'), /^application\/json/, 'content type');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'body is an array');
    assert.ok(items.length >= 2, 'list holds the items just created');
    for (const item of items) {
        assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name'], 'item fields');
        assert.strictEqual(typeof item.id, 'number', 'id is a number');
        assert.strictEqual(typeof item.name, 'string', 'name is a string');
        assert.ok(!Number.isNaN(Date.parse(item.created_at)), 'created_at is a timestamp');
    }
    for (let i = 1; i < items.length; i++) {
        assert.ok(items[i].id > items[i - 1].id, `ids ascending at ${i}`);
    }
});
