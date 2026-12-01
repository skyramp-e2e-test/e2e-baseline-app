// GET /api/items/count returns the number of items as JSON {count: <int>}.
import { test, expect, request as apiRequest, type APIRequestContext } from "@playwright/test";
import { addItem, appUrl, listItems, readCount, uniqueName } from "../support/items-api";

/**
 * Reads count, list, count again until no add from a test running alongside lands in between,
 * then checks the count equals the number of listed items.
 */
async function expectCountMatchesList(request: APIRequestContext) {
  await expect
    .poll(async () => {
      const c1 = await readCount(request);
      const items = await listItems(request);
      const c2 = await readCount(request);
      return c1 === c2 ? c1 - items.length : "changed during read";
    })
    .toBe(0);
}

// These read the shared total, so they run one after another.
test.describe.configure({ mode: "serial" });

test.describe("GET /api/items/count", () => {
  test("answers JSON with only an integer count equal to the number of listed items", async ({ request }) => {
    const res = await request.get(`${appUrl}/api/items/count`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);

    await expectCountMatchesList(request);
  });

  test("adding an item raises the count by exactly one each time", async ({ request }) => {
    const c0 = await readCount(request);

    const first = await addItem(request, uniqueName("count"));
    const c1 = await readCount(request);
    expect(c1).toBe(c0 + 1);
    expect((await listItems(request)).some((i) => i.id === first.id)).toBe(true);
    await expectCountMatchesList(request);

    await addItem(request, uniqueName("count"));
    const c2 = await readCount(request);
    expect(c2).toBe(c0 + 2);
    await expectCountMatchesList(request);
  });

  test("a refused add leaves the count unchanged", async ({ request }) => {
    const c0 = await readCount(request);
    for (const data of [{}, { name: "" }, { name: 123 }]) {
      const res = await request.post(`${appUrl}/api/items`, { data });
      expect(res.status(), JSON.stringify(data)).toBe(400);
      expect(await res.json()).toEqual({ error: "name is required" });
    }
    expect(await readCount(request)).toBe(c0);
  });

  test("the count is readable without signing in and is the same when signed in", async () => {
    const anon = await apiRequest.newContext();
    const signedIn = await apiRequest.newContext();
    try {
      const listRes = await anon.get(`${appUrl}/api/items`);
      expect(listRes.status()).toBe(200);
      const anonRes = await anon.get(`${appUrl}/api/items/count`);
      expect(anonRes.status()).toBe(200);
      const anonCount = (await anonRes.json()).count;
      expect(Number.isInteger(anonCount)).toBe(true);

      const login = await signedIn.post(`${appUrl}/login`, {
        form: { email: String(process.env.SKYRAMP_UI_USERNAME), password: String(process.env.SKYRAMP_UI_PASSWORD) },
        maxRedirects: 0,
      });
      expect(login.status()).toBe(303);
      expect(login.headers()["location"]).toBe("/items");
      expect((await signedIn.get(`${appUrl}/api/me`)).status()).toBe(200);

      const authRes = await signedIn.get(`${appUrl}/api/items/count`);
      expect(authRes.status()).toBe(200);
      expect((await authRes.json()).count).toBe(anonCount);
    } finally {
      await anon.dispose();
      await signedIn.dispose();
    }
  });
});
