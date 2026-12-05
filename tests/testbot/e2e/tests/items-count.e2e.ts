// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count against the items GET /api/items lists.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type SkyrampResponse = {
    statusCode?: number;
    responseHeaders?: { [headerName: string]: string };
    responseBody?: string;
};

async function getCount(client: SkyrampClient, headers?: { [headerName: string]: string }): Promise<SkyrampResponse> {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(headers ? { headers } : {}),
    });
}

async function getItems(client: SkyrampClient, headers?: { [headerName: string]: string }): Promise<SkyrampResponse> {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        ...(headers ? { headers } : {}),
    });
}

function contentType(response: SkyrampResponse): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((name) => name.toLowerCase() === 'content-type');
    return key ? String(headers[key]) : '';
}

function countOf(response: SkyrampResponse): number {
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    assert.match(contentType(response), /application\/json/, 'GET /api/items/count content type');
    const body = JSON.parse(response.responseBody || '');
    assert.deepStrictEqual(Object.keys(body), ['count'], 'GET /api/items/count body has only the key count');
    return body.count;
}

function itemsOf(response: SkyrampResponse): Array<{ id: number; name: string }> {
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const body = JSON.parse(response.responseBody || '');
    assert.ok(Array.isArray(body), 'GET /api/items returns an array');
    return body;
}

// Reads count and list with no write in between: count, list, count again, and uses the snapshot
// only when both counts agree, so an item another run adds meanwhile cannot make the check pass or fail.
async function stableCountAndList(client: SkyrampClient): Promise<{ count: number; items: Array<{ id: number; name: string }> }> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = countOf(await getCount(client));
        const items = itemsOf(await getItems(client));
        const after = countOf(await getCount(client));
        if (before === after) return { count: after, items };
    }
    throw new Error('items kept changing while reading GET /api/items/count and GET /api/items');
}

test.describe('GET /api/items/count', () => {
    test('count equals the number of items GET /api/items lists', async () => {
        test.setTimeout(30000);
        // Invocation of Skyramp Client
        const client = new SkyrampClient();
        const { count, items } = await stableCountAndList(client);
        assert.strictEqual(count, items.length, 'count equals the length of GET /api/items');
    });

    test('count is a non-negative JSON integer', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const response = await getCount(client);
        const count = countOf(response);
        assert.strictEqual(typeof count, 'number', 'count is a JSON number, not a string');
        assert.ok(Number.isInteger(count), 'count is an integer');
        assert.ok(count >= 0, 'count is not negative');
    });

    test('count is 0 when no items are stored', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const items = itemsOf(await getItems(client));
        // The app has no route to delete items, so an empty table exists only on a freshly started app.
        test.skip(items.length !== 0, 'items table is not empty: this check needs a freshly started app');
        const count = countOf(await getCount(client));
        assert.strictEqual(count, 0, 'count of an empty items table');
    });

    test('creating an item raises the count by exactly one', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const c0 = countOf(await getCount(client));

        // Request Body
        const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
        const name = uniqueSuffix("count-probe");

        // Execute Request
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPostRequestBody,
            dataOverride: { "name": name }
        });
        assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
        const created = JSON.parse(itemsPostResponse.responseBody || '');
        assert.strictEqual(created.name, name, 'created item has the name sent');

        const c1 = countOf(await getCount(client));
        const items = itemsOf(await getItems(client));
        assert.strictEqual(c1, c0 + 1, 'count after the create is the previous count plus one');
        assert.ok(items.some((item) => item.id === created.id && item.name === name), 'GET /api/items lists the new item');
        assert.strictEqual(c1, items.length, 'count after the create equals the length of GET /api/items');
    });

    test('a refused create leaves the count unchanged', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const c0 = countOf(await getCount(client));

        // Request Body
        const itemsPost1RequestBody = `{}`;
        const itemsPost1Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody
        });
        assert.strictEqual(itemsPost1Response.statusCode, 400, 'POST /api/items {} status code');
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody || ''), { error: 'name is required' });

        // Request Body
        const itemsPost2RequestBody = `{
        "name": "   "
    }`;
        const itemsPost2Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost2RequestBody
        });
        assert.strictEqual(itemsPost2Response.statusCode, 400, 'POST /api/items blank name status code');
        assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody || ''), { error: 'name is required' });

        const c1 = countOf(await getCount(client));
        assert.strictEqual(c1, c0, 'count after two refused creates equals the count before');
    });

    test('count is readable without signing in, like GET /api/items', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const noCookie = await getCount(client);
        assert.strictEqual(typeof countOf(noCookie), 'number', 'count without a session cookie');

        const tampered = { Cookie: 'session=s:x.bad' };
        const listTampered = await getItems(client, tampered);
        assert.strictEqual(listTampered.statusCode, 200, 'GET /api/items with a tampered cookie');
        const countTampered = await getCount(client, tampered);
        assert.strictEqual(typeof countOf(countTampered), 'number', 'count with a tampered session cookie');
    });
});
