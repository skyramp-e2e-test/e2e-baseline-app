// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of stored items as {"count": <integer>}, readable without signing in.

import assert from 'assert';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Client = InstanceType<typeof SkyrampClient>;

async function listItems(client: Client): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function readCount(client: Client): Promise<{ statusCode: number; headers: Record<string, string>; body: any }> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    return {
        statusCode: countGetResponse.statusCode,
        headers: countGetResponse.responseHeaders || {},
        body: JSON.parse(countGetResponse.responseBody),
    };
}

async function currentCount(client: Client): Promise<number> {
    const count = await readCount(client);
    assert.strictEqual(count.statusCode, 200, 'GET /api/items/count status code');
    assert.strictEqual(typeof count.body.count, 'number', 'count is a number');
    return count.body.count;
}

function header(headers: Record<string, string>, name: string): string {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? String(headers[key]) : '';
}

test.describe('GET /api/items/count', () => {
    test('answers a zero count when no items are stored, else the number listed', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const items = await listItems(client);
        const count = await readCount(client);

        assert.strictEqual(count.statusCode, 200, 'status code');
        assert.strictEqual(typeof count.body.count, 'number', 'count is a number, not a string');
        if (items.length === 0) {
            assert.deepStrictEqual(count.body, { count: 0 });
        } else {
            assert.deepStrictEqual(count.body, { count: items.length });
        }
    });

    test('returns only an integer count equal to the length of GET /api/items, as JSON', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const items = await listItems(client);
        const count = await readCount(client);

        assert.strictEqual(count.statusCode, 200, 'status code');
        assert.match(header(count.headers, 'content-type'), /^application\/json/, 'Content-Type');
        assert.deepStrictEqual(Object.keys(count.body), ['count'], 'body has exactly the key count');
        assert.strictEqual(typeof count.body.count, 'number', 'count is a number');
        assert.ok(Number.isInteger(count.body.count), 'count is an integer');
        assert.strictEqual(count.body.count, items.length, 'count equals the number of listed items');
    });

    test('rises by exactly one for each item created through POST /api/items', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const c0 = await currentCount(client);

        const createdNames: string[] = [];
        for (const [i, base] of ['count-test-a', 'count-test-b', 'count-test-c'].entries()) {
            const name = uniqueSuffix(base);
            // Request Body
            const itemsPostRequestBody = JSON.stringify({ name: base });
            const itemsPostResponse = await client.sendRequest({
                url: URL_localhost,
                path: '/api/items',
                method: 'POST',
                body: itemsPostRequestBody,
                dataOverride: { name },
            });
            assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
            assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name, 'created item name');
            createdNames.push(name);

            assert.strictEqual(await currentCount(client), c0 + i + 1, `count after create ${i + 1}`);
        }

        const countAfter = await currentCount(client);
        assert.strictEqual(countAfter, c0 + 3, 'count after three creates');
        const items = await listItems(client);
        assert.strictEqual(countAfter, items.length, 'count still equals the listed items');
        for (const name of createdNames) {
            assert.ok(items.some((item) => item.name === name), `created item ${name} is listed`);
        }
    });

    test('does not change when POST /api/items refuses a missing or blank name', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();
        const c0 = await currentCount(client);

        // Request Body
        const itemsPost3RequestBody = `{}`;
        const itemsPost3Response = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: itemsPost3RequestBody,
        });
        assert.strictEqual(itemsPost3Response.statusCode, 400, 'missing name status code');
        assert.deepStrictEqual(JSON.parse(itemsPost3Response.responseBody), { error: 'name is required' });

        // Request Body
        const itemsPost4RequestBody = `{
        "name": "   "
    }`;
        const itemsPost4Response = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: itemsPost4RequestBody,
        });
        assert.strictEqual(itemsPost4Response.statusCode, 400, 'blank name status code');
        assert.deepStrictEqual(JSON.parse(itemsPost4Response.responseBody), { error: 'name is required' });

        assert.strictEqual(await currentCount(client), c0, 'count unchanged after refused creates');
    });
});
