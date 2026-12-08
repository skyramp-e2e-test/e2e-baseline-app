// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET list)
// and extended to the contract of GET /api/items/count: {"count": <integer>} equal to the items stored.
//
// The items API has no delete route, so the items these tests create stay in the app; every name
// starts with "count-" and carries a run-unique suffix.
//
// Tests in this file run one after another in a single worker (the package does not set
// fullyParallel), so no other test of this file writes items between a test's reads.

import { expect } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

const client = new SkyrampClient();

// The count route needs no sign-in: these requests carry no cookie.
const headers: Record<string, string> = {};

type Item = { id: number; name: string; created_at: string };

async function readCount(): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers,
    });
    expect(countGetResponse.statusCode, "GET /api/items/count status").toBe(200);
    const count = getValue(countGetResponse, "count");
    expect(typeof count, "count is a JSON number").toBe("number");
    expect(Number.isInteger(count), "count is an integer").toBe(true);
    return count;
}

async function listItems(): Promise<Item[]> {
    const itemsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
        headers: headers,
    });
    expect(itemsGetResponse.statusCode, "GET /api/items status").toBe(200);
    const items = JSON.parse(itemsGetResponse.responseBody);
    expect(Array.isArray(items), "GET /api/items answers an array").toBe(true);
    return items;
}

async function createItem(name: string) {
    // Request Body
    const itemsPostRequestBody = JSON.stringify({ name });
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        headers: { ...headers, "Content-Type": "application/json" },
    });
}

async function createItemOk(name: string): Promise<Item> {
    const itemsPostResponse = await createItem(name);
    expect(itemsPostResponse.statusCode, `POST /api/items ${name} status`).toBe(201);
    const item = JSON.parse(itemsPostResponse.responseBody);
    expect(item.name).toBe(name);
    return item;
}

function headerValue(response: { responseHeaders?: Record<string, string> }, name: string): string {
    const entries = Object.entries(response.responseHeaders || {});
    const found = entries.find(([key]) => key.toLowerCase() === name.toLowerCase());
    return found ? String(found[1]) : "";
}

test("count answers 200 with a non-negative integer count as its only field", async () => {
    test.setTimeout(60000);

    // Execute Request
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers,
    });

    expect(countGetResponse.statusCode, "status code").toBe(200);
    expect(headerValue(countGetResponse, "content-type")).toContain("application/json");
    const body = JSON.parse(countGetResponse.responseBody);
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count equals the number of items the list returns", async () => {
    test.setTimeout(60000);

    const name = uniqueSuffix("count-check");
    const created = await createItemOk(name);

    const items = await listItems();
    const count = await readCount();

    expect(items.map((item) => item.id)).toContain(created.id);
    expect(count).toBe(items.length);
});

test("count goes up by exactly one per created item", async () => {
    test.setTimeout(60000);

    const before = await readCount();

    const first = uniqueSuffix("count-inc") + "-1";
    await createItemOk(first);
    expect(await readCount()).toBe(before + 1);

    const second = uniqueSuffix("count-inc") + "-2";
    await createItemOk(second);
    expect(await readCount()).toBe(before + 2);

    const names = (await listItems()).map((item) => item.name);
    expect(names).toContain(first);
    expect(names).toContain(second);
});

test("creations the API refuses leave the count unchanged", async () => {
    test.setTimeout(60000);

    const before = await readCount();

    for (const body of ["{}", JSON.stringify({ name: "   " }), JSON.stringify({ name: 123 })]) {
        const refused = await client.sendRequest({
            url: URL_localhost,
            path: "/api/items",
            method: "POST",
            body: body,
            headers: { ...headers, "Content-Type": "application/json" },
        });
        expect(refused.statusCode, `POST /api/items ${body} status`).toBe(400);
        expect(JSON.parse(refused.responseBody), `POST /api/items ${body} body`).toEqual({ error: "name is required" });
    }

    expect(await readCount()).toBe(before);
});

test("count is the same signed out and signed in", async () => {
    test.setTimeout(60000);

    // The seeded test user's sign-in comes from the run's login variables.
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) {
        throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must hold the app's test user sign-in");
    }

    const loginResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/login",
        method: "POST",
        formParams: { email, password },
        headers: {},
    });
    const setCookie = headerValue(loginResponse, "set-cookie");
    const session = (loginResponse.cookies || {})["session"] || (/session=([^;]+)/.exec(setCookie) || [])[1];
    expect(session, "POST /login sets the session cookie").toBeTruthy();

    const signedOut = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: headers,
    });
    const signedIn = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        headers: { ...headers, Cookie: `session=${session}` },
    });

    expect(signedOut.statusCode).toBe(200);
    expect(signedIn.statusCode).toBe(200);
    const signedOutCount = getValue(signedOut, "count");
    expect(Number.isInteger(signedOutCount)).toBe(true);
    expect(getValue(signedIn, "count")).toBe(signedOutCount);
});

test("items list still answers ordered by id and other methods on the count route are not found", async () => {
    test.setTimeout(60000);

    await createItemOk(uniqueSuffix("count-order"));
    const items = await listItems();
    expect(items.length).toBeGreaterThan(0);
    const ids = items.map((item) => item.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));

    const countPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "POST",
        body: "{}",
        headers: { ...headers, "Content-Type": "application/json" },
    });
    expect(countPostResponse.statusCode).toBe(404);
    expect(JSON.parse(countPostResponse.responseBody)).toEqual({ error: "Not found" });
});

test("count matches the list after concurrent creates", async () => {
    test.setTimeout(60000);

    const before = await readCount();

    const prefix = uniqueSuffix("count-par");
    const names = Array.from({ length: 10 }, (_unused, i) => `${prefix}-${i}`);
    const responses = await Promise.all(names.map((name) => createItem(name)));
    const accepted = responses.filter((response) => response.statusCode === 201).length;

    const count = await readCount();
    const items = await listItems();

    expect(count).toBe(before + accepted);
    expect(count).toBe(items.length);
    const listedNames = items.map((item) => item.name);
    for (const name of names) {
        expect(listedNames).toContain(name);
    }
});
