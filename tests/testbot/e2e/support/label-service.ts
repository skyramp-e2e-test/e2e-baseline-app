// Requests to the e2e-repo-3 label service through the Skyramp client.
import { getBaseUrl } from "@skyramp/skyramp";
import { AppResponse, client } from "./app-api";

export const LABELS_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

export async function labelsGet(path: string): Promise<AppResponse> {
  return (await client.sendRequest({ url: LABELS_URL, path, method: "GET", headers: {} })) as AppResponse;
}

export async function labelsPostJson(path: string, data: unknown): Promise<AppResponse> {
  return (await client.sendRequest({
    url: LABELS_URL,
    path,
    method: "POST",
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  })) as AppResponse;
}
