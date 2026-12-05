// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript)
// GET /api/items/count answers with the number of items stored, as JSON {"count": <n>}.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';
import { execFileSync } from 'child_process';

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The app has no DELETE route for items: what these tests create, and the empty-table setup, go through the database.
const DB_CONTAINER = process.env.SKYRAMP_SUT_DB_CONTAINER || "skyramp-sut-db";
const NAME_PREFIX = "testbot count";

function psql(sql: string): void {
    execFileSync("docker", ["exec", DB_CONTAINER, "psql", "-U", "app", "-d", "app", "-c", sql], { stdio: "pipe" });
}

const client = new SkyrampClient();

async function readCount(): Promise<{ statusCode: number; count: unknown; contentType: string }> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    const headers = response.responseHeaders || {};
    const ctKey = Object.keys(headers).find((k) => k.toLowerCase() === "content-type");
    const ct = ctKey ? headers[ctKey] : "";
    return {
        statusCode: response.statusCode,
        count: JSON.parse(response.responseBody).count,
        contentType: Array.isArray(ct) ? ct.join(";") : String(ct),
    };
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
    return JSON.parse(response.responseBody);
}

async function createItem(base: string): Promise<string> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count probe"
    }`;
    const name = uniqueSuffix(`${NAME_PREFIX} ${base}`);
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": name }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name);
    return name;
}

test.afterAll(() => {
    psql(`DELETE FROM items WHERE name LIKE '${NAME_PREFIX}%'`);
});

test('count is 0 when no items are stored', async () => {
    test.setTimeout(30000);
    psql("TRUNCATE items RESTART IDENTITY");
    assert.deepStrictEqual(await listItems(), [], 'GET /api/items is empty');

    const { statusCode, count } = await readCount();
    assert.strictEqual(statusCode, 200, 'status code');
    assert.strictEqual(count, 0, 'count on an empty items table');
});

test('count equals the number of items the list endpoint returns', async () => {
    test.setTimeout(30000);
    const a = await createItem("a");
    const b = await createItem("b");
    const items = await listItems();
    const names = items.map((i) => i.name);
    assert.ok(names.includes(a) && names.includes(b), 'both created items are listed');

    const { statusCode, count } = await readCount();
    assert.strictEqual(statusCode, 200, 'status code');
    assert.strictEqual(typeof count, 'number', 'count is a number');
    assert.strictEqual(count, items.length, 'count equals GET /api/items length');
});

test('creating an item raises the count by exactly one', async () => {
    test.setTimeout(30000);
    const before = await readCount();
    assert.strictEqual(before.statusCode, 200, 'status code before');
    await createItem("probe");
    const after = await readCount();
    assert.strictEqual(after.statusCode, 200, 'status code after');
    const items = await listItems();

    assert.strictEqual(after.count, (before.count as number) + 1, 'count rose by exactly one');
    assert.strictEqual(after.count, items.length, 'count equals GET /api/items length after the create');
});

test('a rejected item creation leaves the count unchanged', async () => {
    test.setTimeout(30000);
    const before = await readCount();
    assert.strictEqual(before.statusCode, 200, 'status code before');

    for (const body of [`{}`, `{"name": ""}`, `{"name": "   "}`, `{"name": 5}`]) {
        const itemsPost1Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body
        });
        assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' }, `error for ${body}`);
    }

    const after = await readCount();
    assert.strictEqual(after.statusCode, 200, 'status code after');
    assert.strictEqual(after.count, before.count, 'count unchanged after rejected creates');
});

test('count is readable without signing in, as JSON with a numeric count', async () => {
    test.setTimeout(30000);
    // SkyrampClient sends no session cookie here.
    const { statusCode, count, contentType } = await readCount();
    assert.strictEqual(statusCode, 200, 'status code');
    assert.match(contentType, /^application\/json/, 'content type');
    assert.ok(Number.isInteger(count), 'count is an integer number');
});
