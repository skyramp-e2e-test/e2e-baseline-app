// GET /api/items/count on an empty items table. Runs only where the test owns a fresh database
// (GET /api/items returns []); on a shared app the "count matches the list length" test covers the same rule.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";

const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

test("count is zero when no items are stored", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    assert.strictEqual(itemsGetResponse.statusCode, 200, "GET /api/items status code");
    const items = JSON.parse(itemsGetResponse.responseBody);
    test.skip(items.length !== 0, "needs a fresh database with no items");

    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    assert.strictEqual(countGetResponse.statusCode, 200, "GET /api/items/count status code");
    assert.deepStrictEqual(JSON.parse(countGetResponse.responseBody), { count: 0 });
});
