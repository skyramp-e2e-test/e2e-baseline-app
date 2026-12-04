// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: answers the number of items stored as JSON {"count": <integer>}.
//
// Items have no delete route, so the items these tests create (named "count-probe-<run-unique suffix>") stay in the app.
// The count is app-wide: the tests in this file run in order in one worker (the package's config is not fullyParallel).

import { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

function authHeaders(): { [name: string]: string } {
    const token = process.env.SKYRAMP_TEST_TOKEN;
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readCount(client: SkyrampClient, path = "/api/items/count"): Promise<number> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path,
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, `status code of GET ${path}`);
    const count = getValue(response, "count");
    assert.strictEqual(typeof count, "number", `count is a number, got ${JSON.stringify(count)}`);
    assert.ok(Number.isInteger(count), `count is an integer, got ${count}`);
    return count;
}

async function readItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: authHeaders(),
    });
    assert.strictEqual(response.statusCode, 200, "status code of GET /api/items");
    const items = JSON.parse(response.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items answers a list");
    return items;
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code of POST /api/items");
    assert.strictEqual(getValue(itemsPostResponse, "name"), name, "created item's name");
    return JSON.parse(itemsPostResponse.responseBody);
}

// Signs in as the run's login (SKYRAMP_UI_USERNAME / SKYRAMP_UI_PASSWORD) and returns the session cookie value.
async function signIn(): Promise<string> {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, "SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD are set");
    const response = await fetch(`${URL_localhost}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email, password }).toString(),
        redirect: "manual",
    });
    assert.strictEqual(response.status, 303, "status code of POST /login");
    assert.strictEqual(response.headers.get("location"), "/items", "sign-in redirects to /items");
    const match = /(?:^|,\s*)session=([^;]+)/.exec(response.headers.get("set-cookie") || "");
    assert.ok(match, "sign-in sets the session cookie");
    return match[1];
}

test("count answers 200 with an integer equal to the number of listed items", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const items = await readItems(client);
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: authHeaders(),
    });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    const contentType = countGetResponse.responseHeaders?.["Content-Type"] ?? countGetResponse.responseHeaders?.["content-type"];
    assert.match(String(contentType), /^application\/json/, "Content-Type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "body has only the count key");
    assert.strictEqual(typeof body.count, "number", "count is a number, not a string");
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.strictEqual(body.count, items.length, "count equals the length of GET /api/items");
});

test("count rises by exactly one for each item created", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const firstName = uniqueSuffix("count-probe-1");
    const first = await createItem(client, firstName);
    const c1 = await readCount(client);
    assert.strictEqual(c1, c0 + 1, "count after one create");

    const secondName = uniqueSuffix("count-probe-2");
    const second = await createItem(client, secondName);
    const c2 = await readCount(client);
    assert.strictEqual(c2, c0 + 2, "count after a second create");

    const items = await readItems(client);
    assert.ok(items.some((i) => i.id === first.id && i.name === firstName), "first created item is listed");
    assert.ok(items.some((i) => i.id === second.id && i.name === secondName), "second created item is listed");
    assert.strictEqual(c2, items.length, "count equals the length of GET /api/items");
});

test("a rejected create leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: itemsPost1RequestBody,
    });

    assert.strictEqual(itemsPost1Response.statusCode, 400, "status code for a missing name");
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
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: itemsPost2RequestBody,
    });

    assert.strictEqual(itemsPost2Response.statusCode, 400, "status code for a blank name");
    assert.deepStrictEqual(JSON.parse(itemsPost2Response.responseBody), { error: "name is required" });

    const c1 = await readCount(client);
    assert.strictEqual(c1, c0, "count after two rejected creates");
    const items = await readItems(client);
    assert.strictEqual(c1, items.length, "count equals the length of GET /api/items");
});

test("count is readable without signing in, and the same when signed in", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    // No Cookie header (and no Authorization header): the count is public, as GET /api/items is.
    const anonymousResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(anonymousResponse.statusCode, 200, "status code without a session cookie");
    const anonymousCount = getValue(anonymousResponse, "count");
    assert.strictEqual(typeof anonymousCount, "number", "count is a number");
    assert.ok(Number.isInteger(anonymousCount), "count is an integer");

    const session = await signIn();
    const signedInResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: { Cookie: `session=${session}` },
    });
    assert.strictEqual(signedInResponse.statusCode, 200, "status code with a session cookie");
    assert.strictEqual(getValue(signedInResponse, "count"), anonymousCount, "same count signed in");
});

test("query strings do not change the count", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);
    const c1 = await readCount(client, "/api/items/count?limit=1&name=x");
    assert.strictEqual(c1, c0, "count with ?limit=1&name=x");
});
