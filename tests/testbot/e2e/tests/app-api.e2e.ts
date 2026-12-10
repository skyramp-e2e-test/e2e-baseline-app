// Started from a Skyramp contract draft (POST /api/items), extended to the app's API routes.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import assert from "assert";
import fs from "fs";
import path from "path";
import { serviceUrl, testUser } from "../support/app-env";

const URL = serviceUrl("SKYRAMP_TEST_SERVICE_URL_APP");
const PACKAGE_JSON = path.resolve(__dirname, "../../../../package.json");

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

function json(response: { responseBody?: string }) {
  return JSON.parse(response.responseBody || "null");
}

function header(response: { responseHeaders?: { [k: string]: string } }, name: string): string {
  const entry = Object.entries(response.responseHeaders || {}).find(([k]) => k.toLowerCase() === name.toLowerCase());
  return entry ? entry[1] : "";
}

async function listItems(): Promise<Item[]> {
  const response = await client.sendRequest({ url: URL, path: "/api/items", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status");
  return json(response);
}

async function itemCount(): Promise<number> {
  const response = await client.sendRequest({ url: URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status");
  return json(response).count;
}

async function createItem(name: string) {
  return client.sendRequest({ url: URL, path: "/api/items", method: "POST", body: JSON.stringify({ name }), headers: { "Content-Type": "application/json" } });
}

/** Signs in through POST /login and returns the raw session cookie value. */
async function signIn(email: string): Promise<string> {
  const response = await client.sendRequest({ url: URL, path: "/login", method: "POST", formParams: { email, password: testUser().password } });
  assert.strictEqual(response.statusCode, 303, "POST /login status");
  const session = (response.cookies || {}).session;
  assert.ok(session, "POST /login sets a session cookie");
  return session;
}

async function me(cookie?: string) {
  return client.sendRequest({ url: URL, path: "/api/me", method: "GET", headers: cookie ? { Cookie: cookie } : {} });
}

test.describe("ping and version", () => {
  test("GET /api/ping answers 200 with exactly {pong: true}", async () => {
    const response = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET" });
    assert.strictEqual(response.statusCode, 200, "status code");
    expect(header(response, "content-type")).toContain("application/json");
    expect(json(response)).toStrictEqual({ pong: true });
  });

  test("GET /api/ping needs no sign-in", async () => {
    const bogus = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET", queryParams: { x: 1 }, headers: { Cookie: "session=bogus" } });
    assert.strictEqual(bogus.statusCode, 200, "status with a bogus cookie and a query string");
    expect(json(bogus)).toStrictEqual({ pong: true });

    const session = await signIn(testUser().email);
    const signedIn = await client.sendRequest({ url: URL, path: "/api/ping", method: "GET", headers: { Cookie: `session=${session}` } });
    assert.strictEqual(signedIn.statusCode, 200, "status with a valid session");
    expect(json(signedIn)).toStrictEqual({ pong: true });
  });

  test("GET /api/health/version returns the version from package.json", async () => {
    const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf8"));
    expect(pkg.version).toBe("1.0.0");
    const response = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET" });
    assert.strictEqual(response.statusCode, 200, "status code");
    expect(header(response, "content-type")).toContain("application/json");
    expect(json(response)).toStrictEqual({ version: pkg.version });
  });

  test("GET /api/health/version needs no sign-in", async () => {
    const plain = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET" });
    const bogus = await client.sendRequest({ url: URL, path: "/api/health/version", method: "GET", headers: { Cookie: "session=bogus" } });
    assert.strictEqual(plain.statusCode, 200, "status without a cookie");
    assert.strictEqual(bogus.statusCode, 200, "status with a bogus cookie");
    expect(json(plain)).toStrictEqual({ version: "1.0.0" });
    expect(json(bogus)).toStrictEqual({ version: "1.0.0" });
  });

  test("GET /health and GET /healthz answer 200 {status: ok}", async () => {
    for (const route of ["/health", "/healthz"]) {
      const response = await client.sendRequest({ url: URL, path: route, method: "GET" });
      assert.strictEqual(response.statusCode, 200, `${route} status`);
      expect(json(response), route).toStrictEqual({ status: "ok" });
    }
  });

  test("routes next to the new ones still get the JSON 404", async () => {
    const requests: Array<[string, string]> = [
      ["POST", "/api/ping"],
      ["GET", "/api/ping/extra"],
      ["GET", "/api/health"],
      ["DELETE", "/api/health/version"],
      ["GET", "/nope"],
    ];
    for (const [method, route] of requests) {
      const response = await client.sendRequest({ url: URL, path: route, method });
      expect.soft(response.statusCode, `${method} ${route} status`).toBe(404);
      expect.soft(json(response), `${method} ${route} body`).toStrictEqual({ error: "Not found" });
    }
  });
});

test.describe("items", () => {
  test("GET /api/items lists a just-created item in ascending id order", async () => {
    const name = uniqueSuffix("list");
    const created = await createItem(name);
    assert.strictEqual(created.statusCode, 201, "create status");
    const item: Item = json(created);

    const items = await listItems();
    expect(Array.isArray(items)).toBe(true);
    for (const element of items) {
      expect(Number.isInteger(element.id)).toBe(true);
      expect(typeof element.name).toBe("string");
      expect(typeof element.created_at).toBe("string");
    }
    expect(items.filter((i) => i.id === item.id)).toStrictEqual([{ id: item.id, name, created_at: item.created_at }]);
    const ids = items.map((i) => i.id);
    expect(ids).toStrictEqual([...ids].sort((a, b) => a - b));
  });

  test("POST /api/items creates an item with the trimmed name", async () => {
    const name = uniqueSuffix("create");
    const response = await createItem(`  ${name}  `);
    assert.strictEqual(response.statusCode, 201, "status code");
    const item: Item = json(response);
    expect(Object.keys(item).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(item.name).toBe(name);
    expect(Number.isInteger(item.id)).toBe(true);
    expect(Number.isNaN(Date.parse(item.created_at))).toBe(false);

    const items = await listItems();
    expect(items.filter((i) => i.id === item.id)).toStrictEqual([item]);
  });

  test("POST /api/items without a usable name is refused and stores nothing", async () => {
    const before = await itemCount();
    const bodies = ["{}", '{"name": ""}', '{"name": "   "}', '{"name": 5}', '{"name": null}'];
    for (const body of bodies) {
      const response = await client.sendRequest({ url: URL, path: "/api/items", method: "POST", body, headers: { "Content-Type": "application/json" } });
      expect.soft(response.statusCode, `status for ${body}`).toBe(400);
      expect.soft(json(response), `body for ${body}`).toStrictEqual({ error: "name is required" });
    }
    expect(await itemCount()).toBe(before);
  });

  test("GET /api/items/count matches the list and rises by one per item", async () => {
    const count1 = await itemCount();
    const list1 = await listItems();
    expect(count1).toBe(list1.length);

    const refused = await createItem("   ");
    assert.strictEqual(refused.statusCode, 400, "refused create status");
    expect(await itemCount()).toBe(count1);

    const created = await createItem(uniqueSuffix("count"));
    assert.strictEqual(created.statusCode, 201, "create status");
    const count2 = await itemCount();
    const list2 = await listItems();
    expect(Number.isInteger(count2)).toBe(true);
    expect(count2).toBe(count1 + 1);
    expect(count2).toBe(list2.length);
  });
});

test.describe("sign-in", () => {
  test("POST /login with the seeded user starts a session", async () => {
    const { email, password } = testUser();
    for (const typed of [email, email.toUpperCase().replace(/@.*/, "") + email.slice(email.indexOf("@"))]) {
      const response = await client.sendRequest({ url: URL, path: "/login", method: "POST", formParams: { email: typed, password } });
      expect(response.statusCode, `status for ${typed}`).toBe(303);
      expect(header(response, "location")).toBe("/items");
      const setCookie = header(response, "set-cookie");
      expect(setCookie).toMatch(/^session=s%3A[^;]+;/);
      expect(setCookie).toContain("HttpOnly");

      const who = await me(`session=${(response.cookies || {}).session}`);
      expect(who.statusCode).toBe(200);
      expect(json(who)).toStrictEqual({ email: "test@example.com" });
    }
  });

  test("POST /login with a wrong password or unknown email is refused", async () => {
    const { email, password } = testUser();
    for (const form of [{ email, password: "wrong" }, { email: "nobody@example.com", password }]) {
      const response = await client.sendRequest({ url: URL, path: "/login", method: "POST", formParams: form });
      expect.soft(response.statusCode, `status for ${form.email}`).toBe(303);
      expect.soft(header(response, "location"), `location for ${form.email}`).toBe("/login?error=1");
      expect.soft(header(response, "set-cookie"), `set-cookie for ${form.email}`).toBe("");
    }
  });

  test("GET /api/me returns the signed-in email", async () => {
    const session = await signIn(testUser().email);
    const response = await me(`session=${session}`);
    assert.strictEqual(response.statusCode, 200, "status code");
    expect(json(response)).toStrictEqual({ email: "test@example.com" });
  });

  test("GET /api/me refuses without a valid session", async () => {
    const session = decodeURIComponent(await signIn(testUser().email));
    const last = session.slice(-1);
    const tampered = encodeURIComponent(session.slice(0, -1) + (last === "A" ? "B" : "A"));
    for (const cookie of [undefined, "session=test@example.com", `session=${tampered}`]) {
      const response = await me(cookie);
      expect.soft(response.statusCode, `status for ${cookie}`).toBe(401);
      expect.soft(json(response), `body for ${cookie}`).toStrictEqual({ error: "Not signed in" });
    }
  });

  test("POST /logout redirects home and expires the session cookie", async () => {
    const session = await signIn(testUser().email);
    const response = await client.sendRequest({ url: URL, path: "/logout", method: "POST", headers: { Cookie: `session=${session}` } });
    expect(response.statusCode).toBe(303);
    expect(header(response, "location")).toBe("/");
    const setCookie = header(response, "set-cookie");
    expect(setCookie).toMatch(/^session=;/);
    const expires = /Expires=([^;]+)/i.exec(setCookie);
    expect(expires).not.toBeNull();
    expect(Date.parse(expires![1])).toBeLessThan(Date.now());
  });
});

test.describe("pages", () => {
  test("GET /, /login and /items serve their HTML pages", async () => {
    const pages: Array<[string, string]> = [
      ["/", "Home - E2E Baseline App"],
      ["/login", "Login - E2E Baseline App"],
      ["/items", "Items - E2E Baseline App"],
    ];
    for (const [route, title] of pages) {
      const response = await client.sendRequest({ url: URL, path: route, method: "GET" });
      expect.soft(response.statusCode, `${route} status`).toBe(200);
      expect.soft(header(response, "content-type"), `${route} content-type`).toContain("text/html");
      expect.soft(response.responseBody || "", `${route} title`).toContain(`<title>${title}</title>`);
    }
    const css = await client.sendRequest({ url: URL, path: "/static/styles.css", method: "GET" });
    expect(css.statusCode).toBe(200);
  });
});

// Known defect: the error handler answers client errors (bad JSON, too-large body) with 500.
// The Skyramp client validates request bodies, so these malformed bodies go through Playwright's request client.
test.describe("malformed and oversized bodies", () => {
  test("POST /api/items with truncated JSON is a 400 and stores nothing", async ({ request }) => {
    const before = await itemCount();
    const response = await request.post(`${URL}/api/items`, { headers: { "content-type": "application/json" }, data: '{"name":' });
    expect(response.status()).toBe(400);
    expect(await itemCount()).toBe(before);
  });

  test("GET /api/ping and /api/health/version with a malformed JSON body are not a server error", async ({ request }) => {
    const ping = await request.get(`${URL}/api/ping`, { headers: { "content-type": "application/json" }, data: '{"name":' });
    expect.soft([200, 400], `/api/ping answered ${ping.status()}`).toContain(ping.status());
    const version = await request.get(`${URL}/api/health/version`, { headers: { "content-type": "application/json" }, data: '{"name":' });
    expect.soft([200, 400], `/api/health/version answered ${version.status()}`).toContain(version.status());
  });

  test("POST /api/items with a body over the size limit is a 413 and stores nothing", async ({ request }) => {
    const prefix = uniqueSuffix("big");
    const response = await request.post(`${URL}/api/items`, {
      headers: { "content-type": "application/json" },
      data: JSON.stringify({ name: prefix + "x".repeat(200000) }),
    });
    expect([413, 400], `answered ${response.status()}`).toContain(response.status());
    const items = await listItems();
    expect(items.filter((i) => i.name.startsWith(prefix))).toStrictEqual([]);
  });
});
