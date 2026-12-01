// POST /api/items trims the name it saves (EWA-7 AC1).
import { test, expect } from "@playwright/test";
import { appUrl, listItems, readCount, uniqueName } from "../support/items-api";

test.describe("POST /api/items name trimming", () => {
  test("a name with leading and trailing spaces is stored and listed without them", async ({ request }) => {
    const name = uniqueName("trim");
    const res = await request.post(`${appUrl}/api/items`, { data: { name: `   ${name}   ` } });
    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);
    expect(Number.isInteger(created.id)).toBe(true);

    const items = await listItems(request);
    const stored = items.find((i) => i.id === created.id);
    expect(stored?.name).toBe(name);
    expect(items.filter((i) => i.name === name)).toHaveLength(1);
    expect(items.filter((i) => i.name === `   ${name}   `)).toHaveLength(0);
  });

  test("spaces inside the name are kept, only the outer ones are removed", async ({ request }) => {
    const name = `${uniqueName("in ner")}  x`;
    const res = await request.post(`${appUrl}/api/items`, { data: { name: `  ${name}  ` } });
    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);

    const items = await listItems(request);
    expect(items.find((i) => i.id === created.id)?.name).toBe(name);
  });

  test("a name of only spaces is refused with 400 and nothing is stored", async ({ request }) => {
    const before = await readCount(request);

    const res = await request.post(`${appUrl}/api/items`, { data: { name: "    " } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "name is required" });

    expect(await readCount(request)).toBe(before);
    const blankAfter = (await listItems(request)).filter((i) => i.name.trim() === "");
    expect(blankAfter).toHaveLength(0);
  });
});
