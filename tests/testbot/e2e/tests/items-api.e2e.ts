// Contract tests for GET and POST /api/items.
import { test, SkyrampClient, checkSchema } from "@skyramp/skyramp";
import assert from "assert";
import { send, listItems, uniqueName } from "../support/app-api";

const expectedItemsPostResponseBody = `{
    "created_at": "2026-12-05T15:25:59.497Z",
    "id": 7,
    "name": "sweep-1"
}`;

test("POST /api/items creates a trimmed item that GET /api/items then lists", async () => {
  const client = new SkyrampClient();
  const name = uniqueName("sweep");
  const itemsPostResponse: any = await client.sendRequest({
    url: process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000",
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: `  ${name}  ` }),
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  assert.ok(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), "schema should match");
  const body = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(body.name, name, "name is trimmed");
  assert.ok(Number.isInteger(body.id), "id is an integer");
  const listed = (await listItems(client)).filter((it) => it.id === body.id);
  assert.deepStrictEqual(listed.map((it) => it.name), [name], "the item is listed with its id and name");
});

test("POST /api/items with a malformed JSON body is refused with 400, not a server error", async () => {
  const client = new SkyrampClient();
  const r = await send(client, { path: "/api/items", method: "POST", body: "{bad", headers: { "Content-Type": "application/json" } });
  assert.strictEqual(r.status, 400, "malformed JSON status");
});
