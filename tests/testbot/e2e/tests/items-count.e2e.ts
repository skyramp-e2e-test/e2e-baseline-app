// Started from a Skyramp integration draft (Skyramp v1.3.56), then fixed and strengthened.
// Checks GET /api/items/count: it answers {"count": <integer>} equal to the number of items stored.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Every test here reads the global item count, so they run one after another.
test.describe.configure({ mode: 'serial' });

function header(response, name) {
    const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name);
    const value = key ? response.responseHeaders[key] : undefined;
    return Array.isArray(value) ? value.join(', ') : value;
}

async function getCount(client, headers = undefined) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(headers ? { headers } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    return { response: countGetResponse, body: JSON.parse(countGetResponse.responseBody) };
}

async function listItems(client) {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    return JSON.parse(itemsGetResponse.responseBody);
}

async function createItem(client) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;
    const name = uniqueSuffix("count-test-1");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": name}
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test('count answers 200 JSON with only a count equal to the items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const { response, body } = await getCount(client);

    assert.match(header(response, 'content-type') || '', /^application\/json/);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(body.count, items.length);
});

test('count is a non-negative integer JSON number, not a string', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const { response, body } = await getCount(client);

    assert.strictEqual(typeof body.count, 'number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is not an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is negative`);
    assert.match(response.responseBody, /^\{"count":\d+\}$/);
});

test('count rises by exactly one for each item created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = (await getCount(client)).body.count;

    const first = await createItem(client);
    assert.strictEqual((await getCount(client)).body.count, c0 + 1);

    const second = await createItem(client);
    const c2 = (await getCount(client)).body.count;
    assert.strictEqual(c2, c0 + 2);

    const items = await listItems(client);
    assert.strictEqual(c2, items.length);
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first created item is listed');
    assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second created item is listed');
});

test('refused creates leave the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = (await getCount(client)).body.count;

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' });

    // Request Body
    const itemsPost2RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, 'status code');
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: 'name is required' });

    assert.strictEqual((await getCount(client)).body.count, c0);
});

test('count needs no sign-in and matches the signed-in answer', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    assert.deepStrictEqual(Object.keys(anonymous.body), ['count']);

    // Sign in as the seeded user; the session is a signed cookie set on the 303 redirect.
    const login = await fetch(`${URL_localhost}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            email: process.env.SKYRAMP_UI_USERNAME,
            password: process.env.SKYRAMP_UI_PASSWORD
        }).toString(),
        redirect: 'manual'
    });
    assert.strictEqual(login.status, 303);
    assert.strictEqual(login.headers.get('location'), '/items');
    const sessionCookie = (login.headers.get('set-cookie') || '').split(';')[0];
    assert.match(sessionCookie, /^session=/);

    const signedIn = await getCount(client, { Cookie: sessionCookie });
    assert.deepStrictEqual(Object.keys(signedIn.body), ['count']);
    assert.strictEqual(signedIn.body.count, anonymous.body.count);
});
