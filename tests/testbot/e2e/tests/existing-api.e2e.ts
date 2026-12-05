// Contract tests for the app's routes that this change must leave as they were: health checks, pages and
// static assets, sign-in, /api/me, sign-out, and the items API, plus the request-body defects found before it.
// Started from a Skyramp contract draft (POST /api/items). The Skyramp client sends the well-formed requests;
// Playwright's request client sends what it cannot (malformed JSON, a body over the limit, a bogus charset)
// and the sign-in requests whose redirect and cookies are checked.
// The app has no route to delete an item, so each item a test creates is named "testbot-<run-unique>" and stays.
import { expect, request as playwrightRequest, APIRequestContext } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

const URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
// The seeded user, from the run's login variables.
const SEEDED_EMAIL = String(process.env.SKYRAMP_UI_USERNAME);
const SEEDED_PASSWORD = String(process.env.SKYRAMP_UI_PASSWORD);

test.beforeAll(() => {
  if (!process.env.SKYRAMP_UI_USERNAME || !process.env.SKYRAMP_UI_PASSWORD) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set: the sign-in tests use the seeded user");
  }
});

const uniqueName = (label: string) => `testbot-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function send(client: SkyrampClient, method: string, route: string, body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;
  const response = await client.sendRequest({
    url: URL,
    path: route,
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = response.responseBody ?? "";
  const contentTypeKey = Object.keys(response.responseHeaders ?? {}).find((k) => k.toLowerCase() === "content-type");
  return {
    status: response.statusCode,
    contentType: contentTypeKey ? String(response.responseHeaders[contentTypeKey]) : "",
    text,
    json: () => JSON.parse(text),
  };
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const list = await send(client, "GET", "/api/items");
  expect(list.status).toBe(200);
  return list.json();
}

async function freshContext(): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL: URL, maxRedirects: 0 });
}

function sessionCookieHeader(setCookie: string | undefined): string | undefined {
  return (setCookie ?? "").split("\n").find((c) => c.startsWith("session="));
}

test.describe("health checks", () => {
  for (const route of ["/health"]) {
    test("/health answers 200 status ok", async () => {
      const client = new SkyrampClient();
      const health = await send(client, "GET", route);
      expect(health.status).toBe(200);
      expect(health.json()).toStrictEqual({ status: "ok" });
    });
  }
});

test.describe("pages and static assets", () => {
  const pages = [
    { route: "/", testId: "home-heading" },
  ];
  for (const { route, testId } of pages) {
    test("/ serves its page", async () => {
      const client = new SkyrampClient();
      const page = await send(client, "GET", route);
      expect(page.status).toBe(200);
      expect(page.contentType).toContain("text/html");
      expect(page.text).toContain(`data-testid="${testId}"`);
    });
  }

});

test.describe("sign-in", () => {
  for (const email of [SEEDED_EMAIL]) {
    test("seeded credentials sign in and /api/me accepts the cookie", async () => {
      const ctx = await freshContext();
      try {
        const login = await ctx.post("/login", { form: { email, password: SEEDED_PASSWORD } });
        expect(login.status()).toBe(303);
        expect(login.headers()["location"]).toBe("/items");
        const cookie = sessionCookieHeader(login.headers()["set-cookie"]);
        expect(cookie).toMatch(/^session=s%3A[^;]+;/);
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=Lax");

        const client = new SkyrampClient();
        const me = await send(client, "GET", "/api/me", undefined, cookie!.split(";")[0]);
        expect(me.status).toBe(200);
        expect(me.json()).toStrictEqual({ email: SEEDED_EMAIL });
      } finally {
        await ctx.dispose();
      }
    });
  }

  test("a malformed JSON body to POST /login is a client error, not a server error", async () => {
    const ctx = await freshContext();
    try {
      const login = await ctx.post("/login", { headers: { "Content-Type": "application/json" }, data: '{"email":' });
      // A 4xx, or the 303 to /login?error=1 the form refusal uses; never a 500.
      const status = login.status();
      const outcome = status === 303 ? `303 ${login.headers()["location"]}` : status >= 400 && status < 500 ? "4xx" : String(status);
      expect(["4xx", "303 /login?error=1"]).toContain(outcome);
      expect(sessionCookieHeader(login.headers()["set-cookie"])).toBeUndefined();
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe("/api/me", () => {
  test("without a session answers 401", async () => {
    const client = new SkyrampClient();
    const me = await send(client, "GET", "/api/me");
    expect(me.status).toBe(401);
    expect(me.json()).toStrictEqual({ error: "Not signed in" });
  });

});

test("sign out redirects home and clears the session", async () => {
  const ctx = await freshContext();
  try {
    const login = await ctx.post("/login", { form: { email: SEEDED_EMAIL, password: SEEDED_PASSWORD } });
    expect(login.status()).toBe(303);
    expect((await ctx.get("/api/me")).status()).toBe(200);

    const logout = await ctx.post("/logout");
    expect(logout.status()).toBe(303);
    expect(logout.headers()["location"]).toBe("/");
    const cleared = sessionCookieHeader(logout.headers()["set-cookie"]);
    expect(cleared).toMatch(/^session=;/);
    const expires = /Expires=([^;]+)/i.exec(cleared!)?.[1];
    expect(Date.parse(expires!)).toBeLessThan(Date.now());

    const me = await ctx.get("/api/me");
    expect(me.status()).toBe(401);
    expect(await me.json()).toStrictEqual({ error: "Not signed in" });
  } finally {
    await ctx.dispose();
  }
});

test.describe("items API", () => {
  test("GET /api/items lists items as id, name, created_at in ascending id order", async () => {
    const client = new SkyrampClient();
    const names = [uniqueName("list-a"), uniqueName("list-b")];
    const created = [];
    for (const name of names) {
      const res = await send(client, "POST", "/api/items", { name });
      expect(res.status).toBe(201);
      created.push(res.json());
    }
    const items = await listItems(client);
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(Object.keys(item).sort()).toStrictEqual(["created_at", "id", "name"]);
      expect(Number.isInteger(item.id)).toBe(true);
      expect(typeof item.name).toBe("string");
      expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
    }
    const ids = items.map((i) => i.id);
    expect(ids).toStrictEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of created) {
      expect(items.find((i) => i.id === c.id)).toStrictEqual(c);
    }
    expect(created[1].id).toBeGreaterThan(created[0].id);
  });

  test("count equals the number of items listed", async () => {
    const client = new SkyrampClient();
    // Other tests may create items in between; retry until a count and a list taken together agree.
    await expect
      .poll(async () => {
        const count = await send(client, "GET", "/api/items/count");
        const items = await listItems(client);
        const body = count.json();
        return { status: count.status, isInteger: Number.isInteger(body.count), keys: Object.keys(body), equal: body.count === items.length };
      })
      .toStrictEqual({ status: 200, isInteger: true, keys: ["count"], equal: true });
  });

  test("a valid name is created trimmed and answered with 201", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("Widget");
    const res = await send(client, "POST", "/api/items", { name: `  ${name}  ` });
    expect(res.status).toBe(201);
    const item = res.json();
    expect(Object.keys(item).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(Number.isInteger(item.id)).toBe(true);
    expect(item.name).toBe(name);
    expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
    expect((await listItems(client)).find((i) => i.id === item.id)).toStrictEqual(item);
  });

  test("bodies the JSON parser refuses are client errors, not server errors, and store nothing", async () => {
    const client = new SkyrampClient();
    const ctx = await freshContext();
    try {
      const marker = uniqueName("charset");
      const before = await listItems(client);
      const cases = [
        { label: "malformed JSON", expected: 400, headers: { "Content-Type": "application/json" }, data: '{"name":' },
        { label: "bare JSON string", expected: 400, headers: { "Content-Type": "application/json" }, data: '"str"' },
        { label: "body over 100 kB", expected: 413, headers: { "Content-Type": "application/json" }, data: JSON.stringify({ name: "x".repeat(200000) }) },
        { label: "unsupported charset", expected: 415, headers: { "Content-Type": "application/json; charset=bogus" }, data: JSON.stringify({ name: marker }) },
      ];
      const statuses: Record<string, number> = {};
      for (const c of cases) {
        const res = await ctx.post("/api/items", { headers: c.headers, data: c.data });
        statuses[c.label] = res.status();
      }
      // The expected status of each is preferred; any 4xx is accepted, a 500 is not.
      const clientError = (s: number) => (s >= 400 && s < 500 ? "4xx" : String(s));
      expect(Object.fromEntries(Object.entries(statuses).map(([k, s]) => [k, clientError(s)]))).toStrictEqual(
        Object.fromEntries(cases.map((c) => [c.label, clientError(c.expected)])),
      );

      const after = await listItems(client);
      const beforeIds = new Set(before.map((i) => i.id));
      const added = after.filter((i) => !beforeIds.has(i.id));
      expect(added.filter((i) => i.name === marker || i.name.startsWith("xxxx"))).toStrictEqual([]);

      const control = await send(client, "POST", "/api/items", { name: `testbot-${"y".repeat(90000)}` });
      expect(control.status).toBe(201);
    } finally {
      await ctx.dispose();
    }
  });

  test("a name with a NUL character is a client error, not a server error, and is not stored", async () => {
    const client = new SkyrampClient();
    const name = `${uniqueName("nul")}a\u0000b`;
    const res = await send(client, "POST", "/api/items", { name });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    const items = await listItems(client);
    expect(items.filter((i) => i.name.startsWith(name.split("\u0000")[0]))).toStrictEqual([]);
  });
});
