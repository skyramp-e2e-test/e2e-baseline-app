// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright
// --language javascript), then fixed and strengthened to the cases of GET /api/items/count.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// The cases compare the count with the item list, so they run one after another within this file.
test.describe.configure({ mode: 'serial' });

type Resp = { statusCode?: number; responseBody?: string; responseHeaders?: { [name: string]: string }; requestHeaders?: { [name: string]: string } };

function header(headers: { [name: string]: string } | undefined, name: string): string | undefined {
    if (!headers) return undefined;
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : String(headers[key]);
}

async function getItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET'
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody as string);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function getCount(client: SkyrampClient): Promise<{ response: Resp; body: unknown; count: number }> {
    const countGetResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET'
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    const body = JSON.parse(countGetResponse.responseBody as string);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'count body has exactly the key count');
    assert.strictEqual(typeof body.count, 'number', `count is a JSON number, got ${JSON.stringify(body.count)}`);
    assert.ok(Number.isInteger(body.count) && body.count >= 0, `count is a non-negative integer, got ${body.count}`);
    return { response: countGetResponse, body, count: body.count };
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    // Execute Request
    const itemsPostResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody as string);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count answers 200 with the number of stored items as a JSON integer, without signing in', async () => {
    test.setTimeout(30000);
    // Invocation of Skyramp Client (no session cookie is sent)
    const client = new SkyrampClient();

    const items = await getItems(client);
    const { response, count } = await getCount(client);

    assert.strictEqual(header(response.requestHeaders, 'cookie'), undefined, 'the count request carries no session cookie');
    assert.match(header(response.responseHeaders, 'content-type') ?? '', /^application\/json/, 'Content-Type');
    assert.strictEqual(count, items.length, 'count equals the length of GET /api/items');
});

test('creating an item raises the count by exactly one', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = (await getCount(client)).count;

    const first = await createItem(client, uniqueSuffix('count-probe-1'));
    const c1 = (await getCount(client)).count;
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const second = await createItem(client, uniqueSuffix('count-probe-2'));
    const c2 = (await getCount(client)).count;
    assert.strictEqual(c2, c0 + 2, 'count after two creates');

    const items = await getItems(client);
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first created item is listed');
    assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second created item is listed');
    assert.strictEqual(c2, items.length, 'count equals the length of GET /api/items');
});

test('a rejected create leaves the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = (await getCount(client)).count;

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "   "
    }`;
    // Execute Request
    const itemsPost1Response: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPost1RequestBody
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'blank name status code');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody as string), { error: 'name is required' });

    const itemsPost2Response: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: '{}'
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, 'missing name status code');
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody as string), { error: 'name is required' });

    const c1 = (await getCount(client)).count;
    assert.strictEqual(c1, c0, 'count after two rejected creates');
});
