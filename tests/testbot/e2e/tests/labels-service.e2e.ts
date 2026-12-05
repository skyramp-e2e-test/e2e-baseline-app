// Contract test for the labels service (e2e-repo-3) that runs beside the app.
import { expect } from "@playwright/test";
import { test } from "@skyramp/skyramp";

const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

test("labels /health answers 200 status ok", async ({ request }) => {
  const res = await request.get(`${LABELS_URL}/health`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toStrictEqual({ status: "ok" });
});
