// Calls to the app's items API through the Skyramp client, shared by the item tests.
import { randomUUID } from "crypto";
import { SkyrampClient } from "@skyramp/skyramp";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";

const client = new SkyrampClient();

export type Item = { id: number; name: string; created_at: string };

export type ApiResult = {
  status: number;
  contentType: string;
  text: string;
  body: any;
};

// Every item these tests create starts with "tb-", so .skyramp/cleanup/delete-test-items.sh can find it:
// the app has no route that deletes an item.
export function uniqueName(label: string): string {
  return `tb-${label}-${randomUUID()}`;
}

export async function send(method: string, path: string, body?: unknown): Promise<ApiResult> {
  const response = await client.sendRequest({
    url: appUrl,
    path,
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
  const headers = response.responseHeaders || {};
  const contentType = headers["Content-Type"] || headers["content-type"] || "";
  const text = response.responseBody || "";
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  return { status: response.statusCode, contentType, text, body: parsed };
}

export async function listItems(): Promise<Item[]> {
  const res = await send("GET", "/api/items");
  if (res.status !== 200 || !Array.isArray(res.body)) {
    throw new Error(`GET /api/items answered ${res.status}: ${res.text}`);
  }
  return res.body;
}

export async function createItem(name: unknown): Promise<ApiResult> {
  return send("POST", "/api/items", { name });
}

// Other test files add items at the same time, so a count is compared with the list only when the list
// did not change around it: list, count, count, list, retried until both lists hold the same ids.
export async function stableSnapshot(): Promise<{ items: Item[]; countRead: ApiResult; repeatRead: ApiResult }> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const before = await listItems();
    const countRead = await send("GET", "/api/items/count");
    const repeatRead = await send("GET", "/api/items/count");
    const after = await listItems();
    const ids = (list: Item[]) => list.map((i) => i.id).join(",");
    if (ids(before) === ids(after)) return { items: after, countRead, repeatRead };
  }
  throw new Error("The items list kept changing while the count was read");
}
