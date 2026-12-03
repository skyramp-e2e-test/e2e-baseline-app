// Started from a Skyramp v1.3.56 integration draft (GET /api/items, GET /api/items/count,
// POST /api/items, GET /api/items/count), then strengthened to check GET /api/items/count.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Invocation of Skyramp Client
const client = new SkyrampClient();

async function getItems() {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function getCountResponse(options: { cookies?: Record<string, string>; queryParams?: Record<string, string> } = {}) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...options
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    return countGetResponse;
}

async function getCount() {
    const response = await getCountResponse();
    const body = JSON.parse(response.responseBody);
    assert.strictEqual(typeof body.count, 'number', `count is a number: ${response.responseBody}`);
    return body.count;
}

async function createItem(prefix: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test"
    }`;
    const name = uniqueSuffix(prefix);
    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: itemsPostRequestBody,
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, `POST /api/items status code: ${itemsPostResponse.responseBody}`);
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item has the name sent');
    return created;
}

function contentTypeOf(response: { responseHeaders: Record<string, string> }) {
    const key = Object.keys(response.responseHeaders).find((k) => k.toLowerCase() === 'content-type');
    return key ? String(response.responseHeaders[key]) : '';
}

test('count equals the length of the item list, before and after creating items', async () => {
    test.setTimeout(60000);

    const before = await getItems();
    const beforeResponse = await getCountResponse();
    assert.match(contentTypeOf(beforeResponse), /^application\/json/, 'content-type');
    assert.strictEqual(JSON.parse(beforeResponse.responseBody).count, before.length, 'count equals GET /api/items length');

    const created = await createItem("count-test-list");
    const after = await getItems();
    assert.ok(after.some((item: { id: number }) => item.id === created.id), 'created item is in the list');
    assert.ok(after.length > 0, 'list is not empty after creating an item');
    const afterResponse = await getCountResponse();
    assert.match(contentTypeOf(afterResponse), /^application\/json/, 'content-type');
    assert.strictEqual(JSON.parse(afterResponse.responseBody).count, after.length, 'count equals GET /api/items length after a create');
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);

    const c0 = await getCount();
    await createItem("count-test-one");
    assert.strictEqual(await getCount(), c0 + 1, 'count after one create');

    await createItem("count-test-more");
    await createItem("count-test-more");
    await createItem("count-test-more");
    assert.strictEqual(await getCount(), c0 + 4, 'count after three more creates');
});

test('count answer is exactly {"count": <non-negative integer>}', async () => {
    test.setTimeout(60000);

    const response = await getCountResponse();
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'only key is count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is non-negative');
});

test('a create refused with 400 does not change the count', async () => {
    test.setTimeout(60000);

    const invalidBodies = ['{"name":""}', '{"name":"   "}', '{}', '{"name":5}'];
    for (const invalidBody of invalidBodies) {
        const c0 = await getCount();
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: invalidBody
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `POST ${invalidBody} status code`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: 'name is required' }, `POST ${invalidBody} error`);
        assert.strictEqual(await getCount(), c0, `count after refused POST ${invalidBody}`);
    }
});

test('count is readable signed out and gives the same answer signed in', async () => {
    test.setTimeout(60000);

    const anonymous = await getCountResponse();
    const bodyA = JSON.parse(anonymous.responseBody);

    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        // The seeded test user, supplied by the run's login variables.
        formParams: { email: String(process.env.SKYRAMP_UI_USERNAME), password: String(process.env.SKYRAMP_UI_PASSWORD) }
    });
    const session = loginResponse.cookies && loginResponse.cookies.session;
    assert.ok(session, `login sets the session cookie (status ${loginResponse.statusCode}, cookies ${JSON.stringify(loginResponse.cookies)})`);
    const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", cookies: { session } });
    assert.strictEqual(me.statusCode, 200, 'session cookie signs in');

    const signedIn = await getCountResponse({ cookies: { session } });
    const bodyB = JSON.parse(signedIn.responseBody);
    assert.deepStrictEqual(bodyB, bodyA, 'signed-in body equals anonymous body');
});

test('reading the count, with or without a query string, changes nothing', async () => {
    test.setTimeout(60000);

    const first = await getCount();
    const second = await getCount();
    const thirdResponse = await getCountResponse({ queryParams: { limit: "1", name: "x" } });
    const third = JSON.parse(thirdResponse.responseBody).count;
    const items = await getItems();
    assert.strictEqual(second, first, 'second read equals first');
    assert.strictEqual(third, first, 'read with ?limit=1&name=x equals first');
    assert.strictEqual(first, items.length, 'count equals GET /api/items length');
});
