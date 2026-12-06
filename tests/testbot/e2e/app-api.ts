// Shared requests to the e2e-baseline-app and label-service APIs, sent through the Skyramp client.
import { randomUUID } from "crypto";
import { SkyrampClient, getBaseUrl } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

export const client = new SkyrampClient();

export interface ApiResponse {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
}

export interface Item {
  id: number;
  name: string;
  created_at: string;
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export async function send(
  method: string,
  path: string,
  options: { url?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<ApiResponse> {
  return (await client.sendRequest({
    url: options.url ?? APP_URL,
    path,
    method,
    body: options.body,
    headers: options.headers ?? {},
  })) as ApiResponse;
}

export function header(response: ApiResponse, name: string): string | undefined {
  const key = Object.keys(response.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : response.responseHeaders[key];
}

export function json<T = unknown>(response: ApiResponse): T {
  return JSON.parse(response.responseBody) as T;
}

export async function getItems(): Promise<Item[]> {
  const response = await send("GET", "/api/items");
  if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
  return json<Item[]>(response);
}

export async function getCount(path = "/api/items/count"): Promise<number> {
  const response = await send("GET", path);
  if (response.statusCode !== 200) throw new Error(`GET ${path} answered ${response.statusCode}`);
  return json<{ count: number }>(response).count;
}

export async function postItem(body: unknown): Promise<ApiResponse> {
  return send("POST", "/api/items", {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

export async function createItem(name: string): Promise<Item> {
  const response = await postItem({ name });
  if (response.statusCode !== 201) throw new Error(`POST /api/items answered ${response.statusCode}`);
  return json<Item>(response);
}

/** The seeded test user's credentials, from the run's login variables. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

export async function postLogin(email: string, password: string): Promise<ApiResponse> {
  const form = new URLSearchParams();
  if (email !== "") form.set("email", email);
  if (password !== "") form.set("password", password);
  return send("POST", "/login", {
    body: form.toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** Signs in as the seeded user and returns the "session=…" cookie pair. */
export async function signIn(): Promise<string> {
  const { email, password } = credentials();
  const response = await postLogin(email, password);
  const setCookie = header(response, "set-cookie") || "";
  const pair = setCookie.split(";")[0];
  if (response.statusCode !== 303 || !pair.startsWith("session=")) {
    throw new Error(`sign-in failed: ${response.statusCode} ${setCookie}`);
  }
  return pair;
}
