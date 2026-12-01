// POST /api/items saves item names without their leading and trailing spaces (EWA-7 AC1).
import { test, expect } from "@playwright/test";
import { createItem, listItems, uniqueName } from "../support/items-api";

test.describe("POST /api/items name trimming", () => {
  test("saves a name sent with surrounding spaces without them", async ({ request }) => {
    const name = uniqueName("ewa7");
    const response = await createItem(request, { name: `   ${name}   ` });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.name).toBe(name);
    expect(typeof body.id).toBe("number");

    const saved = (await listItems(request)).filter((item) => item.id === body.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe(name);
  });

  test("keeps the spaces inside a name while removing the outer ones", async ({ request }) => {
    const inner = `${uniqueName("ewa7")} ab  inner`;
    const response = await createItem(request, { name: `  ${inner}  ` });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.name).toBe(inner);

    const saved = (await listItems(request)).filter((item) => item.id === body.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe(inner);
  });

  test("refuses a name made only of spaces and saves nothing", async ({ request }) => {
    const before = await listItems(request);
    const response = await createItem(request, { name: "    " });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "name is required" });

    const after = await listItems(request);
    const knownIds = new Set(before.map((item) => item.id));
    const blankAdded = after.filter((item) => !knownIds.has(item.id) && item.name.trim() === "");
    expect(blankAdded).toEqual([]);
    expect(after.filter((item) => item.name.trim() === "")).toEqual(before.filter((item) => item.name.trim() === ""));
  });
});
