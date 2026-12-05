// Contract tests for the items API: GET /api/items, POST /api/items, GET /api/items/count.
// Started from a Skyramp contract draft for POST /api/items. The app has no delete route for items,
// so each item a test makes is named "testbot item <uuid>" and left behind.
import { randomUUID } from 'crypto';
import { test, expect, SkyrampClient } from '@skyramp/skyramp';

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const client = new SkyrampClient();
const headers = { 'Content-Type': 'application/json' };

async function createItem(body: unknown) {
  const res = await client.sendRequest({
    url: APP_URL, path: '/api/items', method: 'POST', body: JSON.stringify(body), headers,
  });
  return { status: res.statusCode, body: JSON.parse(res.responseBody) };
}

async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
  const res = await client.sendRequest({ url: APP_URL, path: '/api/items', method: 'GET', headers: {} });
  expect(res.statusCode).toBe(200);
  return JSON.parse(res.responseBody);
}

async function count(): Promise<number> {
  const res = await client.sendRequest({ url: APP_URL, path: '/api/items/count', method: 'GET', headers: {} });
  expect(res.statusCode).toBe(200);
  const body = JSON.parse(res.responseBody);
  expect(Object.keys(body)).toStrictEqual(['count']);
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

const uniqueName = (label: string) => `testbot ${label} ${randomUUID()}`;

test('GET /api/items lists items as {id, name, created_at} in id order', async () => {
  const a = await createItem({ name: uniqueName('list a') });
  const b = await createItem({ name: uniqueName('list b') });
  expect(a.status).toBe(201);
  expect(b.status).toBe(201);
  const items = await listItems();
  expect(Array.isArray(items)).toBe(true);
  const foundA = items.find((i) => i.id === a.body.id);
  const foundB = items.find((i) => i.id === b.body.id);
  expect(foundA?.name).toBe(a.body.name);
  expect(foundB?.name).toBe(b.body.name);
  for (const item of [foundA!, foundB!]) {
    expect(Object.keys(item).sort()).toStrictEqual(['created_at', 'id', 'name']);
    expect(Number.isInteger(item.id)).toBe(true);
    expect(typeof item.name).toBe('string');
    expect(item.created_at).toMatch(ISO_UTC);
  }
  const ids = items.map((i) => i.id);
  expect(ids).toStrictEqual([...ids].sort((x, y) => x - y));
});

test('POST /api/items stores a trimmed name and returns it with 201', async () => {
  const name = uniqueName('probe item');
  const res = await createItem({ name: `  ${name}  ` });
  expect(res.status).toBe(201);
  expect(Number.isInteger(res.body.id)).toBe(true);
  expect(res.body.name).toBe(name);
  expect(res.body.created_at).toMatch(ISO_UTC);
  const stored = (await listItems()).find((i) => i.id === res.body.id);
  expect(stored).toMatchObject({ id: res.body.id, name });
});

test('POST /api/items without a name is refused with 400 and stores nothing', async () => {
  const before = await count();
  const res = await createItem({});
  expect(res.status).toBe(400);
  expect(res.body).toStrictEqual({ error: 'name is required' });
  expect(await count()).toBe(before);
});

test('POST /api/items with an empty, blank or non-string name is refused like a missing one', async () => {
  const before = await count();
  for (const name of ['', '   ', 5, null, ['a']]) {
    const res = await createItem({ name });
    expect.soft(res.status, JSON.stringify(name)).toBe(400);
    expect.soft(res.body, JSON.stringify(name)).toStrictEqual({ error: 'name is required' });
  }
  expect(await count()).toBe(before);
});

// Raw and oversized bodies go through Playwright's request: the Skyramp client refuses to send invalid JSON.
test('POST /api/items with a malformed JSON body is a client error, not a server error', async ({ request }) => {
  const before = await count();
  const res = await request.post(`${APP_URL}/api/items`, { headers, data: '{"name": ' });
  expect(res.status()).toBe(400);
  expect(await count()).toBe(before);
});

test('POST /api/items with a JSON body over the size limit is a client error, not a server error', async ({ request }) => {
  const before = await count();
  const res = await request.post(`${APP_URL}/api/items`, {
    headers, data: JSON.stringify({ name: 'x'.repeat(200000) }),
  });
  expect([400, 413]).toContain(res.status());
  expect(await count()).toBe(before);
});

test('GET /api/items/count equals the number of listed items', async () => {
  const items = await listItems();
  expect(await count()).toBe(items.length);
});

test('GET /api/items/count goes up by one after a create and not after a refused create', async () => {
  const count0 = await count();
  const created = await createItem({ name: uniqueName('count') });
  expect(created.status).toBe(201);
  const count1 = await count();
  expect(count1).toBe(count0 + 1);
  const refused = await createItem({ name: '' });
  expect(refused.status).toBe(400);
  expect(await count()).toBe(count1);
});
