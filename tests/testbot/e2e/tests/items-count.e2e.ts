// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items,
// GET /api/items/count, GET /api/items), then completed for the GET /api/items/count requirement.
//
// The app has no route to delete items, so the items these tests create stay in the app;
// their names start with "count-r1" and carry a run-unique suffix.

// Import of required libraries
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

async function getCount(client: any, opts: { path?: string; headers?: Record<string, string> } = {}) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: opts.path || "/api/items/count",
        method: "GET",
        ...(opts.headers ? { headers: opts.headers } : {}),
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(response.responseHeaders['Content-Type'], /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has exactly the count key');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
    return body.count as number;
}

async function getItems(client: any): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), 'GET /api/items is an array');
    return items;
}

async function createItem(client: any, base: string): Promise<Item> {
    const name = uniqueSuffix(base);
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: { "Content-Type": "application/json" }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    const item = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(item.name, name, 'created item name');
    return item;
}

// Reads the list, the count and the list again, until no write landed in between (other
// tests may create items meanwhile), and returns that list with the count read between.
async function countWithList(client: any) {
    for (let attempt = 0; attempt < 10; attempt++) {
        const before = await getItems(client);
        const count = await getCount(client);
        const after = await getItems(client);
        if (before.length === after.length) return { count, items: after };
    }
    throw new Error('GET /api/items kept changing; could not take a consistent reading');
}

test('count is a non-negative integer JSON number', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'status code');
    assert.match(response.responseHeaders['Content-Type'], /^application\/json/, 'content type');
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number');
    assert.ok(Number.isInteger(body.count));
    assert.ok(body.count >= 0);
});

test('count equals the number of items GET /api/items lists', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const created = await createItem(client, "count-r1b");
    const { count, items } = await countWithList(client);
    assert.ok(items.some((i) => i.id === created.id), 'the created item is listed');
    assert.strictEqual(count, items.length);
});

test('each created item raises the count by exactly one', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const start = await countWithList(client);
    const startIds = new Set(start.items.map((i) => i.id));
    const othersSince = (items: Item[], mine: number[]) =>
        items.filter((i) => !startIds.has(i.id) && !mine.includes(i.id)).length;

    const a = await createItem(client, "count-r1c-a");
    const afterOne = await countWithList(client);
    assert.ok(afterOne.items.some((i) => i.id === a.id), 'first item is listed');
    // Exactly one more than before, apart from items other tests created meanwhile.
    assert.strictEqual(afterOne.count, start.count + 1 + othersSince(afterOne.items, [a.id]));

    const b = await createItem(client, "count-r1c-b");
    const c = await createItem(client, "count-r1c-c");
    const afterThree = await countWithList(client);
    const mine = [a.id, b.id, c.id];
    for (const id of mine) assert.ok(afterThree.items.some((i) => i.id === id), `item ${id} is listed`);
    assert.strictEqual(afterThree.count, start.count + 3 + othersSince(afterThree.items, mine));
    assert.strictEqual(afterThree.count, afterThree.items.length);
});

test('a refused create leaves the count unchanged', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const start = await countWithList(client);
    const startIds = new Set(start.items.map((i) => i.id));

    for (const body of ['{}', '{"name":"   "}', '{"name":123}']) {
        const response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
            headers: { "Content-Type": "application/json" }
        });
        assert.strictEqual(response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' });
    }

    const end = await countWithList(client);
    const added = end.items.filter((i) => !startIds.has(i.id));
    assert.ok(!added.some((i) => i.name === '123' || i.name.trim() === ''), 'no refused item was stored');
    // Unchanged, apart from items other tests created meanwhile.
    assert.strictEqual(end.count, start.count + added.length);
});

test('count is the same signed out, signed in and with a tampered session', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');
    const login = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        body: new URLSearchParams({ email, password }).toString(),
        headers: { "Content-Type": "application/x-www-form-urlencoded" }
    });
    assert.strictEqual(login.statusCode, 303, 'login status code');
    const session = login.cookies && login.cookies.session;
    assert.ok(session, 'login set a session cookie');
    const me = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        headers: { Cookie: `session=${session}` }
    });
    assert.strictEqual(me.statusCode, 200, 'the session cookie signs in');

    for (let attempt = 0; attempt < 10; attempt++) {
        const anonymous = await getCount(client);
        const signedIn = await getCount(client, { headers: { Cookie: `session=${session}` } });
        const tampered = await getCount(client, { headers: { Cookie: 'session=s%3Abogus.sig' } });
        const again = await getCount(client);
        if (anonymous !== again) continue; // another test created an item meanwhile
        assert.strictEqual(signedIn, anonymous);
        assert.strictEqual(tampered, anonymous);
        return;
    }
    throw new Error('count kept changing; could not compare the readings');
});

test('reading the count changes nothing', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    for (let attempt = 0; attempt < 10; attempt++) {
        const listA = await getItems(client);
        const first = await getCount(client);
        const second = await getCount(client);
        const listB = await getItems(client);
        if (listA.length !== listB.length) continue; // another test created an item meanwhile
        assert.strictEqual(second, first);
        assert.strictEqual(first, listA.length);
        assert.deepStrictEqual(listB, listA);
        return;
    }
    throw new Error('GET /api/items kept changing; could not compare the readings');
});

test('signed-out count matches the list and ignores a query string', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    for (let attempt = 0; attempt < 10; attempt++) {
        const items = await getItems(client);
        const count = await getCount(client);
        const limited = await getCount(client, { path: "/api/items/count?limit=1" });
        const itemsAfter = await getItems(client);
        if (items.length !== itemsAfter.length) continue; // another test created an item meanwhile
        assert.strictEqual(count, items.length);
        assert.strictEqual(limited, count);
        return;
    }
    throw new Error('GET /api/items kept changing; could not compare the readings');
});
