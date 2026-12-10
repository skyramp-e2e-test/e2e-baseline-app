// Shared helpers for the Testbot API tests: service addresses, the seeded login, and response reading.
import { SkyrampClient } from "@skyramp/skyramp";

/** The address of a service under test, read only from its variable: a default would quietly test the wrong place. */
export function serviceUrl(variable: string): string {
  const value = process.env[variable];
  if (!value) throw new Error(`${variable} is not set: it must give the address of the service under test`);
  return value.replace(/\/+$/, "");
}

/** A value the run's environment supplies, such as the seeded login; never a literal. */
export function requiredEnv(variable: string): string {
  const value = process.env[variable];
  if (!value) throw new Error(`${variable} is not set`);
  return value;
}

/** The pieces of a Skyramp response these tests read. */
export interface Reply {
  statusCode: number;
  responseBody: string;
  responseHeaders: Record<string, string>;
  cookies?: Record<string, string>;
}

export function reply(response: unknown): Reply {
  return response as Reply;
}

export function bodyOf(response: unknown): unknown {
  return JSON.parse(reply(response).responseBody);
}

export function headerOf(response: unknown, name: string): string | undefined {
  const headers = reply(response).responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

/** POST /login with a form body, without following the redirect. */
export async function postLogin(client: SkyrampClient, url: string, email: string, password: string): Promise<Reply> {
  return reply(
    await client.sendRequest({ url, path: "/login", method: "POST", formParams: { email, password }, headers: {} }),
  );
}

/** The item count GET /api/items/count reports. */
export async function itemCount(client: SkyrampClient, url: string): Promise<number> {
  const response = await client.sendRequest({ url, path: "/api/items/count", method: "GET", headers: {} });
  return (bodyOf(response) as { count: number }).count;
}
