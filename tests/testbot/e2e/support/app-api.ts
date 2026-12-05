// Shared helpers for the e2e-baseline-app API tests: the app's address, a Skyramp client wrapper
// and direct PostgreSQL access for the setup and cleanup the API cannot do (it has no delete route).
import { SkyrampClient } from '@skyramp/skyramp';
import { randomUUID } from 'crypto';
// pg comes from the application's own node_modules (the repository root).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Pool } = require('pg');

export const BASE_URL =
  process.env.SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP || 'http://localhost:3000';
export const DATABASE_URL = process.env.DATABASE_URL || 'postgres://app:app@localhost:5432/app';

/** Every item a test creates starts with this, so cleanup can find it. */
export const TEST_ITEM_PREFIX = 'tb-';

export function uniqueName(label: string): string {
  return `${TEST_ITEM_PREFIX}${label}-${randomUUID()}`;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  json: any;
}

const client = new SkyrampClient();

export async function send(
  method: string,
  path: string,
  opts: { body?: string; headers?: Record<string, string>; cookies?: Record<string, string> } = {},
): Promise<ApiResponse> {
  const r: any = await client.sendRequest({
    url: BASE_URL,
    path,
    method,
    body: opts.body,
    headers: opts.headers ?? {},
    cookies: opts.cookies,
  });
  let json: any;
  try {
    json = JSON.parse(r.responseBody);
  } catch {
    json = undefined;
  }
  return { status: r.statusCode, headers: r.responseHeaders ?? {}, body: r.responseBody ?? '', json };
}

export function header(res: ApiResponse, name: string): string | undefined {
  const key = Object.keys(res.headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : res.headers[key];
}

export const postJson = (path: string, data: unknown) =>
  send('POST', path, { body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });

export async function createItem(name: string): Promise<{ id: number; name: string; created_at: string }> {
  const res = await postJson('/api/items', { name });
  if (res.status !== 201) throw new Error(`POST /api/items answered ${res.status}: ${res.body}`);
  return res.json;
}

export async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const res = await send('GET', '/api/items');
  if (res.status !== 200) throw new Error(`GET /api/items answered ${res.status}: ${res.body}`);
  return res.json;
}

export async function getCount(): Promise<ApiResponse> {
  return send('GET', '/api/items/count');
}

export async function withDb<T>(fn: (pool: any) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: DATABASE_URL });
  try {
    return await fn(pool);
  } finally {
    await pool.end();
  }
}

/** Deletes the items a test made, by the exact names it sent. */
export async function deleteItemsNamed(names: string[]): Promise<void> {
  if (names.length === 0) return;
  await withDb((pool) => pool.query('DELETE FROM items WHERE name = ANY($1::text[])', [names]));
}
