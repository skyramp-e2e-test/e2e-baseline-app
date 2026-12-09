// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest, playwright/javascript),
// then fixed and strengthened for GET /api/items/count.

import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: it must hold the address or login this test uses`);
  return value;
}

// URL for test requests
const URL_APP = requiredEnv("SKYRAMP_TEST_SERVICE_URL_APP");

const client = new SkyrampClient();

async function getCount(queryParams?: { [name: string]: string[] }): Promise<number> {
  const response = await client.sendRequest({
    url: URL_APP,
    path: "/api/items/count",
    method: "GET",
    ...(queryParams ? { queryParams } : {}),
  });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody as string);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({ url: URL_APP, path: "/api/items", method: "GET" });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody as string);
}

// The count is a property of the whole items table, so these steps run one after another.
test.describe.configure({ mode: "serial" });

test.describe("GET /api/items/count", () => {
  test("answers 200 with a JSON integer count equal to the item list length", async () => {
    const items = await listItems();

    const response = await client.sendRequest({ url: URL_APP, path: "/api/items/count", method: "GET" });

    expect(response.statusCode).toBe(200);
    const contentType = Object.entries(response.responseHeaders || {}).find(([k]) => k.toLowerCase() === "content-type");
    expect(contentType?.[1]).toContain("application/json");
    const body = JSON.parse(response.responseBody as string);
    expect(body).toEqual({ count: items.length });
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
  });

  test("raises the count by exactly one for each item created", async () => {
    const c0 = await getCount();

    // Request Body
    const itemsPostRequestBody = `{
        "name": "count-probe-a"
    }`;
    const nameA = uniqueSuffix("count-probe-a");
    const itemsPostResponse = await client.sendRequest({
      url: URL_APP,
      path: "/api/items",
      method: "POST",
      body: itemsPostRequestBody,
      dataOverride: { name: nameA },
    });
    expect(itemsPostResponse.statusCode).toBe(201);
    expect(JSON.parse(itemsPostResponse.responseBody as string).name).toBe(nameA);

    expect(await getCount()).toBe(c0 + 1);

    const nameB = uniqueSuffix("count-probe-b");
    const itemsPost2Response = await client.sendRequest({
      url: URL_APP,
      path: "/api/items",
      method: "POST",
      body: JSON.stringify({ name: `  ${nameB}  ` }),
    });
    expect(itemsPost2Response.statusCode).toBe(201);

    const c2 = await getCount();
    expect(c2).toBe(c0 + 2);
    const items = await listItems();
    expect(items.map((i) => i.name)).toEqual(expect.arrayContaining([nameA, nameB]));
    expect(c2).toBe(items.length);
  });

  test("does not change the count when a create is rejected", async () => {
    const c0 = await getCount();

    for (const body of [`{}`, `{"name": "   "}`, `{"name": 123}`]) {
      const response = await client.sendRequest({ url: URL_APP, path: "/api/items", method: "POST", body });
      expect(response.statusCode, `POST /api/items ${body}`).toBe(400);
      expect(JSON.parse(response.responseBody as string)).toEqual({ error: "name is required" });
    }

    expect(await getCount()).toBe(c0);
  });

  test("is readable without signing in, the same as when signed in", async () => {
    const anonymous = await client.sendRequest({ url: URL_APP, path: "/api/items/count", method: "GET" });
    expect(anonymous.statusCode).toBe(200);
    const anonymousCount = JSON.parse(anonymous.responseBody as string).count;

    // Sign in with the form the login page posts, without following the redirect, to keep the session cookie.
    const login = await fetch(new URL("/login", URL_APP), {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        email: requiredEnv("SKYRAMP_UI_USERNAME"),
        password: requiredEnv("SKYRAMP_UI_PASSWORD"),
      }).toString(),
    });
    expect(login.status).toBe(303);
    expect(login.headers.get("location")).toBe("/items");
    const sessionCookie = (login.headers.get("set-cookie") || "").split(";")[0];
    expect(sessionCookie).toMatch(/^session=/);

    const signedIn = await client.sendRequest({
      url: URL_APP,
      path: "/api/items/count",
      method: "GET",
      headers: { Cookie: sessionCookie },
    });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody as string)).toEqual({ count: anonymousCount });
  });

  test("ignores query parameters", async () => {
    const c = await getCount();

    const countGet2Response = await client.sendRequest({
      url: URL_APP,
      path: "/api/items/count",
      method: "GET",
      queryParams: {
        limit: ["1"],
        name: ["x"],
      },
    });

    expect(countGet2Response.statusCode).toBe(200);
    expect(JSON.parse(countGet2Response.responseBody as string)).toEqual({ count: c });
  });
});
