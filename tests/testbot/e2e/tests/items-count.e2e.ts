import { test, expect, APIRequestContext } from "@playwright/test";

const BASE_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

// These checks compare the item count with the whole item list, so they run one at a time.
test.describe.configure({ mode: "serial" });

function uniqueName(label: string): string {
  return `count-probe-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function readCount(request: APIRequestContext, query = ""): Promise<number> {
  const response = await request.get(`${BASE_URL}/api/items/count${query}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

async function listItems(request: APIRequestContext): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const response = await request.get(`${BASE_URL}/api/items`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(Array.isArray(body)).toBe(true);
  return body;
}

async function createItem(request: APIRequestContext, name: string) {
  const response = await request.post(`${BASE_URL}/api/items`, { data: { name } });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(body.name).toBe(name);
  return body;
}

test("GET /api/items/count answers 200 JSON with only an integer count", async ({ request }) => {
  const response = await request.get(`${BASE_URL}/api/items/count`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["count"]);
  expect(typeof body.count).toBe("number");
  expect(Number.isInteger(body.count)).toBe(true);
  expect(body.count).toBeGreaterThanOrEqual(0);
});

test("count equals the number of items GET /api/items lists", async ({ request }) => {
  const items = await listItems(request);
  const count = await readCount(request);
  expect(count).toBe(items.length);
});

test("count rises by exactly one per created item and repeat reads agree", async ({ request }) => {
  const before = await readCount(request);

  const first = await createItem(request, uniqueName("one"));
  const afterOne = await readCount(request);
  const afterOneAgain = await readCount(request);
  expect(afterOne).toBe(before + 1);
  expect(afterOneAgain).toBe(before + 1);
  const listAfterOne = await listItems(request);
  expect(listAfterOne.length).toBe(afterOne);
  expect(listAfterOne.map((item) => item.id)).toContain(first.id);

  await createItem(request, uniqueName("two"));
  await createItem(request, uniqueName("three"));
  const afterThree = await readCount(request);
  expect(afterThree).toBe(before + 3);
  expect((await listItems(request)).length).toBe(afterThree);
});

test("refused creates leave the count unchanged", async ({ request }) => {
  const before = await readCount(request);
  for (const data of [{}, { name: "" }, { name: "   " }, { name: 123 }]) {
    const response = await request.post(`${BASE_URL}/api/items`, { data });
    expect(response.status(), `POST /api/items ${JSON.stringify(data)}`).toBe(400);
    expect(await response.json()).toEqual({ error: "name is required" });
  }
  expect(await readCount(request)).toBe(before);
});

test("count is readable both signed out and signed in, with the same value", async ({ playwright }) => {
  const anonymous = await playwright.request.newContext();
  const signedIn = await playwright.request.newContext();
  try {
    const anonymousCount = await readCount(anonymous);

    const login = await signedIn.post(`${BASE_URL}/login`, {
      form: { email: process.env.SKYRAMP_UI_USERNAME ?? "", password: process.env.SKYRAMP_UI_PASSWORD ?? "" },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    expect(login.headers()["location"]).toBe("/items");
    const me = await signedIn.get(`${BASE_URL}/api/me`);
    expect(me.status()).toBe(200);

    const signedInCount = await readCount(signedIn);
    expect(signedInCount).toBe(anonymousCount);
  } finally {
    await anonymous.dispose();
    await signedIn.dispose();
  }
});

test("query parameters do not change the count", async ({ request }) => {
  const plain = await readCount(request);
  const withQuery = await readCount(request, "?limit=1&name=x&count=5");
  expect(withQuery).toBe(plain);
});

test("GET /api/items still lists items with id, name and created_at in id order", async ({ request }) => {
  const created = await createItem(request, uniqueName("list"));
  const items = await listItems(request);
  const found = items.find((item) => item.id === created.id);
  expect(found).toEqual({ id: created.id, name: created.name, created_at: created.created_at });
  for (const item of items) {
    expect(Object.keys(item).sort()).toEqual(["created_at", "id", "name"]);
  }
  const ids = items.map((item) => item.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
});
