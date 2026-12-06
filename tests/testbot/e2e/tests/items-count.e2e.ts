// GET /api/items/count: the item count endpoint.
// Started from a Skyramp integration draft (Skyramp v1.3.56); requests keep the Skyramp client.
//
// The count checks compare exact totals, so the tests in this file run one after another, and
// each reads the count right around its own requests. The app has no DELETE route for items:
// items made here (names count-check-* / count-inc-*) are removed by
// .skyramp/cleanup/items-count-seed.sh, outside the test.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";

const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

type Response = {
  statusCode: number;
  responseBody: string;
  responseHeaders?: { [name: string]: string };
  cookies?: { [name: string]: string };
};

const client = new SkyrampClient();

async function send(options: {
  path: string;
  method: string;
  body?: string;
  dataOverride?: { [name: string]: unknown };
  cookies?: { [name: string]: string };
  formParams?: { [name: string]: string };
}): Promise<Response> {
  return (await client.sendRequest({ url: URL_localhost, ...options } as never)) as unknown as Response;
}

function header(response: Response, name: string): string | undefined {
  const entry = Object.entries(response.responseHeaders || {}).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return entry?.[1];
}

async function getCount(cookies?: { [name: string]: string }): Promise<number> {
  const response = await send({ path: "/api/items/count", method: "GET", cookies });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  const body = JSON.parse(response.responseBody);
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  return body.count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await send({ path: "/api/items", method: "GET" });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody);
}

async function createItem(base: string): Promise<{ id: number; name: string }> {
  const name = uniqueSuffix(base);
  const response = await send({
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: base }),
    dataOverride: { name },
  });
  expect(response.statusCode, `POST /api/items ${name} status`).toBe(201);
  const created = JSON.parse(response.responseBody);
  expect(created.name).toBe(name);
  return created;
}

test.describe.configure({ mode: "serial" });

test.describe("GET /api/items/count", () => {
  test("answers 200 with a JSON object whose only field is a non-negative integer count", async () => {
    const response = await send({ path: "/api/items/count", method: "GET" });

    expect(response.statusCode).toBe(200);
    expect(header(response, "content-type")).toMatch(/^application\/json/);
    const body = JSON.parse(response.responseBody);
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("count equals the number of items GET /api/items lists", async () => {
    const created = await createItem("count-check-");

    const items = await listItems();
    const count = await getCount();

    expect(items.map((item) => item.id)).toContain(created.id);
    expect(count).toBeGreaterThan(0);
    expect(count).toBe(items.length);
  });

  test("count goes up by exactly one for each item created", async () => {
    const c0 = await getCount();

    const first = await createItem("count-inc-");
    expect(await getCount()).toBe(c0 + 1);

    const second = await createItem("count-inc-");
    const third = await createItem("count-inc-");
    const last = await getCount();
    expect(last).toBe(c0 + 3);

    const items = await listItems();
    const ids = items.map((item) => item.id);
    for (const made of [first, second, third]) expect(ids).toContain(made.id);
    expect(items.length).toBe(last);
  });

  test("a refused create (name missing, blank or not a string) does not change the count", async () => {
    const c0 = await getCount();

    for (const body of ["{}", JSON.stringify({ name: "   " }), JSON.stringify({ name: 123 })]) {
      const response = await send({ path: "/api/items", method: "POST", body });
      expect(response.statusCode, `POST /api/items ${body} status`).toBe(400);
      expect(JSON.parse(response.responseBody), `POST /api/items ${body} body`).toEqual({ error: "name is required" });
    }

    expect(await getCount()).toBe(c0);
  });

  test("count is readable without signing in, and the same with a session", async () => {
    const anonymous = await send({ path: "/api/items/count", method: "GET" });
    expect(anonymous.statusCode).toBe(200);
    const anonymousCount = JSON.parse(anonymous.responseBody).count;
    expect(typeof anonymousCount).toBe("number");

    const login = await send({
      path: "/login",
      method: "POST",
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    expect(login.statusCode, "POST /login status").toBe(303);
    const session = login.cookies?.session;
    expect(session, "session cookie from POST /login").toBeTruthy();

    const signedIn = await send({ path: "/api/items/count", method: "GET", cookies: { session: session as string } });
    expect(signedIn.statusCode).toBe(200);
    expect(JSON.parse(signedIn.responseBody)).toEqual({ count: anonymousCount });
  });
});
