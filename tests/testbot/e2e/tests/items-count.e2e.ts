// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items/count, GET /api/items).
// GET /api/items/count must answer {"count": <integer>} with the number of items GET /api/items lists, open to the same callers.
// The app has no route that deletes an item: the items these tests create (named "count-test-...") stay in the table.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type ItemsCount = { count: number };
type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient, cookies?: { [name: string]: string }) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
    return { response, body: JSON.parse(response.responseBody) as ItemsCount };
}

async function listItems(client: SkyrampClient, cookies?: { [name: string]: string }) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody) as Item[];
}

// The count and the list are read as a pair; a pair another writer interleaved with is read again.
async function countAndListTogether(client: SkyrampClient, cookies?: { [name: string]: string }) {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = await listItems(client, cookies);
        const { body } = await getCount(client, cookies);
        const after = await listItems(client, cookies);
        if (before.length === after.length) return { count: body.count, list: after };
    }
    throw new Error("items kept changing while the count was read");
}

async function createItem(client: SkyrampClient, name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "POST /api/items status code");
    const created = JSON.parse(itemsPostResponse.responseBody) as Item;
    assert.strictEqual(created.name, name);
    return created;
}

test.describe("GET /api/items/count", () => {
    test("count equals the number of items GET /api/items lists", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const first = await countAndListTogether(client);
        assert.strictEqual(first.count, first.list.length, "count equals the length of GET /api/items");

        const second = await countAndListTogether(client);
        assert.strictEqual(second.count, second.list.length, "count equals the length of GET /api/items, read again");
    });

    test("count matches the list length once the table holds an item", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const name = uniqueSuffix("count-f1");
        const created = await createItem(client, name);

        const { count, list } = await countAndListTogether(client);
        assert.ok(list.some((item) => item.id === created.id && item.name === name), "created item is listed");
        assert.strictEqual(count, list.length, "count equals the length of GET /api/items");
    });

    test("creating an item raises the count by exactly one", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        // Execute Request
        const { body: before } = await getCount(client);
        const c0 = before.count;

        const name = uniqueSuffix("count-test");
        const created = await createItem(client, name);

        // Execute Request
        const { body: after } = await getCount(client);
        const c1 = after.count;

        // Execute Request
        const list = await listItems(client);

        assert.ok(list.some((item) => item.id === created.id && item.name === name), "created item is listed");
        assert.strictEqual(c1, c0 + 1, "count rose by exactly one");
        assert.strictEqual(c1, list.length, "count equals the new length of GET /api/items");
    });

    test("a refused create leaves the count as it was", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const { body: before } = await getCount(client);
        const c0 = before.count;

        const blank = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: `{"name": "   "}`,
            headers: { "Content-Type": "application/json" },
        });
        assert.strictEqual(blank.statusCode, 400, "blank name is refused");
        assert.deepStrictEqual(JSON.parse(blank.responseBody), { error: "name is required" });

        const missing = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: `{}`,
            headers: { "Content-Type": "application/json" },
        });
        assert.strictEqual(missing.statusCode, 400, "missing name is refused");
        assert.deepStrictEqual(JSON.parse(missing.responseBody), { error: "name is required" });

        const { body: after } = await getCount(client);
        const c1 = after.count;
        const list = await listItems(client);

        assert.ok(!list.some((item) => item.name.trim() === ""), "no blank-named item was stored");
        assert.strictEqual(c1, c0, "count unchanged by refused creates");
        assert.strictEqual(c1, list.length, "count equals the length of GET /api/items");
    });

    test("answers a JSON object whose count is a non-negative integer", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        const { response, body } = await getCount(client);
        const contentType = Object.entries(response.responseHeaders || {})
            .find(([key]) => key.toLowerCase() === "content-type")?.[1] || "";
        assert.ok(contentType.includes("application/json"), `content-type is JSON, got "${contentType}"`);
        assert.deepStrictEqual(Object.keys(body), ["count"], "body is an object with only a count");
        assert.strictEqual(typeof body.count, "number", "count is a number, not a string");
        assert.ok(Number.isInteger(body.count), "count is an integer");
        assert.ok(body.count >= 0, "count is not negative");
    });

    test("needs no sign-in, as GET /api/items needs none", async () => {
        test.setTimeout(60000);
        const client = new SkyrampClient();

        // Without a session cookie: GET /api/items answers 200 (listItems asserts it) and so does the count.
        await listItems(client);
        const { body: anonymous } = await getCount(client);
        assert.strictEqual(typeof anonymous.count, "number", "count without a session is a number");
        assert.ok(Number.isInteger(anonymous.count), "count without a session is an integer");

        // Signed in with the session cookie POST /login sets: the same count.
        const login = await client.sendRequest({
            url: URL_localhost,
            path: "/login",
            method: "POST",
            formParams: {
                email: process.env.SKYRAMP_UI_USERNAME as string,
                password: process.env.SKYRAMP_UI_PASSWORD as string,
            },
        });
        assert.strictEqual(login.statusCode, 303, "login redirects");
        const location = Object.entries(login.responseHeaders || {})
            .find(([key]) => key.toLowerCase() === "location")?.[1];
        assert.strictEqual(location, "/items", "login succeeded");
        const setCookie = Object.entries(login.responseHeaders || {})
            .find(([key]) => key.toLowerCase() === "set-cookie")?.[1] || "";
        const session = /session=([^;]+)/.exec(setCookie);
        assert.ok(session, "login set a session cookie");
        const cookies = { session: decodeURIComponent(session[1]) };

        // Anonymous and signed-in counts read back to back, between two equal list reads, agree.
        for (let attempt = 0; ; attempt++) {
            const before = await listItems(client);
            const { body: anon } = await getCount(client);
            const { body: signedIn } = await getCount(client, cookies);
            const after = await listItems(client, cookies);
            if (before.length !== after.length && attempt < 4) continue;
            assert.strictEqual(before.length, after.length, "items stayed still while the counts were read");
            assert.strictEqual(signedIn.count, anon.count, "signed-in count equals the anonymous count");
            break;
        }
    });
});
