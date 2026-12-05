// Addresses and small API helpers shared by the Testbot tests of e2e-baseline-app and its labels service.
import { SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";

export const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const UI_URL = process.env.SKYRAMP_TEST_SERVICE_URL_UI || APP_URL;
export const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || "http://localhost:3100";

/** The seeded test user's sign-in, read from the environment only. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded test user");
  }
  return { email, password };
}

/** GET /api/items/count, checked to be a 200 with a numeric count. */
export async function readItemCount(client: SkyrampClient): Promise<number> {
  const res = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(res.statusCode, 200, "GET /api/items/count status");
  const { count } = JSON.parse(res.responseBody);
  assert.strictEqual(typeof count, "number", "count is a number");
  return count;
}
