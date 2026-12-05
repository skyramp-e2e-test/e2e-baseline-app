// Shared calls to the e2e-baseline-app API for the Testbot e2e tests.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import assert from "assert";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

export type Item = { id: number; name: string; created_at: string };

/** The parsed JSON body of a Skyramp response. */
export function body(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody || "null");
}

/** The seeded test user's sign-in, read from the environment the run or CI supplies. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) {
    throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to the seeded test user's sign-in");
  }
  return { email, password };
}

/** Signs in through POST /login and returns the signed session cookie value. */
export async function signIn(client: SkyrampClient): Promise<string> {
  const { email, password } = credentials();
  const response = await client.sendRequest({
    url: APP_URL,
    path: "/login",
    method: "POST",
    formParams: { email, password },
  });
  assert.strictEqual(response.statusCode, 303, "sign-in redirects");
  const session = response.cookies?.session;
  assert.ok(session, "sign-in sets the session cookie");
  return session;
}

export async function getCount(client: SkyrampClient): Promise<number> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/items/count status");
  return body(response).count;
}

export async function getItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  assert.strictEqual(response.statusCode, 200, "GET /api/items status");
  return body(response);
}

/**
 * The count and the item list read together. Other tests may add items at the same time, so the count is read
 * before and after the list and the pair is kept only when no write fell between them.
 */
export async function countWithList(client: SkyrampClient): Promise<{ count: number; items: Item[] }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const before = await getCount(client);
    const items = await getItems(client);
    const after = await getCount(client);
    if (before === after) return { count: after, items };
  }
  throw new Error("items kept changing while the count and the list were read");
}

/** Items in `after` that were not in `before`. */
export function added(before: Item[], after: Item[]): Item[] {
  const seen = new Set(before.map((item) => item.id));
  return after.filter((item) => !seen.has(item.id));
}
