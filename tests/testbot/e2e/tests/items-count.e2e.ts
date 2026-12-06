// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count around POST /api/items),
// then split per behaviour of GET /api/items/count and given exact assertions.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Response = {
    statusCode: number;
    responseBody: string;
    responseHeaders: { [name: string]: string };
    cookies?: { [name: string]: string };
};

const client = new SkyrampClient();

async function getCount(cookies?: { [name: string]: string }): Promise<{ response: Response; body: any }> {
    const response: Response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, `GET /api/items/count status, body: ${response.responseBody}`);
    return { response, body: JSON.parse(response.responseBody) };
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const response: Response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody);
}

async function createItem(base: string): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    const response: Response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(response.statusCode, 201, `POST /api/items status, body: ${response.responseBody}`);
    const item = JSON.parse(response.responseBody);
    assert.strictEqual(item.name, name);
    return item;
}

function contentType(response: Response): string {
    const key = Object.keys(response.responseHeaders).find((k) => k.toLowerCase() === 'content-type');
    return key ? response.responseHeaders[key] : '';
}

test.describe('GET /api/items/count', () => {
    test('count equals the number of items GET /api/items lists', async () => {
        test.setTimeout(60000);
        const created = await createItem('count-a');

        // Read list, count, list again; retry only if another writer changed the list in between.
        let listed = 0;
        let count: unknown;
        for (let attempt = 0; attempt < 5; attempt++) {
            const before = await listItems();
            const { response, body } = await getCount();
            const after = await listItems();
            assert.match(contentType(response), /^application\/json/);
            assert.deepStrictEqual(Object.keys(body), ['count']);
            assert.ok(before.some((i) => i.id === created.id && i.name === created.name), 'created item is listed');
            listed = before.length;
            count = body.count;
            if (after.length === before.length) break;
        }
        assert.strictEqual(count, listed, 'count equals the length of GET /api/items');
    });

    test('count is a non-negative JSON integer, not a string', async () => {
        test.setTimeout(60000);
        const { response, body } = await getCount();
        assert.match(contentType(response), /^application\/json/);
        assert.ok(Object.prototype.hasOwnProperty.call(body, 'count'), 'body has key count');
        assert.strictEqual(typeof body.count, 'number', `count is a number, got ${JSON.stringify(body.count)}`);
        assert.ok(Number.isInteger(body.count), 'count is an integer');
        assert.ok(body.count >= 0, 'count is >= 0');
        // The raw body carries a JSON number, not a quoted string.
        assert.match(response.responseBody, /^\{"count":\d+\}$/);
    });

    test('each created item raises the count by exactly one', async () => {
        test.setTimeout(60000);
        const c0 = (await getCount()).body.count;

        const first = await createItem('count-c1');
        const c1 = (await getCount()).body.count;
        assert.strictEqual(c1, c0 + 1, 'count after first create');

        const second = await createItem('count-c2');
        const c2 = (await getCount()).body.count;
        assert.strictEqual(c2, c0 + 2, 'count after second create');

        const items = await listItems();
        assert.ok(items.some((i) => i.id === first.id && i.name === first.name), 'first item listed');
        assert.ok(items.some((i) => i.id === second.id && i.name === second.name), 'second item listed');
        assert.strictEqual(items.length, c2, 'GET /api/items length equals final count');
    });

    test('refused creates leave the count unchanged', async () => {
        test.setTimeout(60000);
        const c0 = (await getCount()).body.count;

        for (const body of ['{}', '{"name":"   "}', '{"name":123}', '{"name":null}', '{"name":""}']) {
            const response: Response = await client.sendRequest({
                url: URL_localhost,
                path: '/api/items',
                method: 'POST',
                body,
                headers: { 'Content-Type': 'application/json' },
            });
            assert.strictEqual(response.statusCode, 400, `POST /api/items ${body} status`);
            assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `POST /api/items ${body} body`);
        }

        const after = await getCount();
        assert.deepStrictEqual(after.body, { count: c0 }, 'count after refused creates');
    });

    test('count is readable without signing in and repeated reads agree', async () => {
        test.setTimeout(60000);
        const first = await getCount();
        const second = await getCount();
        assert.strictEqual(typeof first.body.count, 'number');
        assert.deepStrictEqual(second.body, first.body, 'two anonymous reads agree');

        const login: Response = await client.sendRequest({
            url: URL_localhost,
            path: '/login',
            method: 'POST',
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME as string,
                password: process.env.SKYRAMP_UI_PASSWORD as string,
            },
        });
        assert.strictEqual(login.statusCode, 303, 'POST /login status');
        assert.ok(login.cookies && login.cookies.session, 'session cookie set');

        const signedIn = await getCount({ session: login.cookies!.session });
        assert.deepStrictEqual(signedIn.body, first.body, 'signed-in read agrees with anonymous reads');
    });
});
