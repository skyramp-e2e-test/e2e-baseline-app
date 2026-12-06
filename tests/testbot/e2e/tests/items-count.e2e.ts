// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest, playwright, javascript).
// Checks GET /api/items/count: {"count": <integer>} equal to the number of items GET /api/items returns.
//
// The app has no route that deletes an item, so the items these tests create (named count-probe-<suffix>) stay
// in the app; .skyramp/cleanup/items-count.sh removes them from the database.
// The tests in this file read exact counts, so they run one after another (Playwright runs a file's tests serially).

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Response = {
    statusCode?: number;
    responseBody?: string;
    responseHeaders?: { [name: string]: string };
    cookies?: { [name: string]: string };
};

function authHeaders(): { [name: string]: string } {
    // Definition of authentication header
    const headers: { [name: string]: string } = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function header(response: Response, name: string): string {
    const entry = Object.entries(response.responseHeaders || {}).find(([key]) => key.toLowerCase() === name);
    return entry ? String(entry[1]) : "";
}

async function getItems(client: any, headers: { [name: string]: string }): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: headers
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = JSON.parse(itemsGetResponse.responseBody || "null");
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

/** GET /api/items/count; asserts 200, a JSON content type and a body that is exactly {"count": <integer>}. */
async function getCount(client: any, headers: { [name: string]: string }, cookies?: { [name: string]: string }): Promise<number> {
    const countGetResponse: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers,
        ...(cookies ? { cookies } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    assert.match(header(countGetResponse, "content-type"), /^application\/json/, 'GET /api/items/count content type');
    const body = JSON.parse(countGetResponse.responseBody || "null");
    assert.deepStrictEqual(Object.keys(body || {}), ["count"], 'GET /api/items/count body has exactly the key count');
    assert.strictEqual(typeof body.count, "number", 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    return body.count;
}

async function createItem(client: any, headers: { [name: string]: string }): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-a"
    }`;
    const name = uniqueSuffix("count-probe-a");

    // Execute Request
    const itemsPostResponse: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { ...headers, "Content-Type": "application/json" },
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody || "null");
    assert.strictEqual(created.name, name, 'created item name');
    return created;
}

test('count is a JSON integer equal to the number of items listed', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const headers = authHeaders();

    const items = await getItems(client, headers);
    const count = await getCount(client, headers);
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await getCount(client, headers);

    const first = await createItem(client, headers);
    assert.strictEqual(await getCount(client, headers), c0 + 1, 'count after one create');

    const second = await createItem(client, headers);
    assert.strictEqual(await getCount(client, headers), c0 + 2, 'count after a second create');

    const items = await getItems(client, headers);
    assert.strictEqual(items.length, c0 + 2, 'GET /api/items length equals the count');
    const listedIds = items.map((item) => item.id);
    assert.ok(listedIds.includes(first.id) && listedIds.includes(second.id), 'both created items are listed');
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await getCount(client, headers);

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost1Response: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        headers: { ...headers, "Content-Type": "application/json" }
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'POST /api/items with a blank name status code');

    // Request Body
    const itemsPost2RequestBody = `{}`;

    // Execute Request
    const itemsPost2Response: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody,
        headers: { ...headers, "Content-Type": "application/json" }
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, 'POST /api/items without a name status code');

    assert.strictEqual(await getCount(client, headers), c0, 'count after two refused creates');
});

test('count is readable without signing in, same as when signed in', async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();

    // No session cookie and no Authorization header.
    const anonymous = await getCount(client, {});

    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD hold the test user sign-in');
    const loginResponse: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        formParams: { email, password }
    });
    const session = (loginResponse.cookies || {})["session"];
    assert.ok(session, `sign-in set the session cookie (status ${loginResponse.statusCode})`);
    const meResponse: Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        cookies: { session }
    });
    assert.strictEqual(meResponse.statusCode, 200, 'the session cookie signs the request in');

    const signedIn = await getCount(client, {}, { session });
    assert.strictEqual(anonymous, signedIn, 'count without a session equals count with the session');
});
