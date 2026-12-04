// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: answers {"count": <integer>}, the number of items stored.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The items API has no delete route, so the items these tests create stay in the app (named "count-probe-*").
// Tests in this file run in order in one worker; they compare the shared count before and after their own writes.
test.describe.configure({ mode: "serial" });

type CountResponse = { statusCode: number; responseBody: string; responseHeaders: Record<string, string> };

function header(response: CountResponse, name: string): string {
    const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name);
    const value = key ? (response.responseHeaders as Record<string, unknown>)[key] : "";
    return Array.isArray(value) ? value.join(",") : String(value ?? "");
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET" });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody);
}

async function readCount(client: SkyrampClient): Promise<number> {
    const response = await client.sendRequest({ url: URL_localhost, path: "/api/items/count", method: "GET" });
    assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
    return JSON.parse(response.responseBody).count;
}

test("count answers 200 JSON {count} equal to the number of items listed, without sign-in", async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client (it sends no session cookie)
    const client = new SkyrampClient();

    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "unauthenticated GET /api/items status code");
    const listed = JSON.parse(itemsGetResponse.responseBody);

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "unauthenticated GET /api/items/count status code");
    assert.match(header(countGetResponse, "content-type"), /^application\/json/, "content type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body keys");
    assert.strictEqual(body.count, listed.length, "count equals GET /api/items length");
});

test("count is a non-negative JSON integer, not a string", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, "number", `count type of ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), `count is an integer: ${countGetResponse.responseBody}`);
    assert.ok(body.count >= 0, `count is not negative: ${countGetResponse.responseBody}`);
    assert.match(countGetResponse.responseBody, /^\{"count":\d+\}$/, "raw JSON body");
});

test("creating an item raises the count by exactly one each time", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countBefore = await readCount(client);

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const firstName = uniqueSuffix("count-probe");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": firstName }
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "first POST /api/items status code");
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, firstName, "first created name");

    // Execute Request
    const countGet1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGet1Response.statusCode, 200, "status code");
    assert.strictEqual(JSON.parse(countGet1Response.responseBody).count, countBefore + 1, "count after one create");

    const secondName = uniqueSuffix("count-probe");
    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": secondName }
    });
    assert.strictEqual(itemsPost2Response.statusCode, 201, "second POST /api/items status code");

    const countAfter = await readCount(client);
    assert.strictEqual(countAfter, countBefore + 2, "count after two creates");

    const listed = await listItems(client);
    assert.strictEqual(countAfter, listed.length, "count equals GET /api/items length");
    assert.deepStrictEqual(
        listed.filter((item) => item.name === firstName || item.name === secondName).map((item) => item.name),
        [firstName, secondName],
        "both created items are listed"
    );
});

test("rejected creates with a missing or blank name leave the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countBefore = await readCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "POST {} status code");
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: "name is required" }, "POST {} body");

    // Request Body
    const itemsPost2RequestBody = `{
        "name": "   "
    }`;

    // Execute Request
    const itemsPost2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost2RequestBody
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "POST blank name status code");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" }, "POST blank name body");

    // Execute Request
    const countGet2Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET"
    });
    assert.strictEqual(countGet2Response.statusCode, 200, "status code");
    assert.strictEqual(JSON.parse(countGet2Response.responseBody).count, countBefore, "count after rejected creates");
});
