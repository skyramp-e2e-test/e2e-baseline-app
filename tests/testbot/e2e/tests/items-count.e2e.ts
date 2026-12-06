// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
// Functional tests for GET /api/items/count and the /api/items routes beside it.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is global to the items table: run this file's tests one after another.
test.describe.configure({ mode: 'serial' });

function authHeaders(): { [name: string]: string } {
    // Definition of authentication header
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function header(response: any, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function getCount(client: SkyrampClient, headers = authHeaders()): Promise<number> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(header(response, 'content-type'), /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody as string);
    assert.deepStrictEqual(Object.keys(body), ['total'], 'body is {"total": N}');
    assert.ok(!('count' in body), 'the old count field is gone');
    assert.strictEqual(typeof body.total, 'number', 'total is a JSON number');
    assert.ok(Number.isInteger(body.total), `total ${body.total} is an integer`);
    return body.total;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number, name: string, created_at: string }>> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders()
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    const body = JSON.parse(response.responseBody as string);
    assert.ok(Array.isArray(body), 'GET /api/items answers an array');
    return body;
}

async function createItem(client: SkyrampClient, name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        dataOverride: { "name": name }
    });
    assert.strictEqual(response.statusCode, 201, 'status code');
    const created = JSON.parse(response.responseBody as string);
    assert.strictEqual(created.name, name, 'created name');
    assert.strictEqual(typeof created.id, 'number', 'created id');
    return created;
}

test('count answers an integer equal to the length of the item list', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await listItems(client);
    const count = await getCount(client);
    const after = await listItems(client);

    assert.strictEqual(before.length, after.length, 'list unchanged while counting');
    assert.strictEqual(count, before.length, 'count equals GET /api/items length');
});

test('count goes up by one after each created item', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const first = await createItem(client, uniqueSuffix("count-test-1"));
    assert.strictEqual(await getCount(client), c0 + 1, 'count after first create');
    const second = await createItem(client, uniqueSuffix("count-test-2"));
    assert.strictEqual(await getCount(client), c0 + 2, 'count after second create');

    const items = await listItems(client);
    assert.strictEqual(items.length, c0 + 2, 'list length equals the count');
    assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first item listed');
    assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second item listed');
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const refusedBodies = ['{}', '{"name": ""}', '{"name": "   "}', '{"name": 123}'];

    const c0 = await getCount(client);
    for (const body of refusedBodies) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: body,
            headers: { ...authHeaders(), "Content-Type": "application/json" }
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody as string), { error: 'name is required' }, `error for ${body}`);
        assert.strictEqual(await getCount(client), c0, `count after refused ${body}`);
    }
});

test('reading the count twice changes nothing', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const listBefore = await listItems(client);
    const first = await getCount(client);
    const second = await getCount(client);
    const listAfter = await listItems(client);

    assert.strictEqual(second, first, 'consecutive counts are equal');
    assert.strictEqual(listAfter.length, listBefore.length, 'list length unchanged');
    assert.strictEqual(first, listBefore.length, 'count equals list length');
});

test('count is readable without signing in, the same as when signed in', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client, {});

    const login = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        formParams: { email: process.env.SKYRAMP_UI_USERNAME as string, password: process.env.SKYRAMP_UI_PASSWORD as string }
    });
    assert.strictEqual(login.statusCode, 303, 'login redirects');
    assert.strictEqual(header(login, 'location'), '/items', 'login succeeded');
    const sessionCookie = header(login, 'set-cookie').split(';')[0];
    assert.match(sessionCookie, /^session=/, 'session cookie set');

    const me = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        headers: { Cookie: sessionCookie }
    });
    assert.strictEqual(me.statusCode, 200, 'session cookie is signed in');

    const signedIn = await getCount(client, { Cookie: sessionCookie });
    assert.strictEqual(signedIn, anonymous, 'same count with and without signing in');
});

test('item list still answers every item ordered by id', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const first = await createItem(client, uniqueSuffix("count-list-1"));
    const second = await createItem(client, uniqueSuffix("count-list-2"));
    const items = await listItems(client);

    const listedFirst = items.find((i) => i.name === first.name);
    const listedSecond = items.find((i) => i.name === second.name);
    assert.deepStrictEqual(listedFirst, first, 'first item listed as created');
    assert.deepStrictEqual(listedSecond, second, 'second item listed as created');
    for (const item of items) {
        assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name'], 'item fields');
    }
    for (let i = 1; i < items.length; i++) {
        assert.ok(items[i - 1].id < items[i].id, `ids ascending at ${i}`);
    }
    assert.ok(items.indexOf(listedFirst!) < items.indexOf(listedSecond!), 'first created listed before second');
});
