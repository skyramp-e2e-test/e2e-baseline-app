// Started from a Skyramp contract draft of GET /api/ping.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, client, getItemsCount, listItems, parseBody, signIn } from "../support/app-api";

test.describe("GET /api/ping", () => {
  test("answers 200 with exactly {pong: true} without a session", async () => {
    const response = await client.sendRequest({ url: APP_URL, path: "/api/ping", method: "GET" });
    expect(response.statusCode).toBe(200);
    expect(response.responseHeaders?.["Content-Type"]).toContain("application/json");
    const body = parseBody(response);
    expect(body).toEqual({ pong: true });
    expect(body.pong).toBe(true);
  });

  test("answers the same for a signed-in user and changes no items", async () => {
    const cookie = await signIn();
    const itemsBefore = await listItems();
    const countBefore = await getItemsCount();
    const response = await client.sendRequest({
      url: APP_URL,
      path: "/api/ping",
      method: "GET",
      headers: { Cookie: cookie },
    });
    expect(response.statusCode).toBe(200);
    expect(parseBody(response)).toEqual({ pong: true });
    expect(await listItems()).toEqual(itemsBefore);
    expect(await getItemsCount()).toBe(countBefore);
  });
});
