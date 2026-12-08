// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest
// --framework playwright --language javascript), then fixed and strengthened by hand.
//
// GET /api/items/count: answers {"count": <integer>} with the number of items stored.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// The count is a whole-table figure: tests in this file create items and compare counts,
// so they run one at a time.
test.describe.configure({ mode: 'serial' });

type SkyrampResponse = {
    statusCode: number;
    responseBody: string;
    responseHeaders: { [name: string]: string };
    cookies?: { [name: string]: string };
};

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
}

function header(response: SkyrampResponse, name: string): string | undefined {
    const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : response.responseHeaders[key];
}

async function getCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
    const countGetResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    })) as unknown as SkyrampResponse;
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    })) as unknown as SkyrampResponse;
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const itemsPostResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name },
    })) as unknown as SkyrampResponse;
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test('count answers 200 with an integer equal to the number of items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await listItems(client);

    const countGetResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    })) as unknown as SkyrampResponse;

    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type') || '', /^application\/json/, 'content type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only the count field');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.strictEqual(body.count, items.length, 'count equals the length of GET /api/items');
});

test('creating an item raises the count by exactly one, and each further item by one more', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    const first = await createItem(client, uniqueSuffix('count-probe'));
    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const items = await listItems(client);
    assert.strictEqual(items.length, c1, 'count still equals the length of GET /api/items');
    assert.ok(items.some((item) => item.id === first.id && item.name === first.name), 'created item is listed');

    await createItem(client, uniqueSuffix('count-probe'));
    await createItem(client, uniqueSuffix('count-probe'));
    const c3 = await getCount(client);
    assert.strictEqual(c3, c0 + 3, 'count after three creates');
});

test('a refused create (blank or missing name) leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "   "
    }`;
    const itemsPost1Response = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPost1RequestBody,
    })) as unknown as SkyrampResponse;
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' });

    const itemsPost2Response = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: '{}',
    })) as unknown as SkyrampResponse;
    assert.strictEqual(itemsPost2Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: 'name is required' });

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, 'count unchanged after refused creates');
});

test('count is readable without signing in, the same as with a signed-in session', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymousResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    })) as unknown as SkyrampResponse;
    assert.strictEqual(anonymousResponse.statusCode, 200, 'status code without a session');
    const anonymousBody = JSON.parse(anonymousResponse.responseBody);
    assert.deepStrictEqual(Object.keys(anonymousBody), ['count']);
    assert.ok(Number.isInteger(anonymousBody.count), 'count is an integer');

    const loginResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        formParams: { email: requireEnv('SKYRAMP_UI_USERNAME'), password: requireEnv('SKYRAMP_UI_PASSWORD') },
    })) as unknown as SkyrampResponse;
    assert.strictEqual(loginResponse.statusCode, 303, 'login redirects');
    assert.strictEqual(header(loginResponse, 'location'), '/items', 'login succeeded');
    const session = loginResponse.cookies?.session;
    assert.ok(session, 'login sets the session cookie');
    const cookies = { session: session as string };

    const meResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/me',
        method: 'GET',
        cookies,
    })) as unknown as SkyrampResponse;
    assert.strictEqual(meResponse.statusCode, 200, 'session cookie is accepted');

    const signedInResponse = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        cookies,
    })) as unknown as SkyrampResponse;
    assert.strictEqual(signedInResponse.statusCode, 200, 'status code with a session');
    const signedInBody = JSON.parse(signedInResponse.responseBody);
    assert.deepStrictEqual(signedInBody, { count: anonymousBody.count }, 'same count with and without a session');
});
