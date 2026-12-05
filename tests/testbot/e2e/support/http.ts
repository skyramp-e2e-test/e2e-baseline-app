// Shared helpers for the Testbot API tests: service addresses and reading a Skyramp client response.
import { getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

export interface SkyrampResponse {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
  cookies?: Record<string, string>;
}

/** The response body parsed as JSON. */
export function jsonOf(response: SkyrampResponse): any {
  return JSON.parse(response.responseBody);
}

/** A response header, whatever its case. */
export function headerOf(response: SkyrampResponse, name: string): string | undefined {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : response.responseHeaders[key];
}

/** A name unique to this run. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
