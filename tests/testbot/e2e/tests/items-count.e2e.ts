// Started from a Skyramp v1.3.56 integration draft (GET /api/items, GET /api/items/count,
// POST /api/items, GET /api/items/count), then extended to check GET /api/items/count against the list.
//
// Items cannot be deleted through the API (there is no DELETE route), so the items these tests
// create stay in the app; their names start with "count-probe-".
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Resp = { statusCode?: number; responseHeaders?: { [name: string]: string }; responseBody?: string };

function header(resp: Resp, name: string): string {
    const headers = resp.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const list = JSON.parse(itemsGetResponse.responseBody || 'null');
    assert.ok(Array.isArray(list), 'GET /api/items returns an array');
    return list;
}

async function getCount(client: SkyrampClient, headers?: { [name: string]: string }): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(headers ? { headers } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    assert.match(header(countGetResponse, 'content-type'), /application\/json/, 'GET /api/items/count content type');
    const body = JSON.parse(countGetResponse.responseBody || 'null');
    assert.ok(body !== null && typeof body === 'object' && 'count' in body, 'body has a count field');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    return body.count;
}

async function createItem(client: SkyrampClient, name: string) {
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
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody || 'null');
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count equals the number of items GET /api/items lists, without signing in', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const list = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, list.length, `count ${count} should equal the ${list.length} listed items`);
});

test('creating an item raises the count by exactly one and it still matches the list', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const name = uniqueSuffix("count-probe-1");
    await createItem(client, name);
    const c1 = await getCount(client);
    const list = await listItems(client);

    assert.ok(list.some((item) => item.name === name), `created item ${name} is listed`);
    assert.strictEqual(c1, c0 + 1, 'count rises by exactly one after a create');
    assert.strictEqual(c1, list.length, `count ${c1} should equal the ${list.length} listed items`);
});

test('a create refused with 400 leaves the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const rejectedPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{"name": "   "}`
    });
    assert.strictEqual(rejectedPostResponse.statusCode, 400, 'blank name is refused');
    assert.deepStrictEqual(JSON.parse(rejectedPostResponse.responseBody || 'null'), { error: 'name is required' });
    const c1 = await getCount(client);
    const list = await listItems(client);

    assert.strictEqual(c1, c0, 'count unchanged after a refused create');
    assert.strictEqual(c1, list.length, `count ${c1} should equal the ${list.length} listed items`);
});

test('count is readable with no session and with a tampered session cookie', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    const tampered = await getCount(client, { Cookie: 'session=s%3Abogus.bad' });

    assert.strictEqual(tampered, anonymous, 'same count with and without a cookie');
});

test('count is not one more than the stored items, before and after three creates', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    // On a fresh database the list is [] and the count must be 0.
    const before = await listItems(client);
    const countBefore = await getCount(client);
    assert.strictEqual(countBefore, before.length, `count ${countBefore} should equal the ${before.length} listed items`);

    const names = [uniqueSuffix("count-probe-a"), uniqueSuffix("count-probe-b"), uniqueSuffix("count-probe-c")];
    for (const name of names) {
        await createItem(client, name);
    }

    const after = await listItems(client);
    const countAfter = await getCount(client);
    for (const name of names) {
        assert.ok(after.some((item) => item.name === name), `created item ${name} is listed`);
    }
    assert.strictEqual(countAfter, after.length, `count ${countAfter} should equal the ${after.length} listed items`);
});
