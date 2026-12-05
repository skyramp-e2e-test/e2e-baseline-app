// Started from a Skyramp draft (skyramp generate integration rest, playwright/javascript) and completed by hand.
// GET /api/items/count and its neighbours under /api/items.
// Items have no delete route, so the items these tests create stay in the database; their names
// start with "items-count-e2e-".

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const NAME_PREFIX = "items-count-e2e";

type Item = { id: number; name: string; created_at: string };

async function getList(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET"
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    const body = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(body), "GET /api/items returns an array");
    return body;
}

async function getCount(client: SkyrampClient, cookies?: { [name: string]: string }): Promise<number> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {})
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
    assert.match(response.responseHeaders["Content-Type"], /^application\/json/);
    const body = JSON.parse(response.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "count body has the single key count");
    assert.strictEqual(typeof body.count, "number", "count is a JSON number, not a string");
    assert.ok(Number.isInteger(body.count), "count is an integer");
    return body.count;
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${NAME_PREFIX}-${base}"
    }`;
    const name = uniqueSuffix(`${NAME_PREFIX}-${base}`);

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": name }
    });

    assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name);
    return created;
}

test.describe("GET /api/items/count", () => {
    test("count equals the number of items GET /api/items lists", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const before = await getList(client);
        const count = await getCount(client);
        const after = await getList(client);

        // No item was written between the two list reads, so the count must match both.
        assert.strictEqual(after.length, before.length, "item list unchanged between reads");
        assert.strictEqual(count, before.length, "count equals the item list length");
    });

    test("count matches the list length once an item exists", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        await createItem(client, "f1");
        const list = await getList(client);
        const count = await getCount(client);

        assert.ok(list.length >= 1);
        assert.strictEqual(count, list.length, "count equals the item list length");
    });

    test("creating an item raises the count by exactly one", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const c0 = await getCount(client);
        const created = await createItem(client, "count-probe");
        const c1 = await getCount(client);
        assert.strictEqual(c1, c0 + 1, "count after one create is one more than before");

        const list = await getList(client);
        assert.ok(list.some((item) => item.id === created.id && item.name === created.name), "created item is listed");
        assert.strictEqual(list.length, c1, "count equals the item list length");

        // Reading the count changes nothing.
        const c2 = await getCount(client);
        assert.strictEqual(c2, c1, "a second read returns the same count");
    });

    test("refused creates leave the count unchanged", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const c0 = await getCount(client);

        // Request Body
        const itemsPost1RequestBody = `{
            "name": "   "
        }`;

        // Execute Request
        const blankResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost1RequestBody
        });
        assert.strictEqual(blankResponse.statusCode, 400, "blank name status code");
        assert.strictEqual(typeof JSON.parse(blankResponse.responseBody).error, "string", "blank name error body");

        const missingResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: "{}"
        });
        assert.strictEqual(missingResponse.statusCode, 400, "missing name status code");
        assert.strictEqual(typeof JSON.parse(missingResponse.responseBody).error, "string", "missing name error body");

        const c1 = await getCount(client);
        assert.strictEqual(c1, c0, "count unchanged after refused creates");
        const list = await getList(client);
        assert.strictEqual(c1, list.length, "count equals the item list length");
    });

    test("count is readable without signing in, and the same when signed in", async () => {
        test.setTimeout(60000);
        const anonymous = new SkyrampClient();
        const anonymousCount = await getCount(anonymous);

        const client = new SkyrampClient();
        const loginResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/login",
            method: "POST",
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME,
                password: process.env.SKYRAMP_UI_PASSWORD
            }
        });
        assert.strictEqual(loginResponse.statusCode, 303, "login status code");
        assert.strictEqual(loginResponse.responseHeaders["Location"], "/items", "login redirects to /items");
        const session = loginResponse.cookies["session"];
        assert.ok(session, "login sets the session cookie");

        const meResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/me",
            method: "GET",
            cookies: { session }
        });
        assert.strictEqual(meResponse.statusCode, 200, "signed in with the session cookie");

        const signedInCount = await getCount(client, { session });
        assert.strictEqual(signedInCount, anonymousCount, "signed-in count equals anonymous count");
    });
});

test.describe("GET /api/items alongside /api/items/count", () => {
    test("item list still returns items ordered by id, including a new one", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const created = await createItem(client, "list-probe");
        const list = await getList(client);

        for (const item of list) {
            assert.deepStrictEqual(Object.keys(item).sort(), ["created_at", "id", "name"]);
        }
        const ids = list.map((item) => item.id);
        assert.deepStrictEqual(ids, [...ids].sort((a, b) => a - b), "ids ascending");
        const listed = list.find((item) => item.id === created.id);
        assert.ok(listed, "created item is listed");
        assert.strictEqual(listed.name, created.name);
        assert.strictEqual(listed.created_at, created.created_at);
    });
});
