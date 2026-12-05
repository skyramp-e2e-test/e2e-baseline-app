// Started from a Skyramp integration draft (skyramp generate integration rest, playwright/javascript).
// GET /api/items/count answers the number of items stored, as JSON {"count": <integer>}.
// The cases compare the count with the whole item list, so they run one after another.
const { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

test.describe.configure({ mode: 'serial' });

function header(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? String(headers[key]) : '';
}

async function getCount(client) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    return body.count;
}

async function getItems(client) {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function createItem(client, base) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": name}
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(getValue(itemsPostResponse, "name"), name);
    return name;
}

test('count answers an integer equal to the number of listed items', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const name = await createItem(client, "count-a");

    const items = await getItems(client);
    assert.ok(items.some((i) => i.name === name), 'created item is listed');
    const count = await getCount(client);
    assert.strictEqual(count, items.length);
});

test('count goes up by exactly one for each item created', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    await createItem(client, "count-b");
    assert.strictEqual(await getCount(client), c0 + 1);

    await createItem(client, "count-b");
    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2);
    assert.strictEqual((await getItems(client)).length, c2);
});

test('refused item creations leave the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const body of ['{}', '{"name":""}', '{"name":"   "}', '{"name":123}']) {
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: body
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: 'name is required' }, `body for ${body}`);
    }

    assert.strictEqual(await getCount(client), c0);
});

test('count is readable without a session cookie, like the item list', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    // No cookie or auth header is sent on either request.
    const items = await getItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length);
});

test('query parameters do not change the count', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const c = await getCount(client);

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        queryParams: { limit: "1", name: "zzz" }
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.deepStrictEqual(JSON.parse(countGetResponse.responseBody), { count: c });
});
