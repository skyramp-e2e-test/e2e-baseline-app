// Started from a Skyramp-generated integration draft (Skyramp v1.3.56), then fixed and strengthened.
// GET /api/items/count: returns the number of stored items as JSON {"count": <integer>}.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The requests in this file read and change the shared item count, so they run one after another.
test.describe.configure({ mode: "serial" });

type SkyrampResponse = Awaited<ReturnType<SkyrampClient["sendRequest"]>>;

function header(response: SkyrampResponse, name: string): string {
    const headers = (response as unknown as { responseHeaders?: Record<string, string> }).responseHeaders || {};
    const key = Object.keys(headers).find((h) => h.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : "";
}

function body(response: SkyrampResponse): unknown {
    return JSON.parse(String((response as unknown as { responseBody?: string }).responseBody));
}

async function getCount(client: SkyrampClient, cookies?: Record<string, string>): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(header(countGetResponse, "Content-Type"), /^application\/json/, "content type");
    const countBody = body(countGetResponse) as { count: unknown };
    assert.deepStrictEqual(Object.keys(countBody), ["count"], "body has only the count key");
    assert.strictEqual(typeof countBody.count, "number", "count is a JSON number");
    assert.ok(Number.isInteger(countBody.count), "count is an integer");
    return countBody.count as number;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = body(itemsGetResponse);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items as Array<{ id: number; name: string }>;
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { "Content-Type": "application/json" },
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created = body(itemsPostResponse) as { id: number; name: string };
    assert.strictEqual(created.name, name, "created item name");
    return created;
}

test("count answers 200 with an integer equal to the number of items listed", async () => {
    test.setTimeout(60000);

    // Invocation of Skyramp Client
    const client = new SkyrampClient();
    const items = await listItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count goes up by exactly one for each created item", async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();
    const c0 = await getCount(client);

    const first = await createItem(client, uniqueSuffix("count-probe"));
    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1, "count after one create");

    const second = await createItem(client, uniqueSuffix("count-probe"));
    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2, "count after two creates");

    const items = await listItems(client);
    assert.strictEqual(items.length, c2, "count still equals GET /api/items length");
    const names = items.map((i) => i.name);
    assert.ok(names.includes(first.name), "first created item is listed");
    assert.ok(names.includes(second.name), "second created item is listed");
});

test("a create rejected for a missing or blank name leaves the count unchanged", async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();
    const c0 = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, "status code for missing name");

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
        headers: { "Content-Type": "application/json" },
    });
    assert.strictEqual(itemsPost2Response.statusCode, 400, "status code for blank name");

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0, "count unchanged after rejected creates");
});

test("count needs no sign-in and gives the same count to a signed-in user", async () => {
    test.setTimeout(60000);

    const client = new SkyrampClient();
    const anonymousCount = await getCount(client);

    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: {
            email: process.env.SKYRAMP_UI_USERNAME as string,
            password: process.env.SKYRAMP_UI_PASSWORD as string,
        },
    });
    assert.strictEqual(loginResponse.statusCode, 303, "login status code");
    assert.strictEqual(header(loginResponse, "Location"), "/items", "login succeeded");
    const loginCookies = (loginResponse as unknown as { cookies?: Record<string, string> }).cookies || {};
    assert.ok(loginCookies.session, "session cookie set");

    const signedInCount = await getCount(client, { session: loginCookies.session });
    assert.strictEqual(signedInCount, anonymousCount, "same count with and without a session");
});
