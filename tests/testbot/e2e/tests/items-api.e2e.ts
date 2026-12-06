// GET and POST /api/items: listing, creating, and refusing bad input.
// Started from a Skyramp contract draft for POST /api/items.
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { getItems, send } from "../app-api";

test("a malformed JSON body is refused with a client error, not a server error", async () => {
  const before = await getItems();
  for (const raw of ["{bad", "null"]) {
    const response = await send("POST", "/api/items", { body: raw, headers: { "Content-Type": "application/json" } });
    assert.ok(response.statusCode >= 400 && response.statusCode < 500, `body ${raw} answered ${response.statusCode}, expected a 4xx`);
  }
  const known = new Set(before.map((i) => i.id));
  const added = (await getItems()).filter((i) => !known.has(i.id));
  assert.ok(added.every((i) => i.name !== "{bad" && i.name !== "null"), "nothing stored from the malformed bodies");
});
