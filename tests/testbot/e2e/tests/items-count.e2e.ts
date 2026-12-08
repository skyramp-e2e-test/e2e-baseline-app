// Started from a Skyramp v1.3.56 integration draft (POST /api/items x2, GET /api/items, GET /api/items/count)
// and extended to the item-count contract.
//
// The app has no route to delete an item, so the items these tests create stay in the items table;
// their names start with "count-test-" or "count-inc-" followed by a run-unique suffix.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// These tests read an exact count before and after their own writes: keep them in order, one at a time.
test.describe.configure({ mode: 'serial' });

function headerValue(headers, name) {
    const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : String(headers[key]);
}

async function getCount(client, headers = undefined) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers,
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'count body has only the count field');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${body.count}`);
    assert.ok(body.count >= 0, `count is non-negative, got ${body.count}`);
    return body.count;
}

async function createItem(client, name) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{
        "name": "${name}"
    }`,
        dataOverride: { "name": uniqueSuffix(name) },
    });
    assert.strictEqual(response.statusCode, 201, 'status code');
    return JSON.parse(response.responseBody);
}

test('count answers 200 with a JSON body holding only an integer count', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const contentType = headerValue(countGetResponse.responseHeaders, 'content-type');
    assert.ok(contentType && contentType.includes('application/json'), `content-type is JSON, got ${contentType}`);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly one key, count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${body.count}`);
    assert.ok(body.count >= 0, `count is non-negative, got ${body.count}`);
});

test('count equals the number of items the item list returns', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const first = await createItem(client, "count-test-1");
    const second = await createItem(client, "count-test-2");

    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });

    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'item list is an array');
    const ids = items.map((item) => item.id);
    assert.ok(ids.includes(first.id), `list holds the first created item ${first.id}`);
    assert.ok(ids.includes(second.id), `list holds the second created item ${second.id}`);

    const count = await getCount(client);
    assert.strictEqual(count, items.length, 'count equals the length of the item list');
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const before = await getCount(client);
    for (let i = 1; i <= 3; i++) {
        await createItem(client, "count-inc");
        assert.strictEqual(await getCount(client), before + i, `count after ${i} create(s)`);
    }
});

test('a refused item creation leaves the count unchanged', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const before = await getCount(client);
    const refusedBodies = ['{}', '{"name":""}', '{"name":"   "}', '{"name":5}'];
    for (const body of refusedBodies) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `error body for ${body}`);
    }
    assert.strictEqual(await getCount(client), before, 'count after the refused creates');
});

test('count is readable without signing in and with an invalid session cookie', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    const withBadCookie = await getCount(client, { "Cookie": "session=s%3Afoo.bar" });
    assert.strictEqual(withBadCookie, anonymous, 'same count with a tampered session cookie');
});
