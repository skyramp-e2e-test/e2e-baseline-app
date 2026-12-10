// Started from a Skyramp-generated integration test (Skyramp v1.3.56) and extended to the
// GET /api/items/count cases: the count must equal the item list's length, be a JSON integer,
// rise by exactly the number of items created, stay put on a refused create and be public.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set: it must hold the value these tests need`);
    return value;
}

// URL for test requests
const URL_localhost = requireEnv("SKYRAMP_TEST_SERVICE_URL_APP");

// Counts are global to the items table: run this file's tests one at a time.
test.describe.configure({ mode: "serial" });

// The app has no route to delete an item, so items these tests create stay behind,
// all named "count-probe-...".

function headerValue(headers: Record<string, unknown>, name: string): string {
    const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
    if (!key) return "";
    const v = headers[key];
    return Array.isArray(v) ? v.join(", ") : String(v);
}

async function getCount(client: SkyrampClient, headers?: Record<string, string>) {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers,
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(headerValue(countGetResponse.responseHeaders, "content-type"), /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body is {count}");
    return body.count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

async function createItem(client: SkyrampClient) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe"
    }`;
    const name = uniqueSuffix("count-probe");

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test("count equals the number of items the list returns", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const count = await getCount(client);
    assert.strictEqual(count, items.length);
});

test("count is a non-negative JSON integer, not a string", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const count = JSON.parse(countGetResponse.responseBody).count;
    assert.strictEqual(typeof count, "number");
    assert.ok(Number.isInteger(count), `count ${count} is an integer`);
    assert.ok(count >= 0, `count ${count} is non-negative`);
});

test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const created = await createItem(client);
    const c1 = await getCount(client);
    assert.strictEqual(c1, c0 + 1);

    const items = await listItems(client);
    assert.strictEqual(items.length, c1);
    assert.ok(items.some((i) => i.id === created.id && i.name === created.name), "created item is listed");
});

test("creating three items raises the count by three and it still matches the list", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);
    const created = [];
    for (let i = 0; i < 3; i++) created.push(await createItem(client));
    assert.strictEqual(new Set(created.map((c) => c.name)).size, 3, "three distinct names");

    const c1 = await getCount(client);
    const items = await listItems(client);
    assert.strictEqual(c1, c0 + 3);
    assert.strictEqual(items.length, c1);
    for (const c of created) {
        assert.ok(items.some((i) => i.id === c.id && i.name === c.name), `${c.name} is listed`);
    }
});

test("a refused create leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    for (const body of ["{}", `{"name": "   "}`]) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body,
        });
        assert.strictEqual(refused.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(refused.responseBody), { error: "name is required" });
    }

    const c1 = await getCount(client);
    assert.strictEqual(c1, c0);
});

test("count is readable without signing in, the same as when signed in", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const cookie = { Cookie: `session=${requireEnv("SKYRAMP_TEST_TOKEN")}` };

    // The cookie signs the test user in.
    const me = await client.sendRequest({ url: URL_localhost, path: "/api/me", method: "GET", headers: cookie });
    assert.strictEqual(me.statusCode, 200, "signed-in /api/me status code");

    const anonymous = await getCount(client);
    const signedIn = await getCount(client, cookie);
    assert.strictEqual(signedIn, anonymous);
});
