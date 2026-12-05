// Started from a Skyramp v1.3.56 integration draft (GET /api/items, GET /api/items/count,
// POST /api/items, GET /api/items/count) and extended to the GET /api/items/count contract.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The tests compare the count with the list and with itself before and after a write,
// so they run one at a time within this file.
test.describe.configure({ mode: 'serial' });

async function getCount(client: SkyrampClient, extra: Record<string, unknown> = {}) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...extra,
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    const body = JSON.parse(response.responseBody);
    return { response, body, count: body.count };
}

async function listItems(client: SkyrampClient) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody);
}

function header(headers: { [name: string]: string } | undefined, name: string) {
    const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? headers![key] : undefined;
}

test('count answers 200 JSON equal to the number of items listed', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const { response, body } = await getCount(client);

    assert.match(header(response.responseHeaders, 'Content-Type') || '', /^application\/json/, 'content type');
    assert.deepStrictEqual(body, { count: items.length });
});

test('count is a non-negative integer number and the only key', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const { body } = await getCount(client);

    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number', `count should be a number, got ${JSON.stringify(body.count)}`);
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is non-negative');
});

test('count goes up by exactly one after an item is created', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const before = await getCount(client);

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
        headers: { "Content-Type": "application/json" },
        body: itemsPostRequestBody,
        dataOverride: { "name": name }
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);

    const after = await getCount(client);
    assert.strictEqual(after.count, before.count + 1, 'count after create');

    const items = await listItems(client);
    assert.ok(items.some((item: { id: number; name: string }) => item.id === created.id && item.name === name),
        'created item is listed');
    assert.strictEqual(items.length, after.count, 'count equals list length after create');

    // Reading the count has no side effect.
    const again = await getCount(client);
    assert.strictEqual(again.count, after.count, 'count read twice without a write');
});

test('refused creates leave the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    for (const body of ['{}', '{"name":"   "}']) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
        });
        assert.strictEqual(refused.statusCode, 400, `POST /api/items ${body} status code`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: 'name is required' });
    }

    const after = await getCount(client);
    assert.strictEqual(after.count, before.count, 'count after refused creates');
});

test('count is readable with and without a session', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    assert.strictEqual(typeof anonymous.count, 'number');

    const login = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            email: process.env.SKYRAMP_UI_USERNAME ?? '',
            password: process.env.SKYRAMP_UI_PASSWORD ?? '',
        }).toString(),
    });
    assert.strictEqual(login.statusCode, 303, 'POST /login status code');
    const session = login.cookies?.session;
    assert.ok(session, 'sign-in set a session cookie');

    const signedIn = await getCount(client, { cookies: { session } });
    assert.deepStrictEqual(signedIn.body, { count: anonymous.count });
});

test('query strings do not change the count', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const plain = await getCount(client);
    const filtered = await getCount(client, { queryParams: { name: "zzz", limit: "1" } });

    assert.deepStrictEqual(filtered.body, { count: plain.count });
});

test('item list still answers id-ordered items', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    // Make sure the list has at least two items to compare the order of.
    for (let i = 0; i < 2; i++) {
        const created = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: '{"name": "count-probe"}',
            dataOverride: { "name": uniqueSuffix("count-probe") }
        });
        assert.strictEqual(created.statusCode, 201, 'POST /api/items status code');
    }

    const items = await listItems(client);
    assert.ok(Array.isArray(items), 'list is an array');
    assert.ok(items.length >= 2, 'list holds the created items');
    for (const item of items) {
        assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name']);
    }
    const ids = items.map((item: { id: number }) => item.id);
    assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), 'ids ascending');
});
