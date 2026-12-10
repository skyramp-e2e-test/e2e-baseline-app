// The e2e-repo-3 labels service, including its summary that reads this app's items.
import { test, expect } from "@playwright/test";
import { serviceUrl } from "../support/services";

const LABELS = serviceUrl("SKYRAMP_TEST_SERVICE_URL_LABELS");

test.describe("labels service", () => {
  test("GET /health answers 200 {status: ok}", async ({ request }) => {
    const response = await request.get(`${LABELS}/health`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ok" });
  });
});
