// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest, playwright/javascript).
// GET /api/items/count and the items routes around it.

// Import of required libraries
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests: only from the environment, so the tests never hit a default address by mistake.
const URL_localhost = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
if (!URL_localhost) {
    throw new Error("SKYRAMP_TEST_SERVICE_URL_APP is not set: it must hold the app's base URL");
}

type Item = { id: number; name: string; created_at: string };
type SkyrampResponse = { statusCode: number; responseBody: string; responseHeaders: { [name: string]: string } };

// The tests in this file read and compare one shared count, so they run one after another.
test.describe.configure({ mode: "serial" });

function header(response: SkyrampResponse, name: string): string | undefined {
    const key = Object.keys(response.responseHeaders || {}).find((h) => h.toLowerCase() === name);
    if (key === undefined) return undefined;
    const value: unknown = response.responseHeaders[key];
    return Array.isArray(value) ? value.join(", ") : String(value);
}

async function getItems(client: SkyrampClient): Promise<Item[]> {
    // Execute Request
    const itemsGetResponse: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items body is a JSON array");
    return items;
}

async function getCount(client: SkyrampClient, queryParams?: { [name: string]: string[] }): Promise<number> {
    // Execute Request
    const countGetResponse: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(queryParams ? { queryParams } : {})
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
    assert.match(header(countGetResponse, "content-type") || "", /^application\/json/, "GET /api/items/count content type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "GET /api/items/count body has exactly the key count");
    assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
    assert.ok(Number.isInteger(body.count) && body.count >= 0, `count ${body.count} is a non-negative integer`);
    return body.count;
}

test("count answers 200 with an integer equal to the number of items listed", async () => {
    test.setTimeout(30000);
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const items = await getItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count grows by the number of items created", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-a"
    }`;
    // Request Body
    const itemsPost1RequestBody = `{
        "name": "count-test-b"
    }`;
    const nameA = uniqueSuffix("count-test-a");
    const nameB = uniqueSuffix("count-test-b");

    const itemsPostResponse: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": nameA }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "first POST /api/items status code");
    const itemsPost1Response: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        dataOverride: { "name": nameB }
    });
    assert.strictEqual(itemsPost1Response.statusCode, 201, "second POST /api/items status code");
    const createdA: Item = JSON.parse(itemsPostResponse.responseBody);
    const createdB: Item = JSON.parse(itemsPost1Response.responseBody);
    assert.strictEqual(createdA.name, nameA);
    assert.strictEqual(createdB.name, nameB);

    const c1 = await getCount(client);
    const items = await getItems(client);

    assert.strictEqual(c1, c0 + 2, "count after two creates is the count before plus 2");
    assert.strictEqual(c1, items.length, "count equals GET /api/items length");
    assert.deepStrictEqual(
        items.filter((i) => i.name === nameA || i.name === nameB).map((i) => i.id),
        [createdA.id, createdB.id],
        "both created items are listed"
    );
});

test("a refused create leaves the count as it was", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPost2RequestBody = `{}`;
    // Request Body
    const itemsPost3RequestBody = `{
        "name": "   "
    }`;

    const itemsPost2Response: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "POST /api/items {} status code");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

    const itemsPost3Response: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost3RequestBody
    });
    assert.strictEqual(itemsPost3Response.statusCode, 400, "POST /api/items blank name status code");
    assert.deepStrictEqual(JSON.parse(itemsPost3Response.responseBody), { error: "name is required" });

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, "count is unchanged after refused creates");
});

test("count is read-only and ignores an unrelated query string", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const listA = await getItems(client);
    const c1 = await getCount(client);
    const c2 = await getCount(client, { "x": ["1"] });
    const listB = await getItems(client);

    assert.strictEqual(c1, listA.length, "first count equals the list length");
    assert.strictEqual(c2, listA.length, "count with ?x=1 equals the list length");
    assert.deepStrictEqual(listB, listA, "GET /api/items is unchanged by reading the count");
});

test("items list is still a JSON array of items ordered by id", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await getItems(client);
    // Make sure the list has at least two items to compare, with an item this test creates.
    const itemsPostResponse: SkyrampResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{"name": "count-test-order"}`,
        dataOverride: { "name": uniqueSuffix("count-test-order") }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
    const created: Item = JSON.parse(itemsPostResponse.responseBody);

    const after = await getItems(client);
    assert.ok(after.length >= items.length + 1, "list holds the created item");
    for (const item of after) {
        assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"], "item fields");
        assert.ok(Number.isInteger(item.id), "item id is an integer");
    }
    for (let i = 1; i < after.length; i++) {
        assert.ok(after[i].id > after[i - 1].id, `ids ascend at index ${i}: ${after[i - 1].id} then ${after[i].id}`);
    }
    assert.deepStrictEqual(after.find((i) => i.id === created.id), created, "the created item is listed as created");
});
