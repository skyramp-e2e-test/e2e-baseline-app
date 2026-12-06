// Started from a Skyramp integration draft (Skyramp v1.3.56), then fixed and strengthened by hand.
// Checks GET /api/items/count: {"count": N}, N the number of stored items as a JSON integer, no sign-in.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a global number: run this file's tests one after another so they do not move it under each other.
test.describe.configure({ mode: 'serial' });

function header(response, name) {
    const key = Object.keys(response.responseHeaders || {}).find(k => k.toLowerCase() === name);
    const value = key === undefined ? undefined : response.responseHeaders[key];
    return Array.isArray(value) ? value.join(', ') : value;
}

async function getCount(client, path = "/api/items/count") {
    // Execute Request
    const response = await client.sendRequest({
        url: URL_localhost,
        path,
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(String(header(response, 'content-type')), /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key count');
    return body.count;
}

async function listItems(client) {
    // Execute Request
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

test('count equals the number of items GET /api/items lists', async () => {
    test.setTimeout(60000);
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const items = await listItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('count is a JSON integer, not a string', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const count = await getCount(client);
    assert.strictEqual(typeof count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(count), 'count is an integer');
    assert.ok(count >= 0, 'count is not negative');
});

test('creating items raises the count by one each', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countBefore = await getCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-1"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": uniqueSuffix("count-probe-1")}
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const firstItem = JSON.parse(itemsPostResponse.responseBody);
    assert.match(firstItem.name, /^count-probe-1/, 'created item name');

    assert.strictEqual(await getCount(client), countBefore + 1, 'count after one create');

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "count-probe-2"
    }`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        dataOverride: {"name": uniqueSuffix("count-probe-2")}
    });
    assert.strictEqual(itemsPost1Response.statusCode, 201, 'status code');
    const secondItem = JSON.parse(itemsPost1Response.responseBody);

    const countAfter = await getCount(client);
    assert.strictEqual(countAfter, countBefore + 2, 'count after two creates');

    const items = await listItems(client);
    assert.strictEqual(items.length, countAfter, 'count still equals GET /api/items length');
    const ids = items.map(i => i.id);
    assert.ok(ids.includes(firstItem.id) && ids.includes(secondItem.id), 'both created items are listed');
});

test('a refused create leaves the count as it was', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countBefore = await getCount(client);
    for (const body of ['{}', '{"name": ""}', '{"name": "   "}', '{"name": 123}']) {
        // Execute Request
        const response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `error for ${body}`);
    }
    assert.strictEqual(await getCount(client), countBefore, 'count unchanged after refused creates');
});

test('count answers without a session cookie', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    // Execute Request (no cookie, no auth header)
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code without sign-in');
    const body = JSON.parse(response.responseBody);
    assert.strictEqual(typeof body.count, 'number', 'count is a number');
    assert.strictEqual(body.count, (await listItems(client)).length, 'count equals GET /api/items length');
});

test('query parameters do not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const plain = await getCount(client);
    const withQuery = await getCount(client, "/api/items/count?limit=1&name=x");
    assert.strictEqual(withQuery, plain, 'same count with query parameters');
});
