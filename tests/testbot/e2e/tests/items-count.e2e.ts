// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items),
// then strengthened to check GET /api/items/count against the items list.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient): Promise<number> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET'
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    assert.match(String(response.responseHeaders['Content-Type']), /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the field count');
    assert.ok(Number.isInteger(body.count), `count is a JSON integer, got ${JSON.stringify(body.count)}`);
    return body.count;
}

async function getItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET'
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: itemsPostRequestBody,
        dataOverride: { name }
    });
    assert.strictEqual(response.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(response.responseBody);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

// Reads the list and the count at one moment: the list is read before and after the count,
// and the snapshot is taken only when both list reads agree, so a write by another client
// between the reads cannot make the comparison fail.
async function snapshot(client: SkyrampClient): Promise<{ count: number; items: Item[] }> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = await getItems(client);
        const count = await getCount(client);
        const after = await getItems(client);
        if (JSON.stringify(before) === JSON.stringify(after)) return { count, items: after };
    }
    throw new Error('items list kept changing while reading the count');
}

test('count equals the number of items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const { count, items } = await snapshot(client);
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('count is not one more than the items stored', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const created = await createItem(client, 'count-f1');
    const { count, items } = await snapshot(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === created.name), 'created item is listed');
    assert.notStrictEqual(count, items.length + 1, 'count is not list length + 1');
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('count rises by one after an item is created and matches the list', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    // Execute Request
    const c0 = await getCount(client);
    const created = await createItem(client, 'count-test');
    const c1 = await getCount(client);
    const items = await getItems(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === created.name), 'created item is listed');
    assert.strictEqual(c1, c0 + 1, 'count rose by exactly one');
    const { count, items: listed } = await snapshot(client);
    assert.strictEqual(count, listed.length, 'count after create equals GET /api/items length');
});

test('count is unchanged after refused creates', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const before = await snapshot(client);
    const refusedBodies = ['{}', '{"name": ""}', '{"name": "   "}', '{"name": 5}'];
    for (const body of refusedBodies) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body
        });
        assert.strictEqual(response.statusCode, 400, `POST /api/items ${body} status code`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `POST /api/items ${body} error`);
    }
    const after = await snapshot(client);
    assert.deepStrictEqual(after.items, before.items, 'no item was stored by a refused create');
    assert.strictEqual(after.count, before.count, 'count unchanged after refused creates');
});

test('count needs no sign-in and a signed-in caller gets the same count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');

    const login = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        formParams: { email, password }
    });
    assert.strictEqual(login.statusCode, 303, 'POST /login status code');
    assert.strictEqual(login.responseHeaders['Location'], '/items', 'signed in, redirected to /items');
    const session = login.cookies['session'];
    assert.ok(session, 'session cookie set');

    for (let attempt = 0; attempt < 5; attempt++) {
        const anonymous = await client.sendRequest({ url: URL_localhost, path: '/api/items/count', method: 'GET' });
        const signedIn = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items/count',
            method: 'GET',
            cookies: { session }
        });
        const anonymousAgain = await client.sendRequest({ url: URL_localhost, path: '/api/items/count', method: 'GET' });
        assert.strictEqual(anonymous.statusCode, 200, 'GET /api/items/count without a cookie status code');
        assert.strictEqual(signedIn.statusCode, 200, 'GET /api/items/count signed in status code');
        const a = JSON.parse(anonymous.responseBody);
        const b = JSON.parse(signedIn.responseBody);
        assert.ok(Number.isInteger(a.count), 'anonymous count is an integer');
        // Retry only when another client changed the items between the reads.
        if (anonymousAgain.responseBody !== anonymous.responseBody) continue;
        assert.deepStrictEqual(b, a, 'signed-in body equals anonymous body');
        return;
    }
    throw new Error('count kept changing while comparing anonymous and signed-in reads');
});
