// Contract tests of GET /api/items/count. Started from a Skyramp integration draft
// (Skyramp v1.3.56); the requests are Skyramp's, the assertions follow the requirement.
const { test, SkyrampClient, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

function requireEnv(name) {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set: it must give the address or login these tests use`);
    return value;
}

// URL for test requests
const URL_localhost = requireEnv('SKYRAMP_TEST_SERVICE_URL_APP');

// The count is compared with the whole item list, so these tests must not write between each other's reads.
test.describe.configure({ mode: 'serial' });

async function listItems(client, cookies) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function getCount(client, cookies) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    assert.match(response.responseHeaders['Content-Type'], /^application\/json/, 'Content-Type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${body.count}`);
    return body.count;
}

async function createItem(client, name) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: `{
        "name": "count-test-1"
    }`,
        dataOverride: { name },
    });
    assert.strictEqual(response.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(response.responseBody);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count equals the number of items GET /api/items lists, as a JSON integer', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('creating an item raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    const first = await createItem(client, uniqueSuffix('count-test-1'));
    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const second = await createItem(client, uniqueSuffix('count-test-2'));
    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2, 'count after two creates');

    const items = await listItems(client);
    assert.strictEqual(c2, items.length, 'count equals GET /api/items length');
    const ids = items.map((item) => item.id);
    assert.ok(ids.includes(first.id) && ids.includes(second.id), 'both created items are listed');
});

test('a refused item creation leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    for (const requestBody of ['{}', '{"name": "   "}']) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: requestBody,
        });
        assert.strictEqual(response.statusCode, 400, `POST /api/items ${requestBody} status code`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, 'error body');
    }

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, 'count after refused creates');
});

test('count is readable without signing in, and the same when signed in', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);

    const login = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        formParams: { email: requireEnv('SKYRAMP_UI_USERNAME'), password: requireEnv('SKYRAMP_UI_PASSWORD') },
    });
    assert.strictEqual(login.statusCode, 303, 'POST /login status code');
    assert.strictEqual(login.responseHeaders['Location'], '/items', 'login succeeded');
    const cookies = { session: login.cookies.session };

    const me = await client.sendRequest({ url: URL_localhost, path: '/api/me', method: 'GET', cookies });
    assert.strictEqual(me.statusCode, 200, 'the session cookie signs the request in');

    const signedIn = await getCount(client, cookies);
    assert.strictEqual(signedIn, anonymous, 'signed-in count equals the anonymous count');
    assert.strictEqual(signedIn, (await listItems(client, cookies)).length, 'count equals GET /api/items length');
});

test('reading the count changes nothing and repeats the same value', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const l0 = (await listItems(client)).length;
    const a = await getCount(client);
    const b = await getCount(client);
    const l1 = (await listItems(client)).length;

    assert.strictEqual(a, l0, 'first count equals GET /api/items length');
    assert.strictEqual(b, a, 'second count equals the first');
    assert.strictEqual(l1, l0, 'GET /api/items length unchanged by reading the count');
});
