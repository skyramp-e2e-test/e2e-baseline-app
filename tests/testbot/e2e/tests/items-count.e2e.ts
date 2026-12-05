// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items,
// GET /api/items/count, GET /api/items), then extended to the cases of the items count route.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Item = { id: number; name: string; created_at: string };

// Other tests may write items at the same time; a read is only compared with a list that did not change around it.
const ATTEMPTS = 5;

function header(response: { responseHeaders?: { [name: string]: string } }, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? "" : headers[key];
    return Array.isArray(value) ? value.join(",") : String(value);
}

async function getItems(client: SkyrampClient): Promise<Item[]> {
    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

async function getCount(client: SkyrampClient) {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
    return countGetResponse;
}

/** GET /api/items, GET /api/items/count, GET /api/items again: retried until the list did not change around the count. */
async function readCountWithList(client: SkyrampClient) {
    for (let attempt = 1; ; attempt++) {
        const before = await getItems(client);
        const response = await getCount(client);
        const after = await getItems(client);
        if (before.length === after.length || attempt === ATTEMPTS) {
            return { response, count: JSON.parse(response.responseBody).count, items: after };
        }
    }
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": uniqueSuffix(base) }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
    return JSON.parse(itemsPostResponse.responseBody);
}

test.describe("GET /api/items/count", () => {
    test("returns the number of items GET /api/items lists, as an integer in JSON", async () => {
        test.setTimeout(30000);
        // Invocation of Skyramp Client
        const client = new SkyrampClient();

        const { response, count, items } = await readCountWithList(client);

        assert.match(header(response, "content-type"), /application\/json/, "Content-Type");
        assert.deepStrictEqual(Object.keys(JSON.parse(response.responseBody)), ["count"], "body has only count");
        assert.ok(Number.isInteger(count), `count is an integer, got ${JSON.stringify(count)}`);
        // For an empty table this is {"count": 0}.
        assert.strictEqual(count, items.length, "count equals the number of items GET /api/items lists");
    });

    test("equals the list length after an item is created", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        const created = await createItem(client, "count-f1");

        const { count, items } = await readCountWithList(client);
        assert.ok(items.some((item) => item.id === created.id && item.name === created.name), "created item is listed");
        assert.strictEqual(count, items.length, "count equals the number of items GET /api/items lists");
    });

    test("rises by exactly one when POST /api/items creates an item", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        for (let attempt = 1; ; attempt++) {
            const first = await readCountWithList(client);
            const created = await createItem(client, "count-probe");
            const second = await readCountWithList(client);
            const onlyOursAdded = second.items.length === first.items.length + 1;
            if (!onlyOursAdded && attempt < ATTEMPTS) continue;

            assert.ok(second.items.some((item) => item.id === created.id && item.name === created.name),
                "created item is listed");
            assert.strictEqual(second.count, first.count + 1, "count rose by exactly one");
            assert.strictEqual(second.count, second.items.length, "new count equals the number of items listed");
            return;
        }
    });

    test("is unchanged by a create refused for a missing or blank name", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        for (let attempt = 1; ; attempt++) {
            const first = await readCountWithList(client);

            for (const body of ["{}", `{"name":"   "}`]) {
                const refused = await client.sendRequest({
                    url: URL_localhost,
                    path: "/api/items",
                    method: "POST",
                    body
                });
                assert.strictEqual(refused.statusCode, 400, `POST /api/items ${body} status code`);
                assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: "name is required" }, `POST /api/items ${body} body`);
            }

            const second = await readCountWithList(client);
            if (second.items.length !== first.items.length && attempt < ATTEMPTS) continue;

            assert.strictEqual(second.items.length, first.items.length, "no item was added");
            assert.strictEqual(second.count, first.count, "count is unchanged");
            assert.strictEqual(second.count, second.items.length, "count equals the number of items listed");
            return;
        }
    });

    test("is readable without signing in", async () => {
        test.setTimeout(30000);
        // A fresh client sends no session cookie.
        const client = new SkyrampClient();

        const response = await getCount(client);
        const body = JSON.parse(response.responseBody);
        assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    });
});

test.describe("routes beside /api/items/count", () => {
    test("GET /api/items still lists items with id, name and created_at in id order", async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        const created = await createItem(client, "list-check");
        const items = await getItems(client);

        for (const item of items) {
            assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"], `fields of item ${item.id}`);
            assert.ok(Number.isInteger(item.id), `id ${item.id} is an integer`);
            assert.ok(!Number.isNaN(Date.parse(item.created_at)), `created_at of item ${item.id} is a date`);
        }
        for (let i = 1; i < items.length; i++) {
            assert.ok(items[i].id > items[i - 1].id, `ids ascend: ${items[i - 1].id} then ${items[i].id}`);
        }
        const listed = items.find((item) => item.id === created.id);
        assert.deepStrictEqual(listed, created, "created item is listed as POST returned it");
    });
});
