// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// Checks GET /api/items/count: {"count": <integer>} equal to the number of stored items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP", "http://localhost:3000");

// The count checks compare before/after totals, so this file's tests must not interleave.
test.describe.configure({ mode: "serial" });

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function readCount(client: SkyrampClient, headers: Record<string, string>, path = "/api/items/count"): Promise<number> {
    const countGetResponse = await client.sendRequest({ url: URL_localhost, path, method: "GET", headers });
    assert.strictEqual(countGetResponse.statusCode, 200, `status code of GET ${path}`);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number: ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), `count is an integer: ${countGetResponse.responseBody}`);
    return body.count;
}

async function readItems(client: SkyrampClient, headers: Record<string, string>): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET", headers });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code of GET /api/items");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), `GET /api/items returns an array: ${itemsGetResponse.responseBody}`);
    return items;
}

async function createItem(client: SkyrampClient, headers: Record<string, string>): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const name = uniqueSuffix("count-probe");
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: headers,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, `status code of POST /api/items: ${itemsPostResponse.responseBody}`);
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, "created item carries the name sent");
    return created;
}

test("count is an integer equal to the item list length, without signing in", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    // No Cookie and no Authorization header: the count is public, like GET /api/items.
    const noAuth: Record<string, string> = {};

    const items = await readItems(client, noAuth);
    const countGetResponse = await client.sendRequest({ url: URL_localhost, path: "/api/items/count", method: "GET", headers: noAuth });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(String(countGetResponse.responseHeaders["Content-Type"]), /^application\/json/, "Content-Type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], `body is {"count": N}: ${countGetResponse.responseBody}`);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number, not a string: ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.strictEqual(body.count, items.length, "count equals the length of GET /api/items");
});

test("count rises by exactly one for each created item", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await readCount(client, headers);

    const first = await createItem(client, headers);
    const c1 = await readCount(client, headers);
    assert.strictEqual(c1, c0 + 1, "count after one create is count before + 1");
    const itemsAfterFirst = await readItems(client, headers);
    assert.ok(itemsAfterFirst.some((i) => i.id === first.id && i.name === first.name), "created item is in GET /api/items");
    assert.strictEqual(c1, itemsAfterFirst.length, "count still equals the length of GET /api/items");

    const second = await createItem(client, headers);
    const c2 = await readCount(client, headers);
    assert.strictEqual(c2, c0 + 2, "count after two creates is count before + 2");
    const itemsAfterSecond = await readItems(client, headers);
    assert.ok(itemsAfterSecond.some((i) => i.id === second.id && i.name === second.name), "second item is in GET /api/items");
    assert.strictEqual(c2, itemsAfterSecond.length, "count still equals the length of GET /api/items");
});

test("refused creates leave the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    const c0 = await readCount(client, headers);

    // Request Body
    const itemsPost1RequestBody = `{}`;
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        headers: headers,
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "status code of POST {}");
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" });

    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{"name": "   "}`,
        headers: headers,
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "status code of POST blank name");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

    const c1 = await readCount(client, headers);
    assert.strictEqual(c1, c0, "count after refused creates equals count before");
});

test("count route answers an object and leaves the item list route intact", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const headers = authHeaders();

    for (const path of ["/api/items/count", "/api/items/count/"]) {
        const response = await client.sendRequest({ url: URL_localhost, path, method: "GET", headers });
        assert.strictEqual(response.statusCode, 200, `status code of GET ${path}`);
        const body = JSON.parse(response.responseBody);
        assert.ok(body !== null && typeof body === "object" && !Array.isArray(body), `GET ${path} answers an object: ${response.responseBody}`);
        assert.deepStrictEqual(Object.keys(body), ["count"], `GET ${path} body is {"count": N}`);
        assert.ok(Number.isInteger(body.count), `GET ${path} count is an integer`);
    }

    const items = await readItems(client, headers);
    const count = await readCount(client, headers);
    assert.strictEqual(count, items.length, "GET /api/items still lists every item the count counts");
});
