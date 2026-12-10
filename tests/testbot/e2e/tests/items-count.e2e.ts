// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// GET /api/items/count: the number of stored items, as {"count": N} with N a JSON integer.

// Import of required libraries
const { test, SkyrampClient, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests: read only from its variable, so the package never quietly tests another address.
const URL_app = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
if (!URL_app) {
    throw new Error('SKYRAMP_TEST_SERVICE_URL_APP is not set: it must hold the address of the app under test');
}

// These tests read a count of the whole items table, so they run one after another.
test.describe.configure({ mode: 'serial' });

function headerValue(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? undefined : headers[key];
    return Array.isArray(value) ? value.join(', ') : value;
}

async function listItems(client) {
    const response = await client.sendRequest({
        url: URL_app,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function readCount(client) {
    const response = await client.sendRequest({
        url: URL_app,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    assert.match(String(headerValue(response, 'content-type')), /^application\/json\b/, 'GET /api/items/count content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'GET /api/items/count body has only the key "count"');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${body.count}`);
    return body.count;
}

async function createItem(client, baseName) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${baseName}"
    }`;
    const name = uniqueSuffix(baseName);

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_app,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": name }
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, `POST /api/items ${name} status code`);
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item keeps the name sent');
    return created;
}

test('count matches the number of items listed and is a JSON integer', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const items = await listItems(client);
    const count = await readCount(client);

    assert.deepStrictEqual({ count }, { count: items.length }, 'count equals the length of GET /api/items');
});

test('count goes up by one for each created item', async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();

    const before = await readCount(client);

    const first = await createItem(client, "count-test-a");
    assert.strictEqual(await readCount(client), before + 1, 'count after one create');

    const second = await createItem(client, "count-test-b");
    const third = await createItem(client, "count-test-c");
    const after = await readCount(client);
    assert.strictEqual(after, before + 3, 'count after three creates');

    const items = await listItems(client);
    assert.strictEqual(after, items.length, 'count equals the length of GET /api/items after the creates');
    const listedIds = items.map((item) => item.id);
    for (const created of [first, second, third]) {
        assert.ok(listedIds.includes(created.id), `created item ${created.name} is listed`);
    }
});

test('count is unchanged by a refused create', async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();

    const before = await readCount(client);

    const refusedBodies = [`{}`, `{"name":""}`, `{"name":"   "}`, `{"name":123}`, `{"name":null}`];
    for (const itemsPostRequestBody of refusedBodies) {
        // Execute Request
        const itemsPostResponse = await client.sendRequest({
            url: URL_app,
            path: "/api/items",
            method: "POST",
            body: itemsPostRequestBody
        });

        assert.strictEqual(itemsPostResponse.statusCode, 400, `POST /api/items ${itemsPostRequestBody} status code`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: "name is required" },
            `POST /api/items ${itemsPostRequestBody} error body`);
    }

    assert.strictEqual(await readCount(client), before, 'count after the refused creates');
});
