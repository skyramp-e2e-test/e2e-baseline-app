// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: answers {"count": <integer>} equal to the number of items stored.
import assert from 'assert';
import { test, SkyrampClient, uniqueSuffix } from '@skyramp/skyramp';

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set: it must name the address or login these tests use`);
    return value;
}

// URL for test requests
const URL_localhost = requireEnv('SKYRAMP_TEST_SERVICE_URL_APP');

// The count is compared with the whole item list, so these steps must not interleave with each other.
test.describe.configure({ mode: 'serial' });

type Resp = { statusCode: number; responseBody?: string; responseHeaders?: Record<string, string>; cookies?: Record<string, string> };

function header(resp: Resp, name: string): string {
    const headers = resp.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function readCount(client: SkyrampClient, cookies?: Record<string, string>): Promise<number> {
    // Execute Request
    const countGetResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /application\/json/, 'content type');
    const body = JSON.parse(countGetResponse.responseBody || '');
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only the count key');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    // Execute Request
    const itemsGetResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody || '');
    assert.ok(Array.isArray(items), 'GET /api/items answers a list');
    return items;
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-1"
    }`;
    // Execute Request
    const itemsPostResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = JSON.parse(itemsPostResponse.responseBody || '');
    assert.strictEqual(created.name, name, 'created item has the name sent');
    return created;
}

test('count answers 200 with an integer equal to the number of listed items', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const items = await listItems(client);
    const count = await readCount(client);
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('count goes up by one for each item created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const before = await readCount(client);

    const first = await createItem(client, uniqueSuffix('count-probe'));
    assert.strictEqual(await readCount(client), before + 1, 'count after one create');
    let items = await listItems(client);
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first created item is listed');
    assert.strictEqual(await readCount(client), items.length, 'count equals list length after one create');

    const second = await createItem(client, uniqueSuffix('count-probe'));
    const after = await readCount(client);
    assert.strictEqual(after, before + 2, 'count after two creates');
    items = await listItems(client);
    assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second created item is listed');
    assert.strictEqual(after, items.length, 'count equals list length after two creates');
});

test('refused creates with a missing or blank name leave the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const before = await readCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;
    // Execute Request
    const itemsPost1Response: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPost1RequestBody,
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody || ''), { error: 'name is required' });

    // Request Body
    const itemsPost2RequestBody = `{
        "name": "   "
    }`;
    // Execute Request
    const itemsPost2Response: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPost2RequestBody,
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody || ''), { error: 'name is required' });

    assert.strictEqual(await readCount(client), before, 'count after refused creates');
});

test('count is readable without signing in and gives the same count when signed in', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const anonymous = await readCount(client);

    // Execute Request
    const loginResponse: Resp = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        formParams: { email: requireEnv('SKYRAMP_UI_USERNAME'), password: requireEnv('SKYRAMP_UI_PASSWORD') },
    });
    const session = loginResponse.cookies && loginResponse.cookies.session;
    assert.ok(session, `sign-in set a session cookie (status ${loginResponse.statusCode})`);

    const signedIn = await readCount(client, { session });
    assert.strictEqual(signedIn, anonymous, 'signed-in count equals anonymous count');
});

test('repeated reads give the same count and change nothing', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const itemsBefore = await listItems(client);
    const first = await readCount(client);
    const second = await readCount(client);
    const itemsAfter = await listItems(client);
    assert.strictEqual(second, first, 'two consecutive counts agree');
    assert.strictEqual(itemsAfter.length, itemsBefore.length, 'item list length unchanged');
    assert.strictEqual(first, itemsBefore.length, 'count equals list length');
});
