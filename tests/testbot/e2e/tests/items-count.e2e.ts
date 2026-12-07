// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
// Checks GET /api/items/count: 200 with {"count": n}, n the number of items stored, as a JSON integer.
// POST /api/items has no delete route, so the items these tests create stay in the app (names start "count-").

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Response = { statusCode: number; responseBody: string; responseHeaders: Record<string, string>; cookies: Record<string, string> };

const client = new SkyrampClient();

async function getCount(options: { cookies?: Record<string, string>; queryParams?: Record<string, string | number> } = {}): Promise<Response> {
    return (await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...options,
    })) as Response;
}

function readCount(response: Response): number {
    assert.strictEqual(response.statusCode, 200, `GET /api/items/count status: ${response.responseBody}`);
    const body = JSON.parse(response.responseBody);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number: ${response.responseBody}`);
    return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const response = (await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET" })) as Response;
    assert.strictEqual(response.statusCode, 200, "GET /api/items status");
    return JSON.parse(response.responseBody);
}

async function createItem(name: string): Promise<{ id: number; name: string }> {
    const itemsPostRequestBody = `{
        "name": "count-a-x"
    }`;
    const itemsPostResponse = (await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": name },
    })) as Response;
    assert.strictEqual(itemsPostResponse.statusCode, 201, `POST /api/items status: ${itemsPostResponse.responseBody}`);
    const item = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(item.name, name);
    return item;
}

// Reads the list, the count, then the list again, until no other writer changed the list in between.
async function countAndListLength(): Promise<{ count: number; length: number }> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = await listItems();
        const count = readCount(await getCount());
        const after = await listItems();
        if (before.length === after.length) return { count, length: after.length };
    }
    throw new Error("GET /api/items kept changing while the count was read");
}

test("count route answers 200 with a non-negative integer count as JSON", async () => {
    test.setTimeout(60000);
    const countGetResponse = await getCount();

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(countGetResponse.responseHeaders["Content-Type"], /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"]);
    assert.strictEqual(typeof body.count, "number");
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is not negative`);
});

test("count equals the number of items the list endpoint returns", async () => {
    test.setTimeout(60000);
    const name = uniqueSuffix("count-check");
    const created = await createItem(name);

    const { count, length } = await countAndListLength();
    const items = await listItems();
    assert.ok(items.some((item) => item.id === created.id && item.name === name), `${name} is listed`);
    assert.ok(length >= 1);
    assert.strictEqual(count, length);
});

test("each item created raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const c0 = readCount(await getCount());

    const first = await createItem(uniqueSuffix("count-a"));
    const c1 = readCount(await getCount());
    assert.strictEqual(c1, c0 + 1);

    const second = await createItem(uniqueSuffix("count-a"));
    const c2 = readCount(await getCount());
    assert.strictEqual(c2, c0 + 2);

    const items = await listItems();
    assert.ok(items.some((item) => item.id === first.id), "first item is listed");
    assert.ok(items.some((item) => item.id === second.id), "second item is listed");
    const { count, length } = await countAndListLength();
    assert.strictEqual(count, length);
});

test("refused creates leave the count unchanged", async () => {
    test.setTimeout(60000);
    const c0 = readCount(await getCount());

    for (const body of ["{}", `{"name": "   "}`]) {
        const response = (await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
        })) as Response;
        assert.strictEqual(response.statusCode, 400, `POST /api/items ${body} status`);
        assert.deepStrictEqual(JSON.parse(response.responseBody), { error: "name is required" });
    }

    assert.strictEqual(readCount(await getCount()), c0);
});

test("count is readable without signing in, as when signed in", async () => {
    test.setTimeout(60000);
    const anonymous = await getCount();
    assert.strictEqual(anonymous.statusCode, 200, "status code without a session");

    const loginResponse = (await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: { email: process.env.SKYRAMP_UI_USERNAME, password: process.env.SKYRAMP_UI_PASSWORD },
    })) as Response;
    assert.strictEqual(loginResponse.statusCode, 303, "login status");
    assert.strictEqual(loginResponse.responseHeaders["Location"], "/items", "login succeeded");
    const session = loginResponse.cookies["session"];
    assert.ok(session, "login set a session cookie");

    const signedIn = await getCount({ cookies: { session } });
    assert.strictEqual(signedIn.statusCode, 200, "status code with a session");
    assert.strictEqual(readCount(anonymous), readCount(signedIn));
});

test("query strings on the count route are ignored", async () => {
    test.setTimeout(60000);
    const plain = await getCount();
    const withQuery = await getCount({ queryParams: { foo: "bar", limit: 1 } });

    assert.strictEqual(withQuery.statusCode, 200, "status code with a query string");
    assert.strictEqual(readCount(withQuery), readCount(plain));
});
