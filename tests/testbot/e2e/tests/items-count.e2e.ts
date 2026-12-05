// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Contract tests for GET /api/items/count: {"count": <integer>} equal to the number of stored items.
import { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// Each test compares the app-wide count with a before/after reading, so the tests of this file run one at a time.
test.describe.configure({ mode: "serial" });

type Client = InstanceType<typeof SkyrampClient>;

async function readCount(client: Client): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    return getValue(countGetResponse, "count");
}

async function readItemsLength(client: Client): Promise<number> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items answers with an array");
    return items.length;
}

function contentType(response: { responseHeaders?: { [name: string]: string } }): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
    return key ? String(headers[key]) : "";
}

test("count answers 200 JSON with the number of items the list returns", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const listed = await readItemsLength(client);

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(contentType(countGetResponse), /^application\/json/, "content type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body has only a count key");
    assert.strictEqual(body.count, listed, "count equals GET /api/items length");
});

test("count is a non-negative integer JSON number, not a string", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, "number", "count is a JSON number");
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is not negative`);
});

test("creating an item raises the count by exactly one and reading it changes nothing", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await readCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-x"
    }`;
    const name = uniqueSuffix("count-probe-x");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    assert.strictEqual(getValue(itemsPostResponse, "name"), name, "created item name");

    const after = await readCount(client);
    assert.strictEqual(after, before + 1, "count after create is count before + 1");

    const again = await readCount(client);
    assert.strictEqual(again, after, "a second read of the count returns the same value");

    const listed = await readItemsLength(client);
    assert.strictEqual(listed, after, "GET /api/items length equals the count");
});

test("a refused create with a missing or blank name leaves the count unchanged", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = await readCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "status code");
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

    // Request Body
    const itemsPost2RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody,
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "status code");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

    const after = await readCount(client);
    assert.strictEqual(after, before, "count after refused creates equals count before");
});

test("count is readable without a session cookie, like the item list", async () => {
    test.setTimeout(30000);
    // A fresh client carries no cookie: neither request is signed in.
    const client = new SkyrampClient();

    const listed = await readItemsLength(client);

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.strictEqual(countGetResponse.requestHeaders?.Cookie, undefined, "no cookie sent");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, "number", "count is a JSON number");
    assert.strictEqual(body.count, listed, "count equals GET /api/items length");
});
