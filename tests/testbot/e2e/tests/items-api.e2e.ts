// Started from a Skyramp contract draft of POST /api/items.
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, JSON_HEADERS, body, createItem, itemCount, uniqueName } from "../support/app-api";

// The app has no route to delete an item: items these tests create stay, named "api-item-<time>-<random>".

async function listItems(client: SkyrampClient): Promise<any[]> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  expect(response.statusCode).toBe(200);
  return body(response);
}

test.describe("items API", () => {
  test("GET /api/items lists items as {id, name, created_at} in ascending id order", async () => {
    const client = new SkyrampClient();
    const first = await createItem(client, uniqueName("api-item"));
    const second = await createItem(client, uniqueName("api-item"));

    const items = await listItems(client);
    expect(Array.isArray(items)).toBe(true);
    const firstListed = items.find((i) => i.id === first.id);
    const secondListed = items.find((i) => i.id === second.id);
    expect(firstListed).toMatchObject({ id: first.id, name: first.name });
    expect(secondListed).toMatchObject({ id: second.id, name: second.name });
    expect(items.indexOf(firstListed)).toBeLessThan(items.indexOf(secondListed));
    for (const item of [firstListed, secondListed]) {
      expect(typeof item.id).toBe("number");
      expect(typeof item.name).toBe("string");
      expect(new Date(item.created_at).toISOString()).toBe(item.created_at);
    }
    const ids = items.map((i) => i.id);
    expect(ids).toStrictEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("POST /api/items creates the item with its name trimmed", async () => {
    const client = new SkyrampClient();
    const name = uniqueName("api-item");
    const itemsPostResponse = await client.sendRequest({
      url: APP_URL, path: "/api/items", method: "POST", body: JSON.stringify({ name: `  ${name}  ` }), headers: JSON_HEADERS,
    });

    expect(itemsPostResponse.statusCode).toBe(201);
    const created = body(itemsPostResponse);
    expect(Object.keys(created).sort()).toStrictEqual(["created_at", "id", "name"]);
    expect(typeof created.id).toBe("number");
    expect(created.name).toBe(name);
    expect(new Date(created.created_at).toISOString()).toBe(created.created_at);

    const listed = (await listItems(client)).filter((i) => i.id === created.id);
    expect(listed).toStrictEqual([{ id: created.id, name, created_at: created.created_at }]);
  });

  test("POST /api/items refuses a missing, blank or non-string name and stores nothing", async () => {
    const client = new SkyrampClient();
    const before = await listItems(client);
    const payloads = [{}, { name: "" }, { name: "   " }, { name: null }, { name: 123 }, { name: ["a"] }];
    for (const payload of payloads) {
      const response = await client.sendRequest({
        url: APP_URL, path: "/api/items", method: "POST", body: JSON.stringify(payload), headers: JSON_HEADERS,
      });
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(body(response), JSON.stringify(payload)).toStrictEqual({ error: "name is required" });
    }
    // Other tests may add items meanwhile: check no item carrying a refused name appeared.
    const after = await listItems(client);
    const added = after.filter((i) => !before.some((b) => b.id === i.id));
    expect(added.filter((i) => ["", "a", "123", "null"].includes(i.name.trim()))).toStrictEqual([]);
  });

  test("GET /api/items/count matches the list and rises by one per created item", async () => {
    const client = new SkyrampClient();
    // Run on its own (its isolated run) so no other test adds items between these reads.
    const countBefore = await itemCount(client);
    const listBefore = await listItems(client);
    expect(Number.isInteger(countBefore)).toBe(true);
    expect(countBefore).toBe(listBefore.length);

    const created = await createItem(client, uniqueName("api-item"));
    const countAfter = await itemCount(client);
    const listAfter = await listItems(client);
    expect(countAfter).toBe(countBefore + 1);
    expect(countAfter).toBe(listAfter.length);
    expect(listAfter.some((i) => i.id === created.id)).toBe(true);
  });

  test("POST /api/items with a body that is not valid JSON is refused as a client error", async ({ request }) => {
    // Raw body: Skyramp's client refuses to send invalid JSON, so this request goes through Playwright's.
    const client = new SkyrampClient();
    const before = await itemCount(client);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: JSON_HEADERS, data: '{"name":',
    });
    expect(response.status()).toBe(400);
    expect(await itemCount(client)).toBe(before);
  });

  test("POST /api/items with a body over the JSON size limit is not answered with a server error", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await itemCount(client);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: JSON_HEADERS, data: JSON.stringify({ name: "x".repeat(200000) }),
    });
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
    expect(await itemCount(client)).toBe(before);
  });

  test("POST /api/items with a NUL character in the name is not answered with a server error", async ({ request }) => {
    const client = new SkyrampClient();
    const name = `${uniqueName("api-item")}a\u0000b`;
    const before = await itemCount(client);
    const response = await request.post(`${APP_URL}/api/items`, {
      headers: JSON_HEADERS, data: JSON.stringify({ name }),
    });
    // Either fix passes: refused as a client error with nothing stored, or stored and listed.
    expect(response.status()).toBeLessThan(500);
    if (response.status() === 201) {
      const created = await response.json();
      expect((await listItems(client)).filter((i) => i.id === created.id)).toStrictEqual([created]);
      expect(await itemCount(client)).toBe(before + 1);
    } else {
      expect(response.status()).toBeGreaterThanOrEqual(400);
      expect(await itemCount(client)).toBe(before);
    }
  });
});
