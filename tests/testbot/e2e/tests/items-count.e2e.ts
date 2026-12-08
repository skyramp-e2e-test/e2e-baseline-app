// Started from a Skyramp integration draft (skyramp generate integration rest, Skyramp v1.3.56),
// then strengthened to check GET /api/items/count against the item list it counts.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The SDK's ResponseV2 type does not declare the fields sendRequest fills in.
type Response = {
    statusCode: number;
    responseBody: string;
    responseHeaders: { [name: string]: string };
    cookies?: { [name: string]: string };
};

// These tests read and change the shared item count, so they run one after another.
test.describe.configure({ mode: "serial" });

async function send(client: SkyrampClient, options: Parameters<SkyrampClient["sendRequest"]>[0]): Promise<Response> {
    return (await client.sendRequest(options)) as unknown as Response;
}

async function getCount(client: SkyrampClient, extra: Record<string, unknown> = {}): Promise<number> {
    const countGetResponse = await send(client, {
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...extra,
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body is {\"count\": N}");
    assert.strictEqual(typeof body.count, "number", "count is a JSON number");
    return body.count;
}

async function getItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await send(client, {
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    return JSON.parse(itemsGetResponse.responseBody);
}

async function createItem(client: SkyrampClient, base: string): Promise<Response> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    return send(client, {
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { "Content-Type": "application/json" },
        dataOverride: { name: uniqueSuffix(base) },
    });
}

test("count answers 200 as JSON and equals the length of the item list", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await getItems(client);
    const countGetResponse = await send(client, {
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(countGetResponse.responseHeaders["Content-Type"], /^application\/json/, "content type");
    assert.deepStrictEqual(JSON.parse(countGetResponse.responseBody), { count: items.length });
});

test("count still equals the list length after 20 parallel creates", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await getCount(client);
    const responses = await Promise.all(
        Array.from({ length: 20 }, (_, i) => createItem(client, `count-parallel-${i}`)),
    );
    const created = responses.filter((r) => r.statusCode === 201).length;
    assert.strictEqual(created, 20, "every parallel create answered 201");

    const after = await getCount(client);
    assert.strictEqual(after, before + created, "count rose by the number of 201s");
    const items = await getItems(client);
    assert.strictEqual(after, items.length, "count equals list length");
});

test("count is a non-negative integer JSON number, not a string", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countGetResponse = await send(client, {
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    // The raw JSON has no quotes around the value.
    assert.match(countGetResponse.responseBody, /^\{"count":\d+\}$/, "raw body");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.strictEqual(typeof body.count, "number");
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.ok(body.count >= 0, "count is >= 0");
});

test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    const itemsPostResponse = await createItem(client, "count-test");
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const first = JSON.parse(itemsPostResponse.responseBody);
    assert.ok(first.name.startsWith("count-test"), "created item has the name sent");

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1, "count after one create");

    const secondPostResponse = await createItem(client, "count-test");
    assert.strictEqual(secondPostResponse.statusCode, 201, "status code");
    const second = JSON.parse(secondPostResponse.responseBody);

    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2, "count after two creates");
    const items = await getItems(client);
    assert.strictEqual(c2, items.length, "count equals list length");
    assert.ok(items.some((item) => item.id === first.id && item.name === first.name), "first item listed");
    assert.ok(items.some((item) => item.id === second.id && item.name === second.name), "second item listed");
});

test("a refused create leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const refusedBodies = ["{}", '{"name": "   "}', '{"name": null}', '{"name": 123}', '{"name": ["a"]}'];
    for (const body of refusedBodies) {
        const itemsPostResponse = await send(client, {
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
            headers: { "Content-Type": "application/json" },
        });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: "name is required" }, `error for ${body}`);
        assert.strictEqual(await getCount(client), c0, `count unchanged after ${body}`);
    }
});

test("count is readable without signing in and the same when signed in", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    assert.ok(Number.isInteger(anonymous), "anonymous count is an integer");

    const loginResponse = await send(client, {
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: { email: process.env.SKYRAMP_UI_USERNAME, password: process.env.SKYRAMP_UI_PASSWORD },
    });
    assert.strictEqual(loginResponse.statusCode, 303, "login redirects");
    assert.strictEqual(loginResponse.responseHeaders["Location"], "/items", "login succeeded");
    const session = loginResponse.cookies?.session;
    assert.ok(session, "session cookie set");

    const signedIn = await getCount(client, { cookies: { session } });
    assert.strictEqual(signedIn, anonymous, "same count with a session cookie");
});

test("query parameters do not change the count", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c = await getCount(client);
    const c2 = await getCount(client, { queryParams: { name: "x", limit: 1 } });
    assert.strictEqual(c2, c, "count with ?name=x&limit=1");
});
