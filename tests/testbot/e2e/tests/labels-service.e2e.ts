// The label service (e2e-repo-3).
import { test, expect } from "@playwright/test";
import { LABELS_URL } from "../support/app-session";

test("GET /health on the label service answers ok", async ({ request }) => {
  const res = await request.get(`${LABELS_URL}/health`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
