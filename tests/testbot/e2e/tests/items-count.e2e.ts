// Started from a Skyramp v1.3.56 integration draft (GET /api/items, GET /api/items/count,
// POST /api/items, GET /api/items/count), then fitted to the GET /api/items/count contract.
//
// Items this file creates are named "testbot-count-…" or "testbot-list-…": the app has no
// route that deletes an item, so they stay in the items table (see .skyramp/cleanup/).
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

function parseJson(response: { responseBody?: string }) {
    return JSON.parse(response.responseBody ?? '');
}

function headerValue(response: { responseHeaders?: Record<string, string> }, name: string) {
    const headers = response.responseHeaders ?? {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : '';
}

async function listItems(): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
    const items = parseJson(itemsGetResponse);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function getCount(cookies?: Record<string, string>) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
    assert.match(headerValue(countGetResponse, 'content-type'), /application\/json/);
    const body = parseJson(countGetResponse);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body is {"count": <integer>}');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    return body.count as number;
}

async function createItem(base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name: uniqueSuffix(base) },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    return parseJson(itemsPostResponse);
}

/**
 * Reads the list, then runs `read`, then the list again, so the result is taken while the
 * list held still. Another test writing to the shared app in between moves the list: try again.
 */
async function whileListHoldsStill<T>(read: () => Promise<T>) {
    let last = { before: 0, after: -1, value: undefined as T };
    for (let attempt = 0; attempt < 3; attempt++) {
        const before = (await listItems()).length;
        const value = await read();
        const after = (await listItems()).length;
        last = { before, after, value };
        if (before === after) break;
    }
    return last;
}

test.describe('GET /api/items/count', () => {
    test('answers the number of stored items as an integer', async () => {
        test.setTimeout(60000);
        const { before, after, value: count } = await whileListHoldsStill(() => getCount());
        assert.strictEqual(before, after, 'GET /api/items held still around the count');
        assert.strictEqual(count, before, 'count equals the number of items GET /api/items lists');
    });

    test('count after a create equals the list length', async () => {
        test.setTimeout(60000);
        const created = await createItem('testbot-count-case');
        const { before, after, value: count } = await whileListHoldsStill(() => getCount());
        assert.strictEqual(before, after, 'GET /api/items held still around the count');
        const items = await listItems();
        assert.ok(items.some((i) => i.id === created.id), 'the created item is listed');
        assert.strictEqual(count, before, 'count equals the list length, the new item included');
    });

    test('a create through POST /api/items raises the count by exactly one', async () => {
        test.setTimeout(60000);
        let c0 = 0;
        let c1 = 0;
        let listLength = 0;
        let created: Item | undefined;
        for (let attempt = 0; attempt < 3; attempt++) {
            const before = (await listItems()).length;
            c0 = await getCount();
            created = await createItem('testbot-count-probe');
            c1 = await getCount();
            const items = await listItems();
            listLength = items.length;
            assert.ok(items.some((i) => i.id === created!.id), 'the created item is listed');
            // Only this test's create landed in between: no other writer moved the list.
            if (listLength === before + 1) break;
        }
        assert.strictEqual(c1, c0 + 1, 'count rises by exactly one after a 201 create');
        assert.strictEqual(c1, listLength, 'count still equals the length of GET /api/items');
    });

    test('a refused create leaves the count as it was', async () => {
        test.setTimeout(60000);
        const { before, after, value } = await whileListHoldsStill(async () => {
            const c0 = await getCount();
            for (const body of ['{}', '{"name": "   "}']) {
                const refused = await client.sendRequest({
                    url: URL_localhost,
                    path: '/api/items',
                    method: 'POST',
                    body,
                });
                assert.strictEqual(refused.statusCode, 400, `POST /api/items ${body} status code`);
                assert.deepStrictEqual(parseJson(refused), { error: 'name is required' });
            }
            const c1 = await getCount();
            return { c0, c1 };
        });
        assert.strictEqual(before, after, 'GET /api/items held still around the refused creates');
        assert.strictEqual(value.c1, value.c0, 'count is unchanged by refused creates');
        assert.strictEqual(value.c1, after, 'count equals the length of GET /api/items');
    });

    test('is readable without signing in, and the same when signed in', async () => {
        test.setTimeout(60000);
        const email = process.env.SKYRAMP_UI_USERNAME;
        const password = process.env.SKYRAMP_UI_PASSWORD;
        assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');

        const loginResponse = await client.sendRequest({
            url: URL_localhost,
            path: '/login',
            method: 'POST',
            formParams: { email, password },
        });
        const session = loginResponse.cookies?.session;
        assert.ok(session, `POST /login sets the session cookie (status ${loginResponse.statusCode})`);

        let anonymous = 0;
        let signedIn = -1;
        for (let attempt = 0; attempt < 3; attempt++) {
            anonymous = await getCount();
            signedIn = await getCount({ session });
            if (anonymous === signedIn) break;
        }
        assert.strictEqual(signedIn, anonymous, 'the same count with and without a session');
    });

    test('repeated reads give the same count and change nothing', async () => {
        test.setTimeout(60000);
        const { before, after, value } = await whileListHoldsStill(async () => [await getCount(), await getCount()]);
        assert.strictEqual(before, after, 'GET /api/items length is unchanged by the reads');
        assert.strictEqual(value[1], value[0], 'two consecutive reads give the same count');
    });
});

test.describe('GET /api/items', () => {
    test('still lists every item ordered by id, including one just created', async () => {
        test.setTimeout(60000);
        const created = await createItem('testbot-list-check');
        assert.ok(created.name.startsWith('testbot-list-check'), 'POST answers the name sent');
        const items = await listItems();
        for (const item of items) {
            assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name']);
        }
        const ids = items.map((i) => i.id);
        assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), 'ids ascend');
        assert.deepStrictEqual(
            items.find((i) => i.id === created.id),
            created,
            'the item a 201 POST /api/items returned is listed as it was returned'
        );
    });
});
