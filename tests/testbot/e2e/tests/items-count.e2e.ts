// Contract tests for GET /api/items/count: it answers {"count": <integer>}, the number of items stored.
// Started from a Skyramp integration draft (skyramp generate integration rest, playwright/javascript).
//
// The count is a total over the whole items table, so these checks assert exact changes in it. The tests of this
// file run one after another (the package's config sets no fullyParallel), and no other test in this package writes
// items. The app has no route to delete an item, so the items these tests create (named "count-test-<suffix>") stay.

import assert from 'assert';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Response = Awaited<ReturnType<SkyrampClient['sendRequest']>> & {
    statusCode: number;
    responseBody: string;
    responseHeaders?: { [name: string]: string };
    cookies?: { [name: string]: string };
};

const client = new SkyrampClient();

function header(response: Response, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

/** GET /api/items/count, optionally with a session cookie; asserts the contract and returns the count. */
async function readCount(cookies?: { [name: string]: string }): Promise<number> {
    const response = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    })) as Response;
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(header(response, 'content-type'), /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body is an object with only the key count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is not negative`);
    return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const response = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    })) as Response;
    assert.strictEqual(response.statusCode, 200, 'status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function createItem(name: string): Promise<{ id: number; name: string }> {
    const response = (await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    })) as Response;
    assert.strictEqual(response.statusCode, 201, `create ${name}: status code`);
    const item = JSON.parse(response.responseBody);
    assert.strictEqual(item.name, name, 'created item name');
    return item;
}

test.describe('GET /api/items/count', () => {
    test.setTimeout(60000);

    test('answers 200 with a JSON object whose count is a non-negative integer', async () => {
        await readCount();
    });

    test('count equals the number of items GET /api/items lists', async () => {
        let items = await listItems();
        let count = await readCount();
        assert.strictEqual(count, items.length, 'count before creating items');

        const name1 = uniqueSuffix('count-test');
        const name2 = uniqueSuffix('count-test');
        await createItem(name1);
        await createItem(name2);

        items = await listItems();
        count = await readCount();
        assert.ok(items.some((i) => i.name === name1), `${name1} is listed`);
        assert.ok(items.some((i) => i.name === name2), `${name2} is listed`);
        assert.strictEqual(count, items.length, 'count after creating two items');
    });

    test('each created item raises the count by exactly one, and reading it changes nothing', async () => {
        const c0 = await readCount();
        const name = uniqueSuffix('count-test');

        await createItem(`${name}-1`);
        assert.strictEqual(await readCount(), c0 + 1, 'count after one create');

        await createItem(`${name}-2`);
        assert.strictEqual(await readCount(), c0 + 2, 'count after two creates');

        assert.strictEqual(await readCount(), c0 + 2, 'count read again without a write');
    });

    test('a create the app refuses does not change the count', async () => {
        const c0 = await readCount();

        // Request Body
        const itemsPost1RequestBody = `{
        "name": "   "
    }`;
        // Request Body
        const itemsPost2RequestBody = `{}`;
        // Request Body
        const itemsPost3RequestBody = `{
        "name": 123
    }`;

        for (const body of [itemsPost1RequestBody, itemsPost2RequestBody, itemsPost3RequestBody]) {
            const response = (await client.sendRequest({
                url: URL_localhost,
                path: '/api/items',
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
            })) as Response;
            assert.strictEqual(response.statusCode, 400, `POST ${body}: status code`);
            assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `POST ${body}: body`);
        }

        assert.strictEqual(await readCount(), c0, 'count after refused creates');
    });

    test('is readable without signing in, and gives the same count to a signed-in user', async () => {
        const n = await readCount();

        const login = (await client.sendRequest({
            url: URL_localhost,
            path: '/login',
            method: 'POST',
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME as string,
                password: process.env.SKYRAMP_UI_PASSWORD as string,
            },
        })) as Response;
        const session = (login.cookies || {})['session'];
        assert.ok(session, `sign-in set a session cookie (status ${login.statusCode})`);

        const me = (await client.sendRequest({
            url: URL_localhost,
            path: '/api/me',
            method: 'GET',
            cookies: { session },
        })) as Response;
        assert.strictEqual(me.statusCode, 200, 'the session cookie signs the user in');

        assert.strictEqual(await readCount({ session }), n, 'count for the signed-in user');
    });
});
