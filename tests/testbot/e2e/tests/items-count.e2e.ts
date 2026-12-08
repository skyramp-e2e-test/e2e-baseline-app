// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count against GET /api/items and POST /api/items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count steps compare whole-table totals, so this file's tests run one after another.
test.describe.configure({ mode: 'serial' });

type Client = InstanceType<typeof SkyrampClient>;

async function readCount(client: Client, queryParams?: { [name: string]: string[] }): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(queryParams ? { queryParams } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the key count');
    return body.count;
}

async function readItems(client: Client): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    return JSON.parse(itemsGetResponse.responseBody);
}

test('count answers 200 JSON {count} equal to the number of items listed', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await readItems(client);

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(String(countGetResponse.responseHeaders['Content-Type']), /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(body, { count: items.length });
});

test('count is a JSON integer, not a string', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, 'number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is >= 0`);
});

test('count rises by exactly one per created item', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readCount(client);
    assert.strictEqual(before, (await readItems(client)).length, 'count equals list length before');

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-a-x"
    }`;
    const nameA = uniqueSuffix("count-a-x");
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": nameA }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, nameA);

    assert.strictEqual(await readCount(client), before + 1, 'count after one create');
    const listAfterOne = await readItems(client);
    assert.strictEqual(listAfterOne.length, before + 1, 'list length after one create');
    assert.ok(listAfterOne.some((item) => item.name === nameA), `${nameA} is listed`);

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "count-b-x"
    }`;
    const nameB = uniqueSuffix("count-b-x");
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        dataOverride: { "name": nameB }
    });
    assert.strictEqual(itemsPost1Response.statusCode, 201, 'status code');
    assert.strictEqual(JSON.parse(itemsPost1Response.responseBody).name, nameB);

    assert.strictEqual(await readCount(client), before + 2, 'count after two creates');
    const listAfterTwo = await readItems(client);
    assert.strictEqual(listAfterTwo.length, before + 2, 'list length after two creates');
    assert.ok(listAfterTwo.some((item) => item.name === nameB), `${nameB} is listed`);
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readCount(client);

    for (const itemsPost2RequestBody of [`{}`, `{"name": "   "}`, `{"name": 123}`]) {
        const itemsPost2Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost2RequestBody,
            headers: { "Content-Type": "application/json" }
        });
        assert.strictEqual(itemsPost2Response.statusCode, 400, `status code for ${itemsPost2RequestBody}`);
        assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: 'name is required' });
    }

    assert.strictEqual(await readCount(client), before, 'count after refused creates');
});

test('count is readable without a session and the same with one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await readCount(client);

    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: {
            email: process.env.SKYRAMP_UI_USERNAME ?? '',
            password: process.env.SKYRAMP_UI_PASSWORD ?? ''
        }
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'sign-in status code');
    const sessionCookie = /session=([^;]+)/.exec(String(loginResponse.responseHeaders['Set-Cookie']));
    assert.ok(sessionCookie, 'sign-in set a session cookie');

    const meResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        cookies: { session: decodeURIComponent(sessionCookie[1]) }
    });
    assert.strictEqual(meResponse.statusCode, 200, 'the session cookie signs the request in');

    const signedInResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        cookies: { session: decodeURIComponent(sessionCookie[1]) }
    });
    assert.strictEqual(signedInResponse.statusCode, 200, 'status code');
    assert.deepStrictEqual(JSON.parse(signedInResponse.responseBody), { count: anonymous });
});

test('query parameters do not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const plain = await readCount(client);
    const withQuery = await readCount(client, { "limit": ["1"], "name": ["zzz"] });
    assert.strictEqual(withQuery, plain);
});
