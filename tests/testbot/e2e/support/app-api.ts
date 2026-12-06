// Requests to e2e-baseline-app through the Skyramp client, shared by the API tests.
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import { randomUUID } from "crypto";

export const APP_URL: string = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");

export const client = new SkyrampClient();

export type Item = { id: number; name: string; created_at: string };

export type AppResponse = {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
};

export function uniqueName(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

/** The seeded sign-in the run supplies (SKYRAMP_UI_USERNAME / SKYRAMP_UI_PASSWORD). */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export async function send(
  method: string,
  path: string,
  opts: { body?: string; headers?: Record<string, string> } = {},
): Promise<AppResponse> {
  return (await client.sendRequest({
    url: APP_URL,
    path,
    method,
    headers: opts.headers ?? {},
    ...(opts.body !== undefined ? { body: opts.body } : {}),
  })) as AppResponse;
}

export async function postJson(path: string, data: unknown): Promise<AppResponse> {
  return send("POST", path, { body: JSON.stringify(data), headers: { "Content-Type": "application/json" } });
}

export async function postForm(path: string, form: Record<string, string>, cookie?: string): Promise<AppResponse> {
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  if (cookie) headers.Cookie = cookie;
  return send("POST", path, { body: new URLSearchParams(form).toString(), headers });
}

export function json<T = any>(res: AppResponse): T {
  return JSON.parse(res.responseBody) as T;
}

export async function listItems(): Promise<Item[]> {
  const res = await send("GET", "/api/items");
  if (res.statusCode !== 200) throw new Error(`GET /api/items answered ${res.statusCode}`);
  return json<Item[]>(res);
}

export async function createItem(name: string): Promise<Item> {
  const res = await postJson("/api/items", { name });
  if (res.statusCode !== 201) throw new Error(`POST /api/items answered ${res.statusCode}: ${res.responseBody}`);
  return json<Item>(res);
}

/** Signs in with the seeded user and returns the "session=..." cookie pair. */
export async function signIn(): Promise<string> {
  const { email, password } = credentials();
  const res = await postForm("/login", { email, password });
  const setCookie = String(res.responseHeaders["Set-Cookie"] ?? "");
  const pair = setCookie.split(";")[0];
  if (res.statusCode !== 303 || !pair.startsWith("session=")) {
    throw new Error(`sign-in failed: ${res.statusCode}`);
  }
  return pair;
}
