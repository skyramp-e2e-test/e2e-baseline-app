// Started from Skyramp v1.3.56 drafts: a contract test of GET /api/items/count and an integration test of
// GET /api/items/count -> POST /api/items -> GET /api/items/count -> GET /api/items.
// GET /api/items/count returns the number of stored items as JSON {"count": <integer>}.

// Import of required libraries
import { test, SkyrampClient, checkSchema, getBaseUrl, getValue, uniqueSuffix } from "@skyramp/skyramp";
import assert from "node:assert";

// URL for test requests
const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is shared by every item in the table: run these in order so one test's creates do not move another's count.
test.describe.configure({ mode: "serial" });

type Response = { statusCode: number; responseBody?: string; responseHeaders?: { [name: string]: string } };

function headerValue(response: Response, name: string): string {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((h) => h.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : "";
}

async function getCount(client: SkyrampClient, headers: { [name: string]: string } = {}, path = "/api/items/count") {
    const response: Response = await client.sendRequest({
        url: URL,
        path,
        method: "GET",
        headers,
    });
    assert.strictEqual(response.statusCode, 200, `status code of GET ${path}`);
    const body = JSON.parse(response.responseBody || "null");
    return { response, body, count: body ? body.count : undefined };
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const response: Response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(response.statusCode, 200, "status code of GET /api/items");
    const items = JSON.parse(response.responseBody || "null");
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

async function createItem(client: SkyrampClient, base: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    // Execute Request
    const itemsPostResponse: Response = await client.sendRequest({
        url: URL,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code of POST /api/items");
    assert.strictEqual(getValue(itemsPostResponse, "name"), name, "created item has the name sent");
    return name;
}

// contract test for /api/items/count GET
test("count answers 200 with a JSON object holding only a count field", async () => {
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    // Expected Response Body
    const expectedCountGetResponseBody = `{
        "count": 3
    }`;

    // Execute Request
    const countGetResponse: Response = await client.sendRequest({
        url: URL,
        path: "/api/items/count",
        method: "GET",
        headers: {},
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.ok(headerValue(countGetResponse, "content-type").startsWith("application/json"), "content-type is application/json");
    assert.ok(checkSchema(countGetResponse, expectedCountGetResponseBody), "schema should match");
    const body = JSON.parse(countGetResponse.responseBody || "null");
    assert.ok(body !== null && typeof body === "object" && !Array.isArray(body), "body is a JSON object");
    assert.deepStrictEqual(Object.keys(body), ["count"], "body holds the single key count");
});

test("count is a non-negative integer JSON number, not a string", async () => {
    const client = new SkyrampClient();
    const { count } = await getCount(client);
    assert.strictEqual(typeof count, "number", `count is a number, got ${JSON.stringify(count)}`);
    assert.ok(Number.isInteger(count), "count is an integer");
    assert.ok(count >= 0, "count is not negative");
});

test("count equals the number of items GET /api/items returns", async () => {
    const client = new SkyrampClient();
    const name = await createItem(client, "count-seed");
    const items = await listItems(client);
    const { count } = await getCount(client);
    assert.ok(items.some((item) => item.name === name), "the seeded item is listed");
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
    assert.ok(count >= 1, "count includes the seeded item");
});

// integration test: GET count -> POST /api/items -> GET count -> GET /api/items
test("each created item raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const { count: c0 } = await getCount(client);

    const first = await createItem(client, "count-a");
    const { count: c1 } = await getCount(client);
    assert.strictEqual(c1, c0 + 1, "count rises by one after one create");

    const second = await createItem(client, "count-b");
    const third = await createItem(client, "count-c");
    const { count: c3 } = await getCount(client);
    assert.strictEqual(c3, c0 + 3, "count rises by three after three creates");

    const items = await listItems(client);
    for (const name of [first, second, third]) {
        assert.ok(items.some((item) => item.name === name), `created item ${name} is listed`);
    }
    assert.strictEqual(items.length, c3, "GET /api/items length equals the last count");
});

test("a rejected item creation leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const invalidBodies = ["{}", `{"name":""}`, `{"name":"   "}`, `{"name":5}`, `{"name":null}`];

    for (const body of invalidBodies) {
        const { count: before } = await getCount(client);
        const response: Response = await client.sendRequest({
            url: URL,
            path: "/api/items",
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
        });
        assert.strictEqual(response.statusCode, 400, `status code of POST /api/items ${body}`);
        assert.deepStrictEqual(JSON.parse(response.responseBody || "null"), { error: "name is required" }, `error for ${body}`);
        const { count: after } = await getCount(client);
        assert.strictEqual(after, before, `count unchanged after rejected POST ${body}`);
    }

    const { count: before } = await getCount(client);
    await createItem(client, "count-valid");
    const { count: after } = await getCount(client);
    assert.strictEqual(after, before + 1, "count rises by one after a valid create");
});

test("count is readable without signing in, like GET /api/items", async () => {
    const client = new SkyrampClient();
    const anonymous = await getCount(client);
    assert.strictEqual(typeof anonymous.count, "number", "anonymous count is a number");

    const tampered = await getCount(client, { Cookie: "session=s%3Abad.sig" });
    assert.strictEqual(typeof tampered.count, "number", "count with a tampered cookie is a number");
    assert.strictEqual(tampered.count, anonymous.count, "same count with a tampered session cookie");

    await listItems(client);
});

test("count answers the same with a query string and a trailing slash", async () => {
    const client = new SkyrampClient();
    const plain = await getCount(client);
    const query = await getCount(client, {}, "/api/items/count?x=1");
    const slash = await getCount(client, {}, "/api/items/count/");
    assert.deepStrictEqual(query.body, { count: plain.count }, "query string result");
    assert.deepStrictEqual(slash.body, { count: plain.count }, "trailing slash result");
    assert.ok(Number.isInteger(plain.count), "count is an integer");
});

test("POST to the count route is not found and does not change the count", async () => {
    const client = new SkyrampClient();
    const { count: before } = await getCount(client);
    const response: Response = await client.sendRequest({
        url: URL,
        path: "/api/items/count",
        method: "POST",
    });
    assert.strictEqual(response.statusCode, 404, "status code of POST /api/items/count");
    assert.deepStrictEqual(JSON.parse(response.responseBody || "null"), { error: "Not found" }, "catch-all body");
    const { count: after } = await getCount(client);
    assert.strictEqual(after, before, "count unchanged");
});
