// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items),
// then extended to the GET /api/items/count contract: {"count": <integer>} equal to the items stored.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl } = require('@skyramp/skyramp');
const assert = require('assert');
const { randomUUID } = require('crypto');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The app has no route to delete an item, so items these tests create stay; their names start with "count-".

function header(response, name) {
    const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name);
    if (key === undefined) return '';
    const value = response.responseHeaders[key];
    return Array.isArray(value) ? value.join(',') : String(value);
}

async function getCount(client) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /application\/json/, 'content type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only "count"');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body.count;
}

async function listItems(client) {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

// Reads the list, the count, and the list again, until both lists agree (no other writer in between),
// so the count is compared with the list as it was at that moment.
async function countAndList(client) {
    for (let attempt = 0; ; attempt++) {
        const before = await listItems(client);
        const count = await getCount(client);
        const after = await listItems(client);
        if (before.length === after.length || attempt === 4) return { count, items: after };
    }
}

async function createItem(client, name) {
    // Request Body
    const itemsPostRequestBody = JSON.stringify({ name });
    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count answers 200 with an integer equal to the number of items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const name = `count-probe-${randomUUID()}`;
    const created = await createItem(client, name);

    const { count, items } = await countAndList(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === name), 'created item is listed');
    assert.strictEqual(count, items.length, 'count equals the number of items GET /api/items lists');
});

test('creating an item raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    const name = `count-inc-${randomUUID()}`;
    const created = await createItem(client, name);

    const c1 = await getCount(client);
    const items = await listItems(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === name), 'created item is listed');
    assert.strictEqual(c1, c0 + 1, 'count after create is count before + 1');
    assert.strictEqual(c1, items.length, 'count equals the number of items GET /api/items lists');
});

test('a refused create with a missing or blank name leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const itemsPostRequestBody of ['{}', '{"name":"   "}']) {
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPostRequestBody
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${itemsPostRequestBody}`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: 'name is required' },
            `error body for ${itemsPostRequestBody}`);
    }

    const c1 = await getCount(client);
    const items = await listItems(client);
    assert.strictEqual(c1, c0, 'count unchanged after refused creates');
    assert.strictEqual(c1, items.length, 'count equals the number of items GET /api/items lists');
});

test('count is the list length, not one more', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const name = `count-f1-${randomUUID()}`;
    const created = await createItem(client, name);

    const { count, items } = await countAndList(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === name), 'created item is listed');
    assert.notStrictEqual(count, items.length + 1, 'count is not the list length + 1');
    assert.strictEqual(count, items.length, 'count equals the list length');
});
