// Shared request helpers for the API tests of e2e-baseline-app and the e2e-repo-3 label service.
import assert from "assert";
import { SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

export const client = new SkyrampClient();

export type Reply = {
  statusCode: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  cookies: Record<string, string>;
};

export async function send(opts: {
  url?: string;
  path: string;
  method: string;
  body?: unknown;
  rawBody?: string;
  formParams?: Record<string, string>;
  cookie?: string;
}): Promise<Reply> {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers["Cookie"] = opts.cookie;
  let body: string | undefined;
  if (opts.rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
    body = opts.rawBody;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  return (await client.sendRequest({
    url: opts.url ?? APP_URL,
    path: opts.path,
    method: opts.method,
    headers,
    ...(body !== undefined ? { body } : {}),
    ...(opts.formParams ? { formParams: opts.formParams } : {}),
  })) as Reply;
}

export function json<T = any>(reply: Reply): T {
  return JSON.parse(reply.responseBody) as T;
}

export function header(reply: Reply, name: string): string | undefined {
  const key = Object.keys(reply.responseHeaders || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? reply.responseHeaders[key] : undefined;
}

export function uniqueName(prefix: string): string {
  return uniqueSuffix(prefix);
}

export async function itemsCount(): Promise<number> {
  const reply = await send({ path: "/api/items/count", method: "GET" });
  assert.strictEqual(reply.statusCode, 200, "GET /api/items/count status");
  return json<{ count: number }>(reply).count;
}

export async function itemsList(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const reply = await send({ path: "/api/items", method: "GET" });
  assert.strictEqual(reply.statusCode, 200, "GET /api/items status");
  return json(reply);
}

export async function createItem(name: string): Promise<{ id: number; name: string; created_at: string }> {
  const reply = await send({ path: "/api/items", method: "POST", body: { name } });
  assert.strictEqual(reply.statusCode, 201, `POST /api/items ${name}`);
  return json(reply);
}

/** The seeded account the run's login variables name. */
export function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

/** Signs in through POST /login and returns the Cookie header value for the session. */
export async function signIn(): Promise<string> {
  const { email, password } = credentials();
  const reply = await send({ path: "/login", method: "POST", formParams: { email, password } });
  assert.strictEqual(reply.statusCode, 303, "POST /login status");
  assert.ok(reply.cookies.session, "session cookie set");
  return `session=${reply.cookies.session}`;
}
