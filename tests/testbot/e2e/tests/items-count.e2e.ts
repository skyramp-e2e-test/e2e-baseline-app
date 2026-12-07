// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
// Checks GET /api/items/count against the items GET /api/items lists, and that GET /api/items still works beside it.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient): Promise<number> {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'count body holds only "count"');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    return body.count;
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    // Execute Request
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

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": uniqueSuffix(base)}
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    return JSON.parse(itemsPostResponse.responseBody);
}

test('count equals the number of items GET /api/items lists', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    await createItem(client, "count-a");
    const items = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, items.length, `count ${count} should equal the ${items.length} items stored`);
});

test('creating an item raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await getCount(client);
    const created = await createItem(client, "count-b");
    const after = await getCount(client);
    const items = await listItems(client);

    assert.ok(items.some((i) => i.id === created.id), 'created item is listed');
    assert.strictEqual(after, before + 1, 'count rises by exactly one');
    assert.strictEqual(after, items.length, `count ${after} should equal the ${items.length} items stored`);
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    for (const requestBody of ['{}', '{"name": "   "}']) {
        // Execute Request
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: requestBody
        });
        assert.strictEqual(refused.statusCode, 400, `status code for ${requestBody}`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: 'name is required' }, `error body for ${requestBody}`);
    }

    const after = await getCount(client);
    const items = await listItems(client);

    assert.strictEqual(after, before, 'count is unchanged after refused creates');
    assert.strictEqual(after, items.length, `count ${after} should equal the ${items.length} items stored`);
});

test('reading the count twice gives the same value and changes nothing', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const listBefore = await listItems(client);
    const first = await getCount(client);
    const second = await getCount(client);
    const listAfter = await listItems(client);

    assert.strictEqual(second, first, 'two reads give the same count');
    assert.strictEqual(listAfter.length, listBefore.length, 'reading the count does not change the items');
});

test('GET /api/items still lists created items with id, name and created_at in id order', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const created = await createItem(client, "list");
    assert.ok(Number.isInteger(created.id), 'created item has an integer id');
    assert.ok(created.name.startsWith('list'), `created name is the one sent, got ${created.name}`);

    const items = await listItems(client);
    const listed = items.find((i) => i.id === created.id);
    assert.ok(listed, `item ${created.id} is listed`);
    assert.deepStrictEqual(listed, created, 'listed item matches the created one');
    for (const item of items) {
        assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name'], 'item fields');
    }
    const ids = items.map((i) => i.id);
    assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), 'items ascend by id');
});
