// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items),
// then extended to check GET /api/items/count against the items the API lists and creates.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const JSON_HEADERS = { "Content-Type": "application/json" };

function header(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : String(headers[key]);
}

function body(response) {
    return JSON.parse(response.responseBody);
}

async function getCount(client) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status code');
    const count = body(response).count;
    assert.strictEqual(typeof count, 'number', 'count is a JSON number');
    return count;
}

async function listItems(client) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    const items = body(response);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function createItem(client, base) {
    const name = uniqueSuffix(base);
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ name })
    });
    assert.strictEqual(response.statusCode, 201, 'POST /api/items status code');
    assert.strictEqual(body(response).name, name, 'created item name');
    return name;
}

test('count is a public JSON object with a single non-negative integer field', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    // No cookie is sent: the count is public, like GET /api/items.
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(header(response, 'content-type') || '', /^application\/json/, 'content type');
    const payload = body(response);
    assert.ok(payload !== null && typeof payload === 'object' && !Array.isArray(payload), 'body is a JSON object');
    assert.deepStrictEqual(Object.keys(payload), ['count'], 'body has only the count field');
    assert.strictEqual(typeof payload.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(payload.count), 'count is an integer');
    assert.ok(payload.count >= 0, 'count is non-negative');
});

test('count equals the number of items the list returns', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const name = await createItem(client, "count-check");

    // Read the list and the count back to back; retry the pair once in case another test wrote in between.
    let items = await listItems(client);
    let count = await getCount(client);
    if (count !== items.length) {
        items = await listItems(client);
        count = await getCount(client);
    }

    assert.ok(items.some((item) => item.name === name), 'created item is listed');
    assert.strictEqual(count, items.length, 'count equals the length of GET /api/items');
    assert.ok(count >= 1, 'count includes the created item');
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    // Generated Assertions
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const before = body(countGetResponse).count;
    assert.ok(Number.isInteger(before), 'count before is an integer');

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-inc-a"
    }`;
    const nameA = uniqueSuffix("count-inc-a");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: JSON_HEADERS,
        body: itemsPostRequestBody,
        dataOverride: {"name": nameA}
    });

    // Generated Assertions
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(body(itemsPostResponse).name, nameA, 'first created item name');

    // Execute Request
    const countGet1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    // Generated Assertions
    assert.strictEqual(countGet1Response.statusCode, 200, 'status code');
    assert.strictEqual(body(countGet1Response).count, before + 1, 'count after the first create');

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "count-inc-b"
    }`;
    const nameB = uniqueSuffix("count-inc-b");

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: JSON_HEADERS,
        body: itemsPost1RequestBody,
        dataOverride: {"name": nameB}
    });

    // Generated Assertions
    assert.strictEqual(itemsPost1Response.statusCode, 201, 'status code');
    assert.strictEqual(body(itemsPost1Response).name, nameB, 'second created item name');

    // Execute Request
    const countGet2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    // Generated Assertions
    assert.strictEqual(countGet2Response.statusCode, 200, 'status code');
    assert.strictEqual(body(countGet2Response).count, before + 2, 'count after the second create');

    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });

    // Generated Assertions
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = body(itemsGetResponse);
    assert.strictEqual(items.length, before + 2, 'list length equals the count');
    assert.ok(items.some((item) => item.name === nameA), 'first created item is listed');
    assert.ok(items.some((item) => item.name === nameB), 'second created item is listed');
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    for (const invalid of ['{}', '{"name":""}', '{"name":"   "}', '{"name":123}']) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            headers: JSON_HEADERS,
            body: invalid
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${invalid}`);
        assert.deepStrictEqual(body(response), { error: 'name is required' }, `error for ${invalid}`);
    }

    assert.strictEqual(await getCount(client), before, 'count after the refused creates');
});

test('reading the count changes nothing', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const lengthBefore = (await listItems(client)).length;
    const first = await getCount(client);
    const second = await getCount(client);
    const lengthAfter = (await listItems(client)).length;

    assert.strictEqual(first, lengthBefore, 'first count equals the list length');
    assert.strictEqual(second, lengthBefore, 'second count equals the list length');
    assert.strictEqual(lengthAfter, lengthBefore, 'list length unchanged by reading the count');
});

test('POST to the count route is not served and creates nothing', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "POST",
        headers: JSON_HEADERS,
        body: '{"name":"x"}'
    });
    assert.strictEqual(response.statusCode, 404, 'status code');
    assert.strictEqual(body(response).error, 'Not found', 'error');

    assert.strictEqual(await getCount(client), before, 'count after POST /api/items/count');
});
