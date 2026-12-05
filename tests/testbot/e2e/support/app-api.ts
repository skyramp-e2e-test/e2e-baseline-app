// Requests to e2e-baseline-app that several tests share, sent through the Skyramp client.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP", "http://localhost:3000");

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

/** The parsed JSON body of a Skyramp client response. */
export function jsonBody(response: { responseBody?: string }): any {
  return JSON.parse(response.responseBody ?? "");
}

export async function listItems(client: SkyrampClient): Promise<Item[]> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
  return jsonBody(response);
}

export async function itemsCount(client: SkyrampClient): Promise<number> {
  const response = await client.sendRequest({ url: APP_URL, path: "/api/items/count", method: "GET" });
  if (response.statusCode !== 200) throw new Error(`GET /api/items/count answered ${response.statusCode}`);
  return jsonBody(response).count;
}
