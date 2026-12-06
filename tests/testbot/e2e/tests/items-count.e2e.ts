// Started from a Skyramp v1.3.56 integration-test draft (skyramp generate integration rest
// --framework playwright --language javascript), then strengthened to check the item count.
//
// GET /api/items/count must return {"count": <integer>}, the number of items stored: the same
// number GET /api/items lists. The count is app-wide: the package runs a file's tests one after another (not fullyParallel).
// The app has no route to delete an item: the items these tests create stay, named "count-probe-...".

const { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } = require("@skyramp/skyramp");
const assert = require("assert");

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

async function getCount(client: any): Promise<number> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, "status code of GET /api/items/count");
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "GET /api/items/count body has only count");
    assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
    return body.count;
}

async function listItems(client: any): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, "status code of GET /api/items");
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

test("count equals the number of items GET /api/items lists", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const listed = await listItems(client);
    const count = await getCount(client);

    assert.strictEqual(count, listed.length, "count equals the length of GET /api/items");
});

test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-x"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: {"name": uniqueSuffix("count-probe-x")}
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const createdId = getValue(itemsPostResponse, "id");
    const createdName = getValue(itemsPostResponse, "name");
    assert.ok(String(createdName).startsWith("count-probe-x"), `created name, got ${createdName}`);

    const after = await getCount(client);
    const listed = await listItems(client);

    const created = listed.filter((item) => item.id === Number(createdId));
    assert.strictEqual(created.length, 1, "the created item is listed by GET /api/items");
    assert.strictEqual(created[0].name, createdName, "the listed item has the name sent");
    assert.strictEqual(after, before + 1, "count after the create is the previous count + 1");
    assert.strictEqual(after, listed.length, "count after the create equals the length of GET /api/items");
});

test("a rejected create leaves the count as it was", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "status code");
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

    const after = await getCount(client);
    const listed = await listItems(client);

    assert.strictEqual(after, before, "count after the rejected create is unchanged");
    assert.strictEqual(after, listed.length, "count after the rejected create equals the length of GET /api/items");
});
