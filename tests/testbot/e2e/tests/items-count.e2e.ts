// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// Checks GET /api/items/count: {"count": N}, N the number of items GET /api/items lists, no sign-in needed.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is a total over all items: run this file's tests one after another so they do not change it under each other.
test.describe.configure({ mode: "serial" });

type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient): Promise<unknown> {
    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    expect(countGetResponse.statusCode, "GET /api/items/count status").toBe(200);
    return JSON.parse(countGetResponse.responseBody);
}

async function getItems(client: SkyrampClient): Promise<Item[]> {
    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    expect(itemsGetResponse.statusCode, "GET /api/items status").toBe(200);
    return JSON.parse(itemsGetResponse.responseBody) as Item[];
}

function expectCountBody(body: unknown, expected: number): void {
    // Body has only the key "count", and its value is a JSON integer equal to the expected number.
    expect(body).toStrictEqual({ count: expected });
    const count = (body as { count: unknown }).count;
    expect(typeof count).toBe("number");
    expect(Number.isInteger(count)).toBe(true);
}

test("count is zero when no items are stored", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await getItems(client);
    // The plan: on a database that already holds items, skip this precondition and rely on the create/count test.
    test.skip(items.length !== 0, `database already holds ${items.length} items; the empty-database case needs a fresh database`);
    expect(items).toEqual([]);

    const body = await getCount(client);
    expectCountBody(body, 0);
});

test("count equals the items listed and rises by one per item created", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = (await getCount(client)) as { count: number };
    const itemsBefore = await getItems(client);
    expectCountBody(before, itemsBefore.length);
    const start = before.count;

    // Request Body
    const nameA = uniqueSuffix("count-item-a");
    const itemsPostRequestBody = `{
        "name": "count-item-a"
    }`;

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name: nameA },
    });
    expect(itemsPostResponse.statusCode, "first create status").toBe(201);
    expect(JSON.parse(itemsPostResponse.responseBody).name).toBe(nameA);

    expectCountBody(await getCount(client), start + 1);

    // Request Body
    const nameB = uniqueSuffix("count-item-b");
    const itemsPost1RequestBody = `{
        "name": "count-item-b"
    }`;

    // Execute Request
    const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPost1RequestBody,
        dataOverride: { name: nameB },
    });
    expect(itemsPost1Response.statusCode, "second create status").toBe(201);
    expect(JSON.parse(itemsPost1Response.responseBody).name).toBe(nameB);

    expectCountBody(await getCount(client), start + 2);

    const itemsAfter = await getItems(client);
    expect(itemsAfter.map((i) => i.name)).toEqual(expect.arrayContaining([nameA, nameB]));
    expectCountBody(await getCount(client), itemsAfter.length);
});

test("refused creates leave the count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = (await getCount(client)) as { count: number };
    const start = before.count;

    const refusedBodies = [`{}`, `{"name":""}`, `{"name":"   "}`, `{"name":123}`];
    for (const itemsPost2RequestBody of refusedBodies) {
        // Execute Request
        const itemsPost2Response = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: itemsPost2RequestBody,
        });
        expect(itemsPost2Response.statusCode, `status for ${itemsPost2RequestBody}`).toBe(400);
        expect(JSON.parse(itemsPost2Response.responseBody), `body for ${itemsPost2RequestBody}`).toStrictEqual({
            error: "name is required",
        });
        expectCountBody(await getCount(client), start);
    }

    const itemsAfter = await getItems(client);
    expect(itemsAfter.length).toBe(start);
    expectCountBody(await getCount(client), itemsAfter.length);
});

test("count is answered without signing in, as the item list is", async () => {
    test.setTimeout(30000);
    // A fresh client carries no session cookie.
    const client = new SkyrampClient();

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
    });
    expect(countGetResponse.requestHeaders?.cookie ?? countGetResponse.requestHeaders?.Cookie).toBeUndefined();
    expect(countGetResponse.statusCode).toBe(200);
    const body = JSON.parse(countGetResponse.responseBody);

    // Execute Request
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    expect(itemsGetResponse.statusCode).toBe(200);
    const items = JSON.parse(itemsGetResponse.responseBody) as Item[];

    expectCountBody(body, items.length);
});
