// GET /api/items/count: the number of stored items, as JSON {"count": <integer>},
// readable without signing in, like GET /api/items.
// Started from a Skyramp integration draft (count -> create -> count -> list).

import { test, SkyrampClient, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// The app's address comes only from its variable: a default would quietly test the wrong place.
function appUrl(): string {
    const url = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
    if (!url) throw new Error('SKYRAMP_TEST_SERVICE_URL_APP is not set: the address of the app under test');
    return url;
}

// These tests read and change the shared item count, so they run one at a time.
test.describe.configure({ mode: 'serial' });

const client = new SkyrampClient();

async function send(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    return client.sendRequest({
        url: appUrl(),
        path,
        method: opts.method ?? 'GET',
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body), headers: { 'Content-Type': 'application/json', ...opts.headers } } : { headers: opts.headers }),
    });
}

function json(response: { responseBody?: string }): any {
    return JSON.parse(response.responseBody ?? '');
}

function contentType(response: { responseHeaders?: Record<string, string> }): string {
    const headers = response.responseHeaders ?? {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === 'content-type');
    return key ? String(headers[key]) : '';
}

async function readCount(path = '/api/items/count', headers?: Record<string, string>): Promise<number> {
    const response = await send(path, { headers });
    assert.strictEqual(response.statusCode, 200, `status code of GET ${path}`);
    const body = json(response);
    assert.strictEqual(typeof body.count, 'number', `count is a JSON number, got ${JSON.stringify(body)}`);
    return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const response = await send('/api/items');
    assert.strictEqual(response.statusCode, 200, 'status code of GET /api/items');
    const items = json(response);
    assert.ok(Array.isArray(items), 'GET /api/items answers an array');
    return items;
}

async function createItem(name: string): Promise<{ id: number; name: string }> {
    const response = await client.sendRequest({
        url: appUrl(),
        path: '/api/items',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: `{
        "name": "count-test-1"
    }`,
        dataOverride: { name },
    });
    assert.strictEqual(response.statusCode, 201, `status code of POST /api/items, body ${response.responseBody}`);
    const item = json(response);
    assert.strictEqual(item.name, name.trim());
    return item;
}

// Signs in as the run's login through POST /login and returns the signed session cookie value.
async function signIn(): Promise<string> {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
    const response = await fetch(`${appUrl()}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ email, password }).toString(),
        redirect: 'manual',
    });
    assert.strictEqual(response.status, 303, 'sign-in redirects');
    assert.strictEqual(response.headers.get('location'), '/items', 'sign-in succeeded');
    const match = /(?:^|,\s*)session=([^;]+)/.exec(response.headers.get('set-cookie') ?? '');
    assert.ok(match, 'sign-in sets the session cookie');
    return match[1];
}

test('count answers 200 with a JSON integer count', async () => {
    const response = await send('/api/items/count');
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(contentType(response), /^application\/json/);
    const body = json(response);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number', `count must be a number, not ${typeof body.count}`);
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
});

test('count equals the number of items the list returns', async () => {
    await createItem(uniqueSuffix('count-test-list-a'));
    await createItem(uniqueSuffix('count-test-list-b'));
    const before = await listItems();
    const count = await readCount();
    const after = await listItems();
    assert.strictEqual(after.length, before.length, 'nothing changed between the reads');
    assert.ok(count > 1, 'the table holds the items this test made');
    assert.strictEqual(count, before.length);
});

test('count goes up by one per item created', async () => {
    const c0 = await readCount();
    const first = await createItem(uniqueSuffix('count-test-1'));
    assert.strictEqual(await readCount(), c0 + 1);
    const second = await createItem(uniqueSuffix('count-test-2'));
    const third = await createItem(uniqueSuffix('count-test-3'));
    const c3 = await readCount();
    assert.strictEqual(c3, c0 + 3);
    const items = await listItems();
    assert.strictEqual(items.length, c3);
    const ids = items.map((i) => i.id);
    for (const made of [first, second, third]) assert.ok(ids.includes(made.id), `item ${made.name} is listed`);
});

test('a refused create leaves the count unchanged', async () => {
    const c0 = await readCount();
    for (const body of [{ name: '   ' }, {}, { name: 123 }]) {
        const response = await send('/api/items', { method: 'POST', body });
        assert.strictEqual(response.statusCode, 400, `POST /api/items ${JSON.stringify(body)} is refused`);
        assert.deepStrictEqual(json(response), { error: 'name is required' });
    }
    assert.strictEqual(await readCount(), c0);
});

test('count is readable without a session, with a session and with a tampered session', async () => {
    const session = await signIn();
    const anonymous = await readCount();
    const signedIn = await readCount('/api/items/count', { Cookie: `session=${session}` });
    const tampered = await readCount('/api/items/count', { Cookie: 'session=garbage' });
    assert.strictEqual(signedIn, anonymous);
    assert.strictEqual(tampered, anonymous);
});

test('reading the count repeatedly stores nothing', async () => {
    const before = (await listItems()).length;
    const counts = [await readCount(), await readCount(), await readCount()];
    const after = (await listItems()).length;
    assert.deepStrictEqual(counts, [before, before, before]);
    assert.strictEqual(after, before);
});

test('count ignores a query string and a trailing slash', async () => {
    const plain = await readCount();
    const withQuery = await send('/api/items/count?limit=1&name=x');
    assert.strictEqual(withQuery.statusCode, 200, 'status code with a query string');
    assert.deepStrictEqual(json(withQuery), { count: plain });
    const withSlash = await send('/api/items/count/');
    assert.strictEqual(withSlash.statusCode, 200, 'status code with a trailing slash');
    assert.deepStrictEqual(json(withSlash), { count: plain });
});

test('count matches the list after creating an item with a padded name', async () => {
    const name = uniqueSuffix('padded');
    const created = await createItem(`  ${name}  `);
    assert.strictEqual(created.name, name);
    const items = await listItems();
    const count = await readCount();
    assert.strictEqual(count, items.length);
    assert.ok(items.some((i) => i.id === created.id && i.name === name), `list holds ${name}, trimmed`);
});
