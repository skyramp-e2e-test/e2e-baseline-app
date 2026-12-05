// Started from a Skyramp contract draft of GET /api/items/count.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, client, getItemsCount, listItems, parseBody, postItem, unique } from "../support/app-api";

test.describe("GET /api/items/count", () => {
  test("count equals the number of items listed", async () => {
    const items = await listItems();
    const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
    expect(response.statusCode).toBe(200);
    const body = parseBody(response);
    expect(body.count).toBe(items.length);
  });

  test("a successful create raises the count by exactly one", async () => {
    const c0 = await getItemsCount();
    const created = await postItem({ name: unique("count") });
    expect(created.statusCode).toBe(201);
    const c1 = await getItemsCount();
    const items = await listItems();
    expect(c1).toBe(c0 + 1);
    expect(c1).toBe(items.length);
  });

  test("a create refused for a missing name leaves the count unchanged", async () => {
    const c0 = await getItemsCount();
    const itemsPost1Response = await postItem({});
    expect(itemsPost1Response.statusCode).toBe(400);
    expect(parseBody(itemsPost1Response)).toEqual({ error: "name is required" });
    const c1 = await getItemsCount();
    const items = await listItems();
    expect(c1).toBe(c0);
    expect(c1).toBe(items.length);
  });

  test("count is a JSON integer that matches the list on repeated reads", async () => {
    const first = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
    const second = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
    const items = await listItems();
    expect(first.statusCode).toBe(200);
    expect(first.responseHeaders?.["Content-Type"]).toContain("application/json");
    const body = parseBody(first);
    expect(Object.keys(body)).toEqual(["count"]);
    expect(typeof body.count).toBe("number");
    expect(Number.isInteger(body.count)).toBe(true);
    expect(parseBody(second)).toEqual(body);
    expect(body.count).toBe(items.length);
  });

  test("two creates in a row raise the count by one each", async () => {
    const c0 = await getItemsCount();
    expect((await postItem({ name: unique("a") })).statusCode).toBe(201);
    const c1 = await getItemsCount();
    expect(c1).toBe(c0 + 1);
    expect(c1).toBe((await listItems()).length);
    expect((await postItem({ name: unique("b") })).statusCode).toBe(201);
    const c2 = await getItemsCount();
    expect(c2).toBe(c1 + 1);
    expect(c2).toBe((await listItems()).length);
  });

  test("creates refused for a blank or non-string name leave the count unchanged", async () => {
    const c0 = await getItemsCount();
    const blank = await postItem({ name: "   " });
    expect(blank.statusCode).toBe(400);
    expect(parseBody(blank)).toEqual({ error: "name is required" });
    const numeric = await postItem({ name: 123 });
    expect(numeric.statusCode).toBe(400);
    expect(parseBody(numeric)).toEqual({ error: "name is required" });
    const c1 = await getItemsCount();
    const items = await listItems();
    expect(c1).toBe(c0);
    expect(c1).toBe(items.length);
  });

  test("the count is not one more than the items stored", async () => {
    const items = await listItems();
    const count = await getItemsCount();
    expect(count).not.toBe(items.length + 1);
    expect(count).toBe(items.length);
  });
});
