// POST /api/items and GET /api/items. Started from a Skyramp contract draft of POST /api/items.
import { test, SkyrampClient, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, jsonBody, listItems } from "../support/app-api";

test("create trims the name, answers 201 and the item is listed in id order", async () => {
  const client = new SkyrampClient();
  const name = uniqueSuffix("trim");
  const itemsPostResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: JSON.stringify({ name: `  ${name}  ` }),
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, "status code");
  const created = jsonBody(itemsPostResponse);
  assert.strictEqual(created.name, name, "name is trimmed");
  assert.ok(Number.isInteger(created.id), "id is an integer");
  assert.ok(!Number.isNaN(Date.parse(created.created_at)), "created_at is a timestamp");

  const list = await listItems(client);
  assert.ok(Array.isArray(list), "list is an array");
  const listed = list.filter((i) => i.id === created.id);
  assert.deepStrictEqual(listed.map((i) => i.name), [name], "list holds the created item once, with its name");
  for (let i = 1; i < list.length; i++) assert.ok(list[i].id > list[i - 1].id, `ids ascend at index ${i}`);
});

test("create refuses a missing, blank or non-string name with 400 and stores nothing", async () => {
  const client = new SkyrampClient();
  for (const body of [`{}`, `{"name": ""}`, `{"name": "   "}`, `{"name": 123}`]) {
    const refused = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "POST", body });
    assert.strictEqual(refused.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(jsonBody(refused), { error: "name is required" }, `error for ${body}`);
  }
  // Nothing stored: none of the refused names (blank, or the number) appears in the list.
  const list = await listItems(client);
  assert.deepStrictEqual(
    list.filter((i) => i.name.trim() === "" || i.name === "123"),
    [],
    "no blank or numeric-name item is stored"
  );
});

test("a malformed JSON body is answered with a client error, not a server error", async () => {
  const client = new SkyrampClient();
  const before = await listItems(client);
  const postResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/items",
    method: "POST",
    body: "{bad json",
    headers: { "Content-Type": "application/json" },
  });
  const after = await listItems(client);
  const maxBefore = Math.max(0, ...before.map((i) => i.id));
  assert.deepStrictEqual(after.filter((i) => i.id > maxBefore && i.name.includes("bad json")), [], "nothing stored");
  const pingResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/ping",
    method: "GET",
    body: "{bad json",
    headers: { "Content-Type": "application/json" },
  });
  assert.strictEqual(postResponse.statusCode, 400, "POST /api/items with malformed JSON status code");
  assert.ok(
    pingResponse.statusCode >= 400 && pingResponse.statusCode < 500,
    `GET /api/ping with malformed JSON: expected a 4xx, got ${pingResponse.statusCode}`
  );
});
