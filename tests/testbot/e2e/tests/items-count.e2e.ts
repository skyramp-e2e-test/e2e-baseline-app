// Started from a Skyramp v1.3.56 integration draft (POST /api/items, GET /api/items, GET /api/items/count).
import assert from 'assert';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// These tests compare GET /api/items/count with counts read before and after their own writes,
// so they run one after another in this file.
test.describe.configure({ mode: 'serial' });

type Response = Awaited<ReturnType<SkyrampClient['sendRequest']>>;

function header(response: Response, name: string): string | undefined {
    const headers = (response as unknown as { responseHeaders?: Record<string, string> }).responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : headers[key];
}

function body(response: Response): unknown {
    return JSON.parse((response as unknown as { responseBody: string }).responseBody);
}

async function readCount(client: SkyrampClient, cookies?: Record<string, string>): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const countBody = body(countGetResponse) as { count: number };
    assert.strictEqual(typeof countBody.count, 'number', 'count is a JSON number');
    return countBody.count;
}

async function readListLength(client: SkyrampClient): Promise<number> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'status code');
    const items = body(itemsGetResponse);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return (items as unknown[]).length;
}

async function createItem(client: SkyrampClient, base: string): Promise<{ id: number; name: string }> {
    const name = uniqueSuffix(base);
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: JSON.stringify({ name: base }),
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const created = body(itemsPostResponse) as { id: number; name: string };
    assert.strictEqual(created.name, name);
    return created;
}

test('count answers 200 with a JSON object whose only key is count, equal to the number of listed items', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    await createItem(client, 'count-a');

    const length = await readListLength(client);

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type') || '', /^application\/json/);
    const countBody = body(countGetResponse) as Record<string, unknown>;
    assert.deepStrictEqual(Object.keys(countBody), ['count']);
    assert.strictEqual(countBody.count, length);
});

test('each created item, JSON or form, raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    await createItem(client, 'count-b1');
    assert.strictEqual(await readCount(client), c0 + 1);

    const formName = uniqueSuffix('count-b2');
    const formPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        formParams: { name: formName },
    });
    assert.strictEqual(formPostResponse.statusCode, 201, 'status code');
    assert.strictEqual((body(formPostResponse) as { name: string }).name, formName);
    assert.strictEqual(await readCount(client), c0 + 2);

    await createItem(client, 'count-b3');
    await createItem(client, 'count-b4');
    await createItem(client, 'count-b5');
    const after = await readCount(client);
    assert.strictEqual(after, c0 + 5);
    assert.strictEqual(after, await readListLength(client));
});

test('a rejected item creation leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    for (const rejected of ['{}', '{"name":""}', '{"name":"   "}', '{"name":5}', '{"name":null}']) {
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: '/api/items',
            method: 'POST',
            body: rejected,
            headers: { 'Content-Type': 'application/json' },
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${rejected}`);
        assert.deepStrictEqual(body(itemsPostResponse), { error: 'name is required' }, `error for ${rejected}`);
    }

    const after = await readCount(client);
    assert.strictEqual(after, c0);
    assert.strictEqual(after, await readListLength(client));
});

test('count is a non-negative integer JSON number, not a string', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    await createItem(client, 'count-d');

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const raw = (countGetResponse as unknown as { responseBody: string }).responseBody;
    assert.match(raw, /^\{"count":\d+\}$/, 'count is written as an unquoted number');
    const count = (body(countGetResponse) as { count: unknown }).count;
    assert.strictEqual(typeof count, 'number');
    assert.ok(Number.isInteger(count), 'count is an integer');
    assert.ok((count as number) >= 1, 'count includes the item just created');
});

test('count is readable without signing in and a signed-in user gets the same count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await readCount(client);

    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/login',
        method: 'POST',
        formParams: {
            email: process.env.SKYRAMP_UI_USERNAME as string,
            password: process.env.SKYRAMP_UI_PASSWORD as string,
        },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'status code');
    assert.strictEqual(header(loginResponse, 'location'), '/items');
    const cookies = (loginResponse as unknown as { cookies?: Record<string, string> }).cookies || {};
    assert.ok(cookies.session, 'login sets the session cookie');

    const signedIn = await readCount(client, { session: cookies.session });
    assert.strictEqual(signedIn, anonymous);
});

test('reading the count twice changes nothing and matches the list length', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const first = await readCount(client);
    const second = await readCount(client);
    assert.strictEqual(second, first);
    assert.strictEqual(await readListLength(client), first);
});

test('ten concurrent creations raise the count by exactly ten', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const created = await Promise.all(
        Array.from({ length: 10 }, (_unused, i) => createItem(client, `par-${i}`)),
    );
    assert.strictEqual(new Set(created.map((item) => item.id)).size, 10);

    const after = await readCount(client);
    assert.strictEqual(after, c0 + 10);
    assert.strictEqual(after, await readListLength(client));
});
