// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// GET /api/items/count: the number of items stored, as JSON {"count": <integer>}, readable without signing in like GET /api/items.
//
// The app has no route to delete items, so the items these tests create (named "count-test-<unique>") stay in the app.
// Other tests may create items at the same time, so each comparison of the count with the list is made between two
// reads of the list that agree, i.e. with no write in between.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

async function getItems(client: SkyrampClient): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function getCount(client: SkyrampClient): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    assert.match(String(countGetResponse.responseHeaders['Content-Type']), /^application\/json/, 'content-type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only the key "count"');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    return body.count;
}

// Reads the list, the count, then the list again, until both list reads agree (no write landed in between).
async function readCountWithList(client: SkyrampClient): Promise<{ count: number; items: Item[] }> {
    for (let attempt = 0; attempt < 10; attempt++) {
        const before = await getItems(client);
        const count = await getCount(client);
        const after = await getItems(client);
        if (JSON.stringify(before) === JSON.stringify(after)) return { count, items: after };
    }
    throw new Error('GET /api/items kept changing between reads; could not take a stable reading');
}

async function createItem(client: SkyrampClient): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": uniqueSuffix("count-test")}
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    return JSON.parse(itemsPostResponse.responseBody);
}

test('count equals the number of items GET /api/items returns', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const { count, items } = await readCountWithList(client);

    assert.strictEqual(count, items.length, 'count equals the length of GET /api/items');
});

test('count goes up by exactly one after an item is created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const created = await createItem(client);
    const c1 = await getCount(client);
    const items = await getItems(client);

    assert.ok(items.some((item) => item.id === created.id && item.name === created.name), 'created item is listed');
    assert.strictEqual(c1, c0 + 1, 'count goes up by exactly one');
    const { count, items: listed } = await readCountWithList(client);
    assert.strictEqual(count, listed.length, 'count still equals the length of GET /api/items');
});

test('refused creates leave the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody
    });

    assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code for a missing name');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' });

    // Request Body
    const itemsPost2RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody
    });

    assert.strictEqual(itemsPost2Response.statusCode, 400, 'status code for a blank name');
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: 'name is required' });

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, 'count is unchanged by refused creates');
});

test('count is readable without signing in and the same on repeated reads', async () => {
    test.setTimeout(60000);
    // A fresh client sends no session cookie.
    const client = new SkyrampClient();

    const first = await getCount(client);
    const second = await getCount(client);

    assert.ok(first >= 0, `count is not negative, got ${first}`);
    assert.strictEqual(second, first, 'a second read gives the same count');
});

test('count is never one more than the items stored, before and after a create', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readCountWithList(client);
    assert.strictEqual(before.count, before.items.length, 'count equals the list length before the create');

    await createItem(client);

    const after = await readCountWithList(client);
    assert.strictEqual(after.count, after.items.length, 'count equals the list length after the create');
});
