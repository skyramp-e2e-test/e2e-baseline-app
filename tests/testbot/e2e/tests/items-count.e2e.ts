// Started from a Skyramp-generated integration test (Skyramp v1.3.56), then fitted to
// GET /api/items/count: it answers {"count": <integer>}, the number of stored items.
import { test, expect, request as playwrightRequest } from "@playwright/test";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

// These tests compare the count with the item list and with what they create, so they
// run one after another rather than beside each other.
test.describe.configure({ mode: "serial" });

const client = new SkyrampClient();

type SendOptions = Parameters<SkyrampClient["sendRequest"]>[0];
type Response = Awaited<ReturnType<SkyrampClient["sendRequest"]>> & {
  statusCode: number;
  responseBody: string;
  responseHeaders?: Record<string, string | string[]>;
};

async function send(options: Partial<SendOptions> & { path: string; method: string }): Promise<Response> {
  return (await client.sendRequest({ url: URL_localhost, ...options } as SendOptions)) as Response;
}

function contentType(response: Response): string {
  const headers = response.responseHeaders ?? {};
  const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
  const value = key ? headers[key] : "";
  return Array.isArray(value) ? value.join(";") : String(value);
}

async function readCount(extra: Partial<SendOptions> = {}): Promise<{ response: Response; body: any }> {
  const response = await send({ path: "/api/items/count", method: "GET", ...extra });
  expect(response.statusCode, "GET /api/items/count status").toBe(200);
  return { response, body: JSON.parse(response.responseBody) };
}

async function readItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await send({ path: "/api/items", method: "GET" });
  expect(response.statusCode, "GET /api/items status").toBe(200);
  return JSON.parse(response.responseBody);
}

async function createItem(name: string): Promise<Response> {
  return send({
    path: "/api/items",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "count-test-a" }),
    dataOverride: { name },
  });
}

// Signs in as the seeded test user and returns its signed session cookie value.
async function signedSessionCookie(): Promise<string> {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!username || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
  const context = await playwrightRequest.newContext({ baseURL: URL_localhost });
  try {
    const login = await context.post("/login", { form: { email: username, password }, maxRedirects: 0 });
    expect(login.status(), "POST /login status").toBe(303);
    expect(login.headers()["location"], "POST /login redirect").toBe("/items");
    const cookie = (await context.storageState()).cookies.find((c) => c.name === "session");
    if (!cookie) throw new Error("sign-in set no session cookie");
    return cookie.value;
  } finally {
    await context.dispose();
  }
}

test.describe("GET /api/items/count", () => {
  test("count equals the number of items the list returns", async () => {
    // Read list, count, list again until no write landed in between, so all three describe one moment.
    await expect(async () => {
      const before = await readItems();
      const { response, body } = await readCount();
      const after = await readItems();
      expect(after.length, "no item was created while reading").toBe(before.length);
      expect(contentType(response)).toContain("application/json");
      expect(body).toEqual({ count: before.length });
    }).toPass({ timeout: 10_000 });
  });

  test("count is a non-negative JSON integer and the only field", async () => {
    const { response, body } = await readCount();
    expect(response.responseBody).toMatch(/^\{"count":\d+\}$/);
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(0);
  });

  test("creating an item raises the count by one each time", async () => {
    const c0 = (await readCount()).body.count;

    const firstName = uniqueSuffix("count-test-a");
    const first = await createItem(firstName);
    expect(first.statusCode, "first POST /api/items status").toBe(201);
    expect(JSON.parse(first.responseBody).name).toBe(firstName);

    const c1 = (await readCount()).body.count;
    const items1 = await readItems();
    expect(c1).toBe(c0 + 1);
    expect(c1).toBe(items1.length);
    expect(items1.filter((item) => item.name === firstName)).toHaveLength(1);

    const secondName = uniqueSuffix("count-test-b");
    const second = await createItem(secondName);
    expect(second.statusCode, "second POST /api/items status").toBe(201);
    expect(JSON.parse(second.responseBody).name).toBe(secondName);

    const c2 = (await readCount()).body.count;
    const items2 = await readItems();
    expect(c2).toBe(c0 + 2);
    expect(c2).toBe(items2.length);
  });

  const refusedPayloads: Array<[string, string]> = [
    ["no name", "{}"],
    ["an empty name", '{"name":""}'],
    ["a blank name", '{"name":"   "}'],
    ["a numeric name", '{"name":5}'],
    ["a null name", '{"name":null}'],
  ];
  for (const [label, payload] of refusedPayloads) {
    test(`a refused item with ${label} leaves the count as it was`, async () => {
      const c0 = (await readCount()).body.count;
      const refused = await send({
        path: "/api/items",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });
      expect(refused.statusCode, "POST /api/items status").toBe(400);
      expect(JSON.parse(refused.responseBody)).toEqual({ error: "name is required" });
      expect((await readCount()).body).toEqual({ count: c0 });
    });
  }

  test("count is public and the same signed in, with a tampered cookie, or with extra query parameters", async () => {
    const session = await signedSessionCookie();
    await expect(async () => {
      const anonymous = await readCount();
      const signedIn = await readCount({ headers: { Cookie: `session=${session}` } });
      const tampered = await readCount({ headers: { Cookie: "session=bogus" } });
      const withQuery = await readCount({ queryParams: { limit: "0", x: "1" } });
      expect(Number.isInteger(anonymous.body.count)).toBe(true);
      expect(signedIn.body).toEqual(anonymous.body);
      expect(tampered.body).toEqual(anonymous.body);
      expect(withQuery.body).toEqual(anonymous.body);
    }).toPass({ timeout: 10_000 });
  });
});
