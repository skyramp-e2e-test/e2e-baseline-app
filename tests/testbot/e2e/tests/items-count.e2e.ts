// Started from a Skyramp v1.3.56 integration-test draft (skyramp generate integration rest,
// --framework playwright --language javascript), then fixed to run and strengthened to the
// GET /api/items/count contract.

// Import of required libraries
const { test, SkyrampClient, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: set it to run these tests`);
    }
    return value;
}

// URL for test requests
const URL_localhost = requireEnv('SKYRAMP_TEST_SERVICE_URL_APP');

// Items these tests create can't be deleted (the API has no DELETE route), so other
// tests may add items at the same time; the cases here run one after another.
test.describe.configure({ mode: 'serial' });

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): { [name: string]: string } {
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
        headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function getCountResponse(options: { cookies?: { [name: string]: string }; queryParams?: { [name: string]: string | number } } = {}) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        headers: authHeaders(),
        ...options,
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(response.responseHeaders['Content-Type'], /^application\/json/, 'content type');
    return response;
}

async function getCount(): Promise<number> {
    const body = JSON.parse((await getCountResponse()).responseBody);
    assert.ok(Number.isInteger(body.count), `count is an integer: ${JSON.stringify(body)}`);
    return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
        headers: authHeaders(),
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers a JSON array');
    return items;
}

async function createItem(base: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        dataOverride: { name: uniqueSuffix(base) },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    return JSON.parse(itemsPostResponse.responseBody);
}

test('count answers 200 with exactly {count: <integer>} equal to the number of items listed', async () => {
    test.setTimeout(60000);

    // Read the list, the count, then the list again; a concurrent create between the reads
    // would make the comparison meaningless, so take a window where the list did not move.
    let listed = -1;
    let body: any;
    let countResponse: any;
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = (await listItems()).length;
        countResponse = await getCountResponse();
        const after = (await listItems()).length;
        if (before === after) {
            listed = before;
            body = JSON.parse(countResponse.responseBody);
            break;
        }
    }
    assert.notStrictEqual(listed, -1, 'item list kept changing between reads');

    assert.match(countResponse.responseHeaders['Content-Type'], /^application\/json/, 'content type');
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only the count key');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.strictEqual(body.count, listed, 'count equals GET /api/items length');
});

test('count goes up by exactly one per created item and matches the list', async () => {
    test.setTimeout(60000);

    const c0 = await getCount();
    const first = await createItem('count-probe-a');
    const c1 = await getCount();
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const second = await createItem('count-probe-b');
    const c2 = await getCount();
    assert.strictEqual(c2, c0 + 2, 'count after two creates');

    const items = await listItems();
    assert.strictEqual(c2, items.length, 'count equals GET /api/items length');
    const names = items.map((item) => item.name);
    assert.ok(names.includes(first.name), `created item ${first.name} is listed`);
    assert.ok(names.includes(second.name), `created item ${second.name} is listed`);
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);

    const c0 = await getCount();

    for (const body of ['{}', '{"name": "   "}']) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body,
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        });
        assert.strictEqual(refused.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: 'name is required' }, `error for ${body}`);
    }

    const c1 = await getCount();
    assert.strictEqual(c1, c0, 'count after refused creates');
});

test('count is readable without signing in and signed-in callers get the same count', async () => {
    test.setTimeout(60000);

    const anonymous = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    assert.strictEqual(anonymous.statusCode, 200, 'status code without a session');
    const a = JSON.parse(anonymous.responseBody);
    assert.ok(Number.isInteger(a.count), 'anonymous count is an integer');

    const login = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        formParams: {
            email: requireEnv('SKYRAMP_UI_USERNAME'),
            password: requireEnv('SKYRAMP_UI_PASSWORD'),
        },
    });
    assert.strictEqual(login.statusCode, 303, 'login status code');
    assert.strictEqual(login.responseHeaders['Location'], '/items', 'login succeeded');
    const session = login.cookies.session;
    assert.ok(session, 'login set the session cookie');

    const signedIn = await getCountResponse({ cookies: { session } });
    const b = JSON.parse(signedIn.responseBody);
    assert.strictEqual(b.count, a.count, 'signed-in count equals anonymous count');
});

test('query parameters are ignored and the count route does not shadow the item list', async () => {
    test.setTimeout(60000);

    const c = await getCount();
    const withQuery = JSON.parse((await getCountResponse({ queryParams: { limit: 1, name: 'zzz' } })).responseBody);
    assert.deepStrictEqual(withQuery, { count: c }, 'count with query parameters');

    await listItems();
});
