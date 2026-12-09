// Started from Skyramp drafts (contract GET /api/items/count; integration GET count -> POST /api/items -> GET count),
// then fixed and strengthened to GET /api/items/count's expected behaviour.

// Import of required libraries
const { test, SkyrampClient, getResponseValue, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: it must give the app's address or sign-in for these tests`);
    }
    return value;
}

// URL for test requests
const URL = requireEnv("SKYRAMP_TEST_SERVICE_URL_APP");

// The count and the list share the items table, so these tests run one after another.
test.describe.configure({ mode: 'serial' });

async function getCount(client: any, cookies?: { [name: string]: string }): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key "count"');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body.count;
}

async function listItems(client: any): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    return JSON.parse(itemsGetResponse.responseBody);
}

// contract test for /api/items/count GET
test('count answers 200 with only an integer count equal to the item list length', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL,
        path: "/api/items/count",
        method: "GET",
    });

    // Generated Assertions
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(countGetResponse.responseHeaders['Content-Type'], /^application\/json/, 'content type');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key "count"');
    assert.strictEqual(typeof getResponseValue(countGetResponse, "count"), 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');

    // The count equals the list length read at the same moment: take it between two list reads that agree.
    let matched = false;
    for (let attempt = 0; attempt < 5 && !matched; attempt++) {
        const before = (await listItems(client)).length;
        const count = await getCount(client);
        const after = (await listItems(client)).length;
        if (before === after) {
            assert.strictEqual(count, before, 'count equals the length of GET /api/items');
            matched = true;
        }
    }
    assert.ok(matched, 'item list stayed stable long enough to compare with the count');
});

test('creating an item raises the count by exactly one each time', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;
    const firstName = uniqueSuffix("count-test-1");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": firstName },
    });

    // Generated Assertions
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(getResponseValue(itemsPostResponse, "name"), firstName, 'created item name');

    assert.strictEqual(await getCount(client), c0 + 1, 'count after one create');

    const secondName = uniqueSuffix("count-test-2");
    const itemsPost1Response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: `{"name": "count-test-2"}`,
        dataOverride: { "name": secondName },
    });
    assert.strictEqual(itemsPost1Response.statusCode, 201, 'status code');

    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2, 'count after two creates');
    const items = await listItems(client);
    assert.strictEqual(items.length, c2, 'count equals the length of GET /api/items');
    assert.ok(items.some((i) => i.name === firstName), 'first created item is listed');
    assert.ok(items.some((i) => i.name === secondName), 'second created item is listed');
});

test('a refused create leaves the count unchanged', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const itemsPost1RequestBody of [`{}`, `{"name": "   "}`]) {
        // Execute Request
        const itemsPost1Response = await client.sendRequest({
            url: URL,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody,
        });

        // Generated Assertions
        assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' }, `error for ${itemsPost1RequestBody}`);
    }

    assert.strictEqual(await getCount(client), c0, 'count after refused creates');
});

test('count is readable without signing in and the same when signed in', async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // The item list itself answers without a session.
    await listItems(client);
    const anonymousCount = await getCount(client);

    const loginResponse = await client.sendRequest({
        url: URL,
        path: "/login",
        method: "POST",
        formParams: {
            email: requireEnv("SKYRAMP_UI_USERNAME"),
            password: requireEnv("SKYRAMP_UI_PASSWORD"),
        },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
    assert.strictEqual(loginResponse.responseHeaders['Location'], '/items', 'login redirects to /items');
    const session = loginResponse.cookies && loginResponse.cookies['session'];
    assert.ok(session, 'login set the session cookie');

    // The cookie is a working session.
    const meResponse = await client.sendRequest({ url: URL, path: "/api/me", method: "GET", cookies: { session } });
    assert.strictEqual(meResponse.statusCode, 200, 'signed in');

    assert.strictEqual(await getCount(client, { session }), anonymousCount, 'signed-in count equals the anonymous count');
});
