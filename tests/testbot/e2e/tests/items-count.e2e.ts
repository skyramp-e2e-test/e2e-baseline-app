// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// Checks GET /api/items/count and that GET/POST /api/items keep working beside it.
// Items have no delete route, so the items these tests create stay in the app (names start count-probe- or r2-).

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count checks compare a before and an after read, so run them one at a time.
test.describe.configure({ mode: 'serial' });

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function headerValue(response: { responseHeaders?: Record<string, unknown> }, name: string): string {
    const entry = Object.entries(response.responseHeaders || {}).find(([key]) => key.toLowerCase() === name);
    if (!entry) return '';
    return Array.isArray(entry[1]) ? entry[1].join(', ') : String(entry[1]);
}

async function getCount(client: SkyrampClient, headers: Record<string, string>, path = "/api/items/count") {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path,
        method: "GET",
        headers
    });
    assert.strictEqual(countGetResponse.statusCode, 200, `status code of GET ${path}`);
    const body = JSON.parse(countGetResponse.responseBody);
    return { response: countGetResponse, body, count: body.total };
}

async function listItems(client: SkyrampClient, headers: Record<string, string>) {
    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code of GET /api/items');
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers a JSON array');
    return items as Array<{ id: number; name: string; created_at: string }>;
}

async function createItem(client: SkyrampClient, headers: Record<string, string>, base: string) {
    // Request Body
    const itemsPostRequestBody = JSON.stringify({ name: base });
    const name = uniqueSuffix(base);
    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { ...headers, "Content-Type": "application/json" },
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code of POST /api/items');
    const created = JSON.parse(itemsPostResponse.responseBody) as { id: number; name: string; created_at: string };
    assert.strictEqual(created.name, name, 'created item has the name sent');
    return created;
}

test('count answers 200 with a JSON object holding a non-negative integer count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    // No Cookie header is sent.
    const { response, body, count } = await getCount(client, authHeaders());
    assert.match(headerValue(response, 'content-type'), /^application\/json/, 'content type');
    assert.deepStrictEqual(Object.keys(body), ['total'], 'body has exactly the key total');
    assert.strictEqual(body.count, undefined, 'the old key count is gone');
    assert.strictEqual(typeof count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(count), `count ${count} is an integer`);
    assert.ok(count >= 0, `count ${count} is not negative`);
});

test('count equals the number of items GET /api/items lists', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    // Make sure the list is not empty, so a count stuck at 0 cannot pass.
    await createItem(client, headers, 'count-probe-list');
    const items = await listItems(client, headers);
    const { count } = await getCount(client, headers);
    assert.strictEqual(count, items.length, 'count equals the length of GET /api/items');
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const { count: c0 } = await getCount(client, headers);

    const first = await createItem(client, headers, 'count-probe-1');
    const { count: c1 } = await getCount(client, headers);
    assert.strictEqual(c1, c0 + 1, 'count after one create');

    const second = await createItem(client, headers, 'count-probe-2');
    const third = await createItem(client, headers, 'count-probe-3');
    const { count: c3 } = await getCount(client, headers);
    assert.strictEqual(c3, c0 + 3, 'count after three creates');

    const items = await listItems(client, headers);
    assert.strictEqual(c3, items.length, 'count still equals the length of GET /api/items');
    const listedIds = items.map((item) => item.id);
    for (const created of [first, second, third]) {
        assert.ok(listedIds.includes(created.id), `created item ${created.id} is listed`);
    }
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const { count: c0 } = await getCount(client, headers);

    for (const body of ['{}', '{"name":"   "}']) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
            headers: { ...headers, "Content-Type": "application/json" }
        });
        assert.strictEqual(refused.statusCode, 400, `status code of POST /api/items ${body}`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: 'name is required' }, `error body for ${body}`);
    }

    const { count: after } = await getCount(client, headers);
    assert.strictEqual(after, c0, 'count after the refused creates');
});

test('count is readable without signing in and the same when signed in', async ({ request }) => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD hold the seeded test user');

    // Sign in through the form route and keep the session cookie it sets.
    const login = await request.post(`${URL_localhost}/login`, {
        form: { email, password },
        maxRedirects: 0
    });
    assert.strictEqual(login.status(), 303, 'POST /login redirects');
    assert.strictEqual(login.headers()['location'], '/items', 'POST /login signs in');
    const sessionCookie = login.headersArray()
        .filter((h) => h.name.toLowerCase() === 'set-cookie')
        .map((h) => h.value.split(';')[0])
        .find((c) => c.startsWith('session='));
    assert.ok(sessionCookie, 'POST /login sets the session cookie');

    const anonymous = await getCount(client, headers);
    const signedIn = await getCount(client, { ...headers, Cookie: sessionCookie as string });
    assert.strictEqual(typeof anonymous.count, 'number', 'count without a cookie is a number');
    assert.strictEqual(signedIn.count, anonymous.count, 'count with the session cookie equals the count without');
});

test('a query string does not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const plain = await getCount(client, headers);
    const filtered = await getCount(client, headers, "/api/items/count?name=zzz&limit=1");
    assert.strictEqual(typeof plain.count, 'number', 'count is a number');
    assert.strictEqual(filtered.count, plain.count, 'count with ?name=zzz&limit=1 equals the plain count');
});

test('GET /api/items lists items by id and POST /api/items still creates one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const created = await createItem(client, headers, 'r2');
    assert.strictEqual(typeof created.id, 'number', 'created item has a numeric id');
    assert.ok(!Number.isNaN(Date.parse(created.created_at)), 'created item has a created_at timestamp');
    assert.deepStrictEqual(Object.keys(created).sort(), ['created_at', 'id', 'name'], 'created item fields');

    const items = await listItems(client, headers);
    const listed = items.find((item) => item.id === created.id);
    assert.deepStrictEqual(listed, created, 'the created item is listed as created');
    const ids = items.map((item) => item.id);
    assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), 'items are ordered by ascending id');
});
