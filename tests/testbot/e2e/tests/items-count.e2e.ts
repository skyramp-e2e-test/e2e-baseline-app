// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
// Contract tests for GET /api/items/count: the count it reports must equal the number of stored items.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const body = JSON.parse(countGetResponse.responseBody as string);
    return body.count;
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = JSON.parse(itemsGetResponse.responseBody as string);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

async function createItem(client: SkyrampClient, prefix: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${prefix}"
    }`;
    const name = uniqueSuffix(prefix);

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });

    // Generated Assertions
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created = JSON.parse(itemsPostResponse.responseBody as string);
    assert.strictEqual(created.name, name);
    return created;
}

test("count equals the number of items GET /api/items lists", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("creating an item raises the count by exactly one and it still equals the list length", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const created = await createItem(client, "count-test");
    const c1 = await getCount(client);
    const items = await listItems(client);

    assert.ok(items.some((i) => i.id === created.id && i.name === created.name), "created item is listed");
    assert.strictEqual(c1, c0 + 1, "count rose by exactly one");
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
});

test("a refused POST /api/items leaves the count unchanged", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const refusedBodies = ["{}", '{"name":""}', '{"name":"   "}', '{"name":5}'];
    for (const body of refusedBodies) {
        const before = await getCount(client);
        const itemsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(
            JSON.parse(itemsPostResponse.responseBody as string),
            { error: "name is required" },
            `error body for ${body}`,
        );
        const after = await getCount(client);
        assert.strictEqual(after, before, `count unchanged after refused ${body}`);
    }
});

test("count response is a JSON object with only an integer count, readable without signing in", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    // No session cookie is sent.
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const headers = countGetResponse.responseHeaders ?? {};
    const contentType = Object.entries(headers).find(([k]) => k.toLowerCase() === "content-type")?.[1];
    assert.match(String(contentType), /^application\/json/, "content-type");
    const body = JSON.parse(countGetResponse.responseBody as string);
    assert.deepStrictEqual(Object.keys(body), ["count"], "only key is count");
    assert.strictEqual(typeof body.count, "number", "count is a number");
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.ok(body.count >= 0, "count is non-negative");
});

test("count is not one more than the items that exist", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    await createItem(client, "off-by-one");
    const items = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, items.length, "count equals the number of listed items, not one more");
});
