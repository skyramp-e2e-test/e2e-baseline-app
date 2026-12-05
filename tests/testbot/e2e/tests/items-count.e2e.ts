// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of items stored, as JSON {"count": <integer>}.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type ItemsResponse = { statusCode: number; responseBody: string; responseHeaders: Record<string, string> };

async function getCount(client: SkyrampClient): Promise<number> {
    const countGetResponse: ItemsResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    return JSON.parse(countGetResponse.responseBody).count;
}

async function getListLength(client: SkyrampClient): Promise<number> {
    const itemsGetResponse: ItemsResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items.length;
}

// The database is shared: read the list, the count, then the list again, and keep the
// reading only when the list did not change around the count.
async function countAndListLength(client: SkyrampClient): Promise<{ count: number; length: number }> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = await getListLength(client);
        const count = await getCount(client);
        const after = await getListLength(client);
        if (before === after) return { count, length: after };
    }
    throw new Error('items list kept changing while the count was read');
}

async function createItem(client: SkyrampClient, name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;
    const itemsPostResponse: ItemsResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test.describe('GET /api/items/count', () => {
    test('count equals the number of items GET /api/items lists', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const { count, length } = await countAndListLength(client);
        assert.strictEqual(count, length, `count ${count} should equal the ${length} items listed`);
    });

    test('count rises by exactly one after a create and stays the same after a refused create', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const countBefore = await getCount(client);

        await createItem(client, uniqueSuffix('count-test-1'));

        const countAfterCreate = await getCount(client);
        assert.strictEqual(countAfterCreate, countBefore + 1, 'count after a create');
        const listAfterCreate = await countAndListLength(client);
        assert.strictEqual(listAfterCreate.count, listAfterCreate.length, 'count after a create equals the list length');

        // Request Body
        const itemsPost1RequestBody = `{
        "name": "  "
    }`;

        // Execute Request
        const itemsPost1Response: ItemsResponse = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: itemsPost1RequestBody,
        });
        assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code');
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' });

        const countAfterRefused = await getCount(client);
        assert.strictEqual(countAfterRefused, listAfterCreate.count, 'count after a refused create');
    });

    test('answers 200 with a JSON object holding only an integer count, without sign-in', async () => {
        test.setTimeout(60000);
        // No session cookie is sent.
        const client = new SkyrampClient();

        // Execute Request
        const countGetResponse: ItemsResponse = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items/count',
            method: 'GET',
        });

        assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
        const contentType = Object.entries(countGetResponse.responseHeaders)
            .find(([name]) => name.toLowerCase() === 'content-type')?.[1];
        assert.match(String(contentType), /^application\/json/);
        const body = JSON.parse(countGetResponse.responseBody);
        assert.deepStrictEqual(Object.keys(body), ['count']);
        assert.strictEqual(typeof body.count, 'number');
        assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
        assert.ok(body.count >= 0, `count ${body.count} is not negative`);
    });

    test('count is not one more than the items stored', async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        await createItem(client, uniqueSuffix('count-f1'));

        const { count, length } = await countAndListLength(client);
        assert.strictEqual(count, length, `count ${count} should equal the ${length} items listed, not ${length + 1}`);
    });
});
