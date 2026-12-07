// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest, playwright, javascript).
// GET /api/items/count: answers {"count": <integer>} with the number of items stored.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Each test reads the count before and after its own writes: keep them in one worker, one after another.
test.describe.configure({ mode: 'serial' });

function authHeaders(): Record<string, string> {
    // Definition of authentication header
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function getCount(client: any, extra: Record<string, any> = {}) {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...extra,
        headers: { ...authHeaders(), ...(extra.headers || {}) },
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(countGetResponse.responseHeaders["Content-Type"], /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], 'body has exactly the key count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
    return body.count as number;
}

async function listItems(client: any) {
    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    return JSON.parse(itemsGetResponse.responseBody) as Array<{ id: number; name: string }>;
}

async function createItem(client: any, requestBody: string, dataOverride?: Record<string, any>) {
    // Execute Request
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: requestBody,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        ...(dataOverride ? { dataOverride } : {}),
    });
}

test('count equals the number of items the list returns, as a JSON integer', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await listItems(client);
    const count = await getCount(client);
    const after = await listItems(client);
    assert.strictEqual(before.length, after.length, 'no write happened between the reads');
    assert.strictEqual(count, before.length);
});

test('count goes up by one per created item', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const name1 = uniqueSuffix("count-probe");
    const itemsPostResponse = await createItem(client, itemsPostRequestBody, { "name": name1 });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name1);

    assert.strictEqual(await getCount(client), c0 + 1);

    const name2 = uniqueSuffix("count-probe");
    const name3 = uniqueSuffix("count-probe");
    for (const name of [name2, name3]) {
        const resp = await createItem(client, itemsPostRequestBody, { "name": name });
        assert.strictEqual(resp.statusCode, 201, 'status code');
    }

    const c3 = await getCount(client);
    assert.strictEqual(c3, c0 + 3);
    const items = await listItems(client);
    assert.strictEqual(items.length, c3);
    for (const name of [name1, name2, name3]) {
        assert.strictEqual(items.filter((i) => i.name === name).length, 1, `item ${name} is stored once`);
    }
});

test('a refused item creation leaves the count as it was', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const itemsPost1RequestBody of [`{}`, `{"name": ""}`, `{"name": "   "}`, `{"name": 123}`]) {
        const itemsPost1Response = await createItem(client, itemsPost1RequestBody);
        assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' });
    }

    assert.strictEqual(await getCount(client), c0);
});

test('count is readable without signing in, with a tampered session, and signed in alike', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    // Sign in as the app's seeded user.
    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            email: process.env.SKYRAMP_UI_USERNAME as string,
            password: process.env.SKYRAMP_UI_PASSWORD as string,
        }).toString(),
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'status code');
    const sessionCookie = `session=${loginResponse.cookies["session"]}`;
    const meResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        headers: { Cookie: sessionCookie },
    });
    assert.strictEqual(meResponse.statusCode, 200, 'signed in');

    const anonymous = await getCount(client);
    const tampered = await getCount(client, { headers: { Cookie: "session=s%3Abogus.bogus" } });
    const signedIn = await getCount(client, { headers: { Cookie: sessionCookie } });
    assert.strictEqual(tampered, anonymous);
    assert.strictEqual(signedIn, anonymous);
});

test('query parameters do not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c = await getCount(client);
    const withQuery = await getCount(client, { queryParams: { limit: "1", name: "x" } });
    assert.strictEqual(withQuery, c);
});
