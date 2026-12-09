// Started from a Skyramp integration draft (Skyramp v1.3.56), then fixed and extended to the
// GET /api/items/count cases.

// Import of required libraries
const { test, SkyrampClient, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests: only from its variable, so the package never tests the wrong place.
const URL_localhost = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
if (!URL_localhost) {
    throw new Error('SKYRAMP_TEST_SERVICE_URL_APP is not set: it must hold the app address');
}

// These tests read a count shared by the whole app: run them one at a time.
test.describe.configure({ mode: 'serial' });

const client = new SkyrampClient();

async function readCount(options: { cookies?: { [name: string]: string }; queryParams?: { [name: string]: string } } = {}) {
    // Execute Request
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...options,
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    return { response, body: JSON.parse(response.responseBody) };
}

async function listItems() {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    return JSON.parse(response.responseBody) as Array<{ id: number; name: string }>;
}

async function createItem(name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(response.statusCode, 201, 'status code');
    const created = JSON.parse(response.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test('count answers 200 with a JSON body holding only an integer count', async () => {
    test.setTimeout(30000);
    const { response, body } = await readCount();
    const contentType = Object.entries(response.responseHeaders || {})
        .find(([k]) => k.toLowerCase() === 'content-type')?.[1];
    assert.match(String(contentType), /^application\/json/, 'content type');
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
});

test('count matches the item list and goes up by exactly one per created item', async () => {
    test.setTimeout(60000);
    const before = await listItems();
    const c0 = (await readCount()).body.count;
    assert.strictEqual(c0, before.length, 'count equals list length before creating');

    const first = await createItem(uniqueSuffix('count-probe'));
    const c1 = (await readCount()).body.count;
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const second = await createItem(uniqueSuffix('count-probe'));
    const c2 = (await readCount()).body.count;
    assert.strictEqual(c2, c0 + 2, 'count after two creates');

    const items = await listItems();
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first item listed');
    assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second item listed');
    assert.strictEqual(c2, items.length, 'count equals list length');
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const c0 = (await readCount()).body.count;
    const refused = ['{}', '{"name":""}', '{"name":"   "}', '{"name":123}', '{"name":null}', '{"name":["a"]}'];
    for (const body of refused) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `error for ${body}`);
        assert.strictEqual((await readCount()).body.count, c0, `count after ${body}`);
    }
});

test('count answers the same with and without a signed-in session', async () => {
    test.setTimeout(30000);
    const anonymous = (await readCount()).body;

    const login = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        formParams: { email: 'test@example.com', password: 'password123' },
    });
    const session = login.cookies?.session;
    assert.ok(session, `session cookie set by sign-in (status ${login.statusCode})`);

    const signedIn = (await readCount({ cookies: { session } })).body;
    assert.deepStrictEqual(signedIn, anonymous);
});

test('query parameters do not change the count', async () => {
    test.setTimeout(30000);
    const plain = (await readCount()).body;
    const withQuery = (await readCount({ queryParams: { limit: '1', name: 'x' } })).body;
    assert.deepStrictEqual(withQuery, plain);
});

test('POST to the count path is not handled and creates nothing', async () => {
    test.setTimeout(30000);
    const c0 = (await readCount()).body.count;
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"name":"x"}',
    });
    assert.strictEqual(response.statusCode, 404, 'status code');
    assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'Not found' });
    assert.strictEqual((await readCount()).body.count, c0, 'count unchanged');
});
