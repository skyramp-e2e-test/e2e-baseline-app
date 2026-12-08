// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, POST /api/items, GET /api/items).
//
// Checks GET /api/items/count: a public endpoint answering {"count": N}, N being the number of
// stored items as a JSON integer, kept in step with GET /api/items and POST /api/items.
//
// The app has no route to delete an item, so the items these tests create stay behind
// (all named "count-test-..."). The tests in this file run one after another so the
// count deltas they check are their own; another process creating items at the same
// time would shift them.

import { expect } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

test.describe.configure({ mode: "serial" });

type Client = InstanceType<typeof SkyrampClient>;

async function getCount(client: Client, cookies?: Record<string, string>) {
    // Execute Request
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items/count",
        method: "GET",
        ...(cookies ? { cookies } : {}),
    });
    return response;
}

async function readCount(client: Client): Promise<number> {
    const response = await getCount(client);
    expect(response.statusCode, "GET /api/items/count status").toBe(200);
    const body = JSON.parse(response.responseBody);
    return body.count;
}

async function listItems(client: Client): Promise<Array<{ id: number; name: string }>> {
    // Execute Request
    const response = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "GET",
    });
    expect(response.statusCode, "GET /api/items status").toBe(200);
    const items = JSON.parse(response.responseBody);
    expect(Array.isArray(items)).toBe(true);
    return items;
}

async function createItem(client: Client, name: string) {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-test-1"
    }`;

    // Execute Request
    return client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
}

function header(headers: Record<string, string> | undefined, name: string): string {
    const entry = Object.entries(headers ?? {}).find(([key]) => key.toLowerCase() === name);
    return entry ? String(entry[1]) : "";
}

test("count equals the number of items GET /api/items lists", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const response = await getCount(client);

    expect(response.statusCode).toBe(200);
    expect(header(response.responseHeaders, "content-type")).toContain("application/json");
    const body = JSON.parse(response.responseBody);
    expect(Object.keys(body)).toEqual(["count"]);
    expect(body.count).toBe(items.length);
});

test("count is a non-negative JSON integer, not a string", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const response = await getCount(client);
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.responseBody);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
    // The raw body carries a bare number: {"count":7}, never {"count":"7"}.
    expect(response.responseBody).toMatch(/"count"\s*:\s*\d+\s*[,}]/);
});

test("creating an item raises the count by exactly one each time", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const firstName = uniqueSuffix("count-test-1");
    const first = await createItem(client, firstName);
    expect(first.statusCode).toBe(201);
    expect(JSON.parse(first.responseBody).name).toBe(firstName);

    const c1 = await readCount(client);
    expect(c1).toBe(c0 + 1);
    const afterFirst = await listItems(client);
    expect(afterFirst.map((item) => item.name)).toContain(firstName);
    expect(c1).toBe(afterFirst.length);

    const secondName = uniqueSuffix("count-test-2");
    const second = await createItem(client, secondName);
    expect(second.statusCode).toBe(201);
    expect(JSON.parse(second.responseBody).name).toBe(secondName);

    const c2 = await readCount(client);
    expect(c2).toBe(c0 + 2);
    const afterSecond = await listItems(client);
    expect(afterSecond.map((item) => item.name)).toContain(secondName);
    expect(c2).toBe(afterSecond.length);
});

test("a refused create leaves the count unchanged", async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    // Execute Request
    const blank = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{"name": "   "}`,
    });
    expect(blank.statusCode).toBe(400);
    expect(JSON.parse(blank.responseBody)).toEqual({ error: "name is required" });

    // Execute Request
    const missing = await client.sendRequest({
        url: URL_localhost,
        path: "/api/items",
        method: "POST",
        body: `{}`,
    });
    expect(missing.statusCode).toBe(400);
    expect(JSON.parse(missing.responseBody)).toEqual({ error: "name is required" });

    const c1 = await readCount(client);
    expect(c1).toBe(c0);
    expect(c1).toBe((await listItems(client)).length);
});

test("count is readable without a session and the same with one", async ({ request }) => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);
    expect(anonymous.statusCode).toBe(200);
    const anonymousBody = JSON.parse(anonymous.responseBody);
    expect(Object.keys(anonymousBody)).toEqual(["count"]);
    expect(Number.isInteger(anonymousBody.count)).toBe(true);

    // Sign in as the test user the app seeds at startup.
    const login = await request.post(`${URL_localhost}/login`, {
        form: { email: process.env.SKYRAMP_UI_USERNAME ?? "", password: process.env.SKYRAMP_UI_PASSWORD ?? "" },
        maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    expect(login.headers()["location"]).toBe("/items");
    const sessionCookie = login
        .headersArray()
        .filter((h) => h.name.toLowerCase() === "set-cookie")
        .map((h) => /^session=([^;]+)/.exec(h.value))
        .find((m) => m !== null);
    expect(sessionCookie, "session cookie from POST /login").toBeTruthy();
    const session = decodeURIComponent(sessionCookie![1]);

    // The cookie is a working session: the app knows who is signed in with it.
    // Execute Request
    const me = await client.sendRequest({
        url: URL_localhost,
        path: "/api/me",
        method: "GET",
        cookies: { session },
    });
    expect(me.statusCode).toBe(200);
    expect(JSON.parse(me.responseBody)).toEqual({ email: process.env.SKYRAMP_UI_USERNAME });

    const signedIn = await getCount(client, { session });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody)).toEqual({ count: anonymousBody.count });
});
