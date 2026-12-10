// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count against GET /api/items and POST /api/items.

// Import of required libraries
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests: read only from its variable, so the tests never hit a guessed address.
const URL_localhost = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
if (!URL_localhost) {
    throw new Error("SKYRAMP_TEST_SERVICE_URL_APP is not set: set it to the app's base URL");
}

// The count is a shared total: run these tests one after another so they do not write under each other.
test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

async function send(method: string, path: string, opts: { body?: string; headers?: Record<string, string>; dataOverride?: Record<string, string> } = {}) {
    return client.sendRequest({
        url: URL_localhost,
        path,
        method,
        headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
        ...(opts.body !== undefined ? { body: opts.body } : {}),
        ...(opts.dataOverride ? { dataOverride: opts.dataOverride } : {}),
    });
}

function header(response: any, name: string): string {
    const headers = response.responseHeaders || response.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? String(headers[key]) : "";
}

// Reads GET /api/items/count and checks its contract: 200, JSON, exactly {"count": <non-negative integer>}.
async function readCount(headers?: Record<string, string>): Promise<number> {
    const countGetResponse = await send("GET", "/api/items/count", { headers });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(header(countGetResponse, "content-type"), /^application\/json/, "content type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], "count body has exactly the key count");
    assert.strictEqual(typeof body.count, "number", "count is a JSON number");
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.ok(body.count >= 0, "count is not negative");
    return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
    const itemsGetResponse = await send("GET", "/api/items");
    assert.strictEqual(itemsGetResponse.statusCode, 200, "status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    assert.ok(Array.isArray(items), "GET /api/items returns an array");
    return items;
}

async function createItem(baseName: string) {
    // Request Body
    const itemsPostRequestBody = JSON.stringify({ name: baseName });
    const name = uniqueSuffix(baseName);
    const itemsPostResponse = await send("POST", "/api/items", {
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, "created item keeps the name sent");
    return created as { id: number; name: string };
}

test("count equals the number of items GET /api/items lists", async () => {
    test.setTimeout(30000);
    const items = await listItems();
    const count = await readCount();
    assert.strictEqual(count, items.length, "count equals GET /api/items length");
});

test("count rises by one for each created item and still matches the list", async () => {
    test.setTimeout(30000);
    const c0 = await readCount();

    const first = await createItem("count-a");
    assert.strictEqual(await readCount(), c0 + 1, "count after one create");

    const second = await createItem("count-b");
    const third = await createItem("count-c");
    const c3 = await readCount();
    assert.strictEqual(c3, c0 + 3, "count after three creates");

    const items = await listItems();
    assert.strictEqual(items.length, c3, "count equals GET /api/items length");
    for (const made of [first, second, third]) {
        assert.ok(items.some((i) => i.id === made.id && i.name === made.name), `item ${made.name} is listed`);
    }
});

test("refused creates leave the count unchanged", async () => {
    test.setTimeout(30000);
    const c0 = await readCount();
    for (const body of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
        const itemsPostResponse = await send("POST", "/api/items", { body: JSON.stringify(body) });
        assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${JSON.stringify(body)}`);
        assert.deepStrictEqual(JSON.parse(itemsPostResponse.responseBody), { error: "name is required" }, `error for ${JSON.stringify(body)}`);
    }
    assert.strictEqual(await readCount(), c0, "count after refused creates");
});

test("reading the count twice changes nothing", async () => {
    test.setTimeout(30000);
    const before = await listItems();
    const first = await readCount();
    const second = await readCount();
    const after = await listItems();
    assert.strictEqual(second, first, "second read returns the same count");
    assert.deepStrictEqual(after.map((i) => i.id), before.map((i) => i.id), "list unchanged by reading the count");
    assert.strictEqual(first, after.length, "count equals GET /api/items length");
});

test("count is answered without sign-in and the same with a session", async () => {
    test.setTimeout(30000);
    const token = process.env.SKYRAMP_TEST_TOKEN;
    if (!token) {
        throw new Error("SKYRAMP_TEST_TOKEN is not set: set it to the seeded user's signed session cookie value");
    }
    const anonymous = await readCount();
    const signedIn = await readCount({ Cookie: `session=${token}` });
    assert.strictEqual(signedIn, anonymous, "same count with and without a session");
});

test("POST /api/items/count is the app's JSON 404 and creates nothing", async () => {
    test.setTimeout(30000);
    const c0 = await readCount();
    const countPostResponse = await send("POST", "/api/items/count", { body: JSON.stringify({ name: "x" }) });
    assert.strictEqual(countPostResponse.statusCode, 404, "status code");
    assert.deepStrictEqual(JSON.parse(countPostResponse.responseBody), { error: "Not found" }, "404 body");
    assert.strictEqual(await readCount(), c0, "count after POST /api/items/count");
});
