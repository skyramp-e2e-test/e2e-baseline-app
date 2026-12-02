// POST /api/items stores item names without leading and trailing spaces (EWA-7 AC1).
import { test, expect } from "@playwright/test";
import { createItem, listItems, send, uniqueName } from "../support/items-api";

test.describe("POST /api/items name trimming", () => {
  test("a name sent with surrounding spaces is stored and returned without them", async () => {
    const name = uniqueName("trim");
    const created = await createItem(`   ${name}   `);
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(name);
    expect(Number.isInteger(created.body.id)).toBe(true);

    const stored = (await listItems()).filter((i) => i.id === created.body.id);
    expect(stored.map((i) => i.name)).toEqual([name]);
  });

  test("spaces inside the name are kept", async () => {
    const inner = `${uniqueName("inner")}  x`;
    const created = await createItem(`  ${inner}  `);
    expect(created.status).toBe(201);
    expect(created.body.name).toBe(inner);

    const stored = (await listItems()).filter((i) => i.id === created.body.id);
    expect(stored.map((i) => i.name)).toEqual([inner]);
  });

  test("a name of only spaces is refused and nothing is saved", async () => {
    const before = await listItems();
    const res = await send("POST", "/api/items", { name: "    " });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "name is required" });

    const after = await listItems();
    const seen = new Set(before.map((i) => i.id));
    const added = after.filter((i) => !seen.has(i.id));
    // Other test files may add their own tb- items meanwhile; no blank item was added.
    expect(added.filter((i) => i.name.trim() === "")).toEqual([]);
    expect(after.filter((i) => i.name.trim() === "")).toEqual([]);
  });
});
