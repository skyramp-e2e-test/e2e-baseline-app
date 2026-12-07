// Started from a Skyramp integration draft (skyramp generate integration rest), then
// split into one test per case and given the checks each case expects.
// Covers EWA-7 AC1 (names trimmed when saved) and GET /api/items/count.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count tests compare counts before and after their own create, so this file's tests run one at a time.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

// Items this file creates carry this token, so they can be found (and removed) by name.
function uniqueToken(): string {
    return `tbt${Date.now()}${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`;
}

function authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != "") {
        headers["Authorization"] = "Bearer " + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

async function createItem(client: SkyrampClient, name: string) {
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: JSON.stringify({ name }),
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
}

async function listItems(client: SkyrampClient, headers: Record<string, string> = authHeaders()): Promise<Item[]> {
    const response = await client.sendRequest({ url: URL_localhost, path: "/api/items", method: "GET", headers });
    assert.strictEqual(response.statusCode, 200, "GET /api/items status code");
    return JSON.parse(response.responseBody as string);
}

async function getCount(client: SkyrampClient, headers: Record<string, string> = authHeaders()): Promise<unknown> {
    const response = await client.sendRequest({ url: URL_localhost, path: "/api/items/count", method: "GET", headers });
    assert.strictEqual(response.statusCode, 200, "GET /api/items/count status code");
    const body = JSON.parse(response.responseBody as string);
    assert.deepStrictEqual(Object.keys(body), ["count"], "count body has only the count field");
    return body.count;
}

test("a name with leading, trailing and inner spaces is saved with only the outer spaces removed", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const token = uniqueToken();
    const expected = `Trim ${token} Item`;

    const itemsPostResponse = await createItem(client, `   Trim ${token} Item   `);
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created: Item = JSON.parse(itemsPostResponse.responseBody as string);
    assert.strictEqual(created.name, expected, "name in the create response");
    assert.strictEqual(typeof created.id, "number", "id in the create response");

    const saved = (await listItems(client)).filter((item) => item.id === created.id);
    assert.strictEqual(saved.length, 1, "created item is listed by GET /api/items");
    assert.strictEqual(saved[0].name, expected, "name read back from GET /api/items");
});

test("a name with only leading spaces and one with only trailing spaces are each saved without them", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const token = uniqueToken();

    const leadResponse = await createItem(client, `  Lead ${token}`);
    assert.strictEqual(leadResponse.statusCode, 201, "leading-space create status code");
    const lead: Item = JSON.parse(leadResponse.responseBody as string);
    assert.strictEqual(lead.name, `Lead ${token}`, "leading-space name in the create response");

    const trailResponse = await createItem(client, `Trail ${token}  `);
    assert.strictEqual(trailResponse.statusCode, 201, "trailing-space create status code");
    const trail: Item = JSON.parse(trailResponse.responseBody as string);
    assert.strictEqual(trail.name, `Trail ${token}`, "trailing-space name in the create response");

    const items = await listItems(client);
    assert.deepStrictEqual(
        items.filter((item) => item.id === lead.id).map((item) => item.name),
        [`Lead ${token}`],
        "leading-space item read back from GET /api/items",
    );
    assert.deepStrictEqual(
        items.filter((item) => item.id === trail.id).map((item) => item.name),
        [`Trail ${token}`],
        "trailing-space item read back from GET /api/items",
    );
});

test("count answers without signing in, as a JSON integer equal to the number of listed items", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    // No session cookie and no Authorization header.
    const items = await listItems(client, {});
    const count = await getCount(client, {});
    assert.strictEqual(typeof count, "number", "count is a JSON number, not a string");
    assert.ok(Number.isInteger(count), "count is an integer");
    assert.strictEqual(count, items.length, "count equals the length of GET /api/items");
});

test("creating an item raises the count by exactly one", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const token = uniqueToken();

    const before = (await getCount(client)) as number;
    const itemsPostResponse = await createItem(client, `Count ${token}`);
    assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
    const created: Item = JSON.parse(itemsPostResponse.responseBody as string);
    assert.strictEqual(created.name, `Count ${token}`, "name in the create response");

    const after = await getCount(client);
    assert.strictEqual(after, before + 1, "count after one create");
    const items = await listItems(client);
    assert.strictEqual(after, items.length, "count equals the length of GET /api/items");
    assert.strictEqual(items.filter((item) => item.id === created.id).length, 1, "created item is listed");
});

test("a rejected create with a blank or missing name leaves the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await getCount(client);

    const blankResponse = await createItem(client, "   ");
    assert.strictEqual(blankResponse.statusCode, 400, "whitespace-only name status code");
    assert.deepStrictEqual(
        JSON.parse(blankResponse.responseBody as string),
        { error: "name is required" },
        "whitespace-only name error body",
    );

    const missingResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: "{}",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
    });
    assert.strictEqual(missingResponse.statusCode, 400, "missing name status code");

    const after = await getCount(client);
    assert.strictEqual(after, before, "count after the rejected creates");
});
