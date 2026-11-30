// POST /api/items stores item names with leading and trailing spaces removed (EWA-7 AC1).
import { test, expect } from "@skyramp/skyramp";
import { appUrl, authHeaders, listItems, readCount, uniqueName, type Item } from "../support/items-api";

test.describe("POST /api/items name trimming", () => {
  const u = uniqueName("testbot-trim");
  const cases = [
    { title: "spaces on both sides", sent: `  ${u}  `, stored: u },
    { title: "a leading space", sent: ` lead-${u}`, stored: `lead-${u}` },
    { title: "a trailing space", sent: `trail-${u} `, stored: `trail-${u}` },
    { title: "inner spaces, which are kept", sent: `a  b-${u}`, stored: `a  b-${u}` },
  ];

  for (const c of cases) {
    test(`stores a name sent with ${c.title} without its outer spaces`, async ({ request }) => {
      const res = await request.post(`${appUrl}/api/items`, { headers: authHeaders(), data: { name: c.sent } });
      expect(res.status()).toBe(201);
      const created = (await res.json()) as Item;
      expect(created.name).toBe(c.stored);

      const saved = (await listItems(request)).find((i) => i.id === created.id);
      expect(saved?.name).toBe(c.stored);
    });
  }

  test("rejects a name made only of spaces and saves nothing", async ({ request }) => {
    const countBefore = await readCount(request);
    const before = await listItems(request);
    const beforeIds = new Set(before.map((i) => i.id));

    const res = await request.post(`${appUrl}/api/items`, { headers: authHeaders(), data: { name: "   " } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: "name is required" });

    const after = await listItems(request);
    const countAfter = await readCount(request);
    const appeared = after.filter((i) => !beforeIds.has(i.id));
    expect(after.filter((i) => i.name.trim() === "")).toEqual([]);
    // Other tests may add items meanwhile: list and count move only by the items that appeared, none of them blank.
    expect(after.length - before.length).toBe(appeared.length);
    expect(countAfter - countBefore).toBe(appeared.length);
  });
});
