// Started from a Skyramp contract draft of POST /api/items.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, parseBody, postItem, unique } from "../support/app-api";

test.describe("POST /api/items and GET /api/items", () => {
  test("a name creates the item, trimmed, and returns it", async () => {
    const name = unique("item");
    const response = await postItem({ name: `  ${name}  ` });
    expect(response.statusCode).toBe(201);
    const body = parseBody(response);
    expect(Object.keys(body).sort()).toEqual(["created_at", "id", "name"]);
    expect(body.name).toBe(name);
    expect(Number.isInteger(body.id)).toBe(true);
    expect(Number.isNaN(Date.parse(body.created_at))).toBe(false);
  });

  test("a malformed JSON body is refused as a client error", async () => {
    // The Skyramp client only sends well-formed JSON, so this request goes through fetch.
    const response = await fetch(`${APP_URL}/api/items`, {
      method: "POST",
      body: '{"name": ',
      headers: { "Content-Type": "application/json" },
    });
    expect(response.status).toBe(400);
  });

  test("a name holding a NUL character is not answered with a server error", async () => {
    const response = await postItem({ name: `nul-${unique("x")}\u0000end` });
    expect(response.statusCode).not.toBe(500);
  });
});
