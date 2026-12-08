// GET /api/items/count: answers {"count": n} with n the number of rows in items,
// agreeing with GET /api/items, readable without signing in.
// Started from a Skyramp integration draft (generate integration rest, playwright, javascript).
import { test, expect } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// The count is global to the items table: keep this file's tests in order, one at a time.
test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

async function readCount(headers?: { [name: string]: string }) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items/count",
    method: "GET",
    ...(headers ? { headers } : {}),
  });
  expect(countGetResponse.statusCode, "GET /api/items/count status").toBe(200);
  expect(countGetResponse.responseHeaders?.["Content-Type"] ?? "").toContain("application/json");
  const body = JSON.parse(countGetResponse.responseBody ?? "null");
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return { body: countGetResponse.responseBody, count: body.count as number };
}

async function readListLength() {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "GET",
  });
  expect(itemsGetResponse.statusCode, "GET /api/items status").toBe(200);
  const items = JSON.parse(itemsGetResponse.responseBody ?? "null");
  expect(Array.isArray(items)).toBe(true);
  return items.length as number;
}

test("count is an integer equal to the length of the item list", async () => {
  test.setTimeout(30000);
  const listLength = await readListLength();
  const first = await readCount();
  expect(first.count).toBe(listLength);
  expect(JSON.parse(first.body!)).toEqual({ count: listLength });

  // A read changes nothing.
  const second = await readCount();
  expect(JSON.parse(second.body!)).toEqual({ count: listLength });
  expect(await readListLength()).toBe(listLength);
});

test("count rises by one for each created item and matches the list", async () => {
  test.setTimeout(30000);
  const c0 = (await readCount()).count;

  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe"
  }`;
  const jsonName = uniqueSuffix("count-probe");
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: itemsPostRequestBody,
    dataOverride: { name: jsonName },
  });
  expect(itemsPostResponse.statusCode).toBe(201);
  expect(JSON.parse(itemsPostResponse.responseBody!).name).toBe(jsonName);

  const c1 = (await readCount()).count;
  const listLength = await readListLength();
  expect(c1).toBe(c0 + 1);
  expect(c1).toBe(listLength);

  // A form-encoded create is counted too.
  const formName = uniqueSuffix("count-form");
  const formPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    formParams: { name: formName },
  });
  expect(formPostResponse.statusCode).toBe(201);
  expect(JSON.parse(formPostResponse.responseBody!).name).toBe(formName);

  const c2 = (await readCount()).count;
  expect(c2).toBe(c1 + 1);
  expect(c2).toBe(await readListLength());
});

test("count is unchanged by a create refused with 400", async () => {
  test.setTimeout(30000);
  const refusedBodies = [`{}`, `{"name": ""}`, `{"name": "   "}`, `{"name": null}`, `{"name": 5}`];
  for (const itemsPost1RequestBody of refusedBodies) {
    const before = (await readCount()).count;
    const itemsPost1Response = await client.sendRequest({
      url: URL_localhost,
      path: "/api/items",
      method: "POST",
      body: itemsPost1RequestBody,
      headers: { "Content-Type": "application/json" },
    });
    expect(itemsPost1Response.statusCode, `POST ${itemsPost1RequestBody}`).toBe(400);
    expect(JSON.parse(itemsPost1Response.responseBody!)).toEqual({ error: "name is required" });
    const after = (await readCount()).count;
    expect(after, `count after refused ${itemsPost1RequestBody}`).toBe(before);
  }

  // The count still moves on a valid create, so a stuck count does not pass.
  const before = (await readCount()).count;
  const validName = uniqueSuffix("count-valid");
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/api/items",
    method: "POST",
    body: `{"name": "count-valid"}`,
    dataOverride: { name: validName },
  });
  expect(itemsPostResponse.statusCode).toBe(201);
  expect((await readCount()).count).toBe(before + 1);
});

test("count is readable without signing in and the same for every caller", async () => {
  test.setTimeout(30000);
  const anonymous = await readCount();

  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: "/login",
    method: "POST",
    formParams: {
      email: process.env.SKYRAMP_UI_USERNAME!,
      password: process.env.SKYRAMP_UI_PASSWORD!,
    },
  });
  expect(loginResponse.statusCode).toBe(303);
  const session = loginResponse.cookies?.session;
  expect(session, "session cookie from sign-in").toBeTruthy();

  const signedIn = await readCount({ Cookie: `session=${session}` });
  const tampered = await readCount({ Cookie: "session=s%3Aevil.bad" });

  expect(JSON.parse(signedIn.body!)).toEqual(JSON.parse(anonymous.body!));
  expect(JSON.parse(tampered.body!)).toEqual(JSON.parse(anonymous.body!));
  expect(JSON.parse(anonymous.body!)).toEqual({ count: anonymous.count });
});
