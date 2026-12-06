// Started from a Skyramp v1.3.56 integration-test draft (GET /api/items/count, POST /api/items, GET /api/items).
// Tests GET /api/items/count: the number of items stored, as a JSON integer in the total field.
// Tests in this file run one after another (the config does not set fullyParallel), so the item list
// does not change between a test's reads except through that test's own requests.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Invocation of Skyramp Client
const client = new SkyrampClient();

function parseJson(response: { responseBody?: string }) {
    return JSON.parse(response.responseBody || '');
}

function header(response: { responseHeaders?: { [name: string]: string } }, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function getCount(cookies?: { [name: string]: string }) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    return { response, body: parseJson(response) };
}

async function listItems() {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    const items = parseJson(response);
    assert.ok(Array.isArray(items), 'GET /api/items answers a JSON array');
    return items;
}

async function createItem(name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-a"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { "Content-Type": "application/json" },
        dataOverride: { "name": name }
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = parseJson(itemsPostResponse);
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test.describe('GET /api/items/count', () => {
    test('answers 200 with a JSON object whose total equals the length of GET /api/items', async () => {
        test.setTimeout(30000);
        const items = await listItems();
        const { response, body } = await getCount();

        assert.match(header(response, 'content-type'), /^application\/json/, 'Content-Type');
        assert.ok(body !== null && typeof body === 'object' && !Array.isArray(body), 'body is a JSON object');
        assert.deepStrictEqual(Object.keys(body), ['total'], 'body has a total key');
        assert.ok(!('count' in body), 'the old count field is gone');
        assert.strictEqual(body.total, items.length, 'total equals the number of items GET /api/items lists');
    });

    test('total is a non-negative JSON integer, not a string', async () => {
        test.setTimeout(30000);
        const { response, body } = await getCount();

        assert.strictEqual(typeof body.total, 'number', `total is a number (raw body ${response.responseBody})`);
        assert.ok(Number.isInteger(body.total), 'total is an integer');
        assert.ok(body.total >= 0, 'total is non-negative');
        assert.strictEqual(body.count, undefined, 'the old count field is gone');
    });

    test('total rises by exactly one for each item created', async () => {
        test.setTimeout(30000);
        const c0 = (await getCount()).body.total;

        const first = await createItem(uniqueSuffix("count-test-a"));
        assert.strictEqual((await getCount()).body.total, c0 + 1, 'total after one create');
        let items = await listItems();
        assert.ok(items.some((i: { id: number }) => i.id === first.id), 'first created item is listed');

        const second = await createItem(uniqueSuffix("count-test-b"));
        const c2 = (await getCount()).body.total;
        assert.strictEqual(c2, c0 + 2, 'total after a second create');

        items = await listItems();
        assert.ok(items.some((i: { id: number }) => i.id === second.id), 'second created item is listed');
        assert.strictEqual(c2, items.length, 'total equals the length of GET /api/items');
    });

    test('a refused create (missing or blank name, 400) does not change the total', async () => {
        test.setTimeout(30000);
        const c0 = (await getCount()).body.total;

        for (const body of ['{}', '{"name":""}', '{"name":"   "}', '{"name":null}', '{"name":123}']) {
            const response = await client.sendRequest({
                url: URL_localhost,
                path: "/api/items",
                method: "POST",
                body,
                headers: { "Content-Type": "application/json" },
            });
            assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
            assert.strictEqual((await getCount()).body.total, c0, `total after refused create ${body}`);
        }
    });

    test('is readable without signing in and gives signed-in callers the same total', async () => {
        test.setTimeout(30000);
        const anonymous = await getCount();
        assert.strictEqual(typeof anonymous.body.total, 'number', 'anonymous total is a number');

        const login = await client.sendRequest({
            url: URL_localhost,
            path: "/login",
            method: "POST",
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME,
                password: process.env.SKYRAMP_UI_PASSWORD,
            },
        });
        const session = (login.cookies || {})['session'];
        assert.ok(session, `sign-in sets the session cookie (status ${login.statusCode})`);

        const me = await client.sendRequest({
            url: URL_localhost,
            path: "/api/me",
            method: "GET",
            cookies: { session },
        });
        assert.strictEqual(me.statusCode, 200, 'session cookie signs the caller in');

        const signedIn = await getCount({ session });
        assert.strictEqual(signedIn.body.total, anonymous.body.total, 'signed-in total equals the anonymous total');
        assert.strictEqual(signedIn.body.count, undefined, 'signed-in callers do not get the old count field');
    });
});
