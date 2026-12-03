// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count against the items GET /api/items lists.
import { test } from "@playwright/test";
import assert from "assert";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a whole-table count: the tests in this file run in order in one worker (the config sets no fullyParallel),
// and each re-reads when another writer changed the list between its reads.
test.describe.configure({ mode: "default" });

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

function headerValue(headers: Record<string, unknown>, name: string): string {
    for (const [key, value] of Object.entries(headers || {})) {
        if (key.toLowerCase() === name) return Array.isArray(value) ? value.join(", ") : String(value);
    }
    return "";
}

async function getCount(client: SkyrampClient) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(headerValue(countGetResponse.responseHeaders, "content-type"), /application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"]);
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    return body.count as number;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items));
    return items;
}

async function createItem(client: SkyrampClient, base: string) {
    const name = uniqueSuffix(base);
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: authHeaders(),
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created as { id: number; name: string };
}

// Reads the list, the count, then the list again until both lists agree (no concurrent writer between them).
async function stableSnapshot(client: SkyrampClient) {
    for (let attempt = 1; ; attempt++) {
        const before = await listItems(client);
        const count = await getCount(client);
        const after = await listItems(client);
        if (before.length === after.length || attempt === 3) return { count, items: after };
    }
}

test("count equals the number of items the item list returns", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const created = await createItem(client, "count-probe");
    const { count, items } = await stableSnapshot(client);
    assert.ok(items.some((item) => item.id === created.id && item.name === created.name), "created item is listed");
    assert.strictEqual(count, items.length, "count equals the number of items GET /api/items returns");
});

test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    for (let attempt = 1; ; attempt++) {
        const listBefore = await listItems(client);
        const countBefore = await getCount(client);
        const created = await createItem(client, "count-inc");
        const countAfter = await getCount(client);
        const listAfter = await listItems(client);
        // Another writer between the reads changes the list by more than our one item: try again.
        if (listAfter.length - listBefore.length !== 1 && attempt < 3) continue;
        assert.ok(listAfter.some((item) => item.id === created.id && item.name === created.name), "created item is listed");
        assert.strictEqual(countAfter, countBefore + 1, "count rose by exactly one");
        assert.strictEqual(countAfter, listAfter.length, "count equals the number of items GET /api/items returns");
        return;
    }
});

test("a refused create with a missing or blank name leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    for (let attempt = 1; ; attempt++) {
        const listBefore = await listItems(client);
        const countBefore = await getCount(client);

        // Request Body
        const itemsPost1RequestBody = `{}`;
        const itemsPost1Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody,
            headers: authHeaders(),
        });
        assert.strictEqual(itemsPost1Response.statusCode, 400, "status code");
        assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

        // Request Body
        const itemsPost2RequestBody = `{
            "name": "   "
        }`;
        const itemsPost2Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost2RequestBody,
            headers: authHeaders(),
        });
        assert.strictEqual(itemsPost2Response.statusCode, 400, "status code");
        assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

        const countAfter = await getCount(client);
        const listAfter = await listItems(client);
        if (listAfter.length !== listBefore.length && attempt < 3) continue;
        assert.strictEqual(listAfter.length, listBefore.length, "no item was stored");
        assert.strictEqual(countAfter, countBefore, "count unchanged");
        assert.strictEqual(countAfter, listAfter.length, "count equals the number of items GET /api/items returns");
        return;
    }
});
