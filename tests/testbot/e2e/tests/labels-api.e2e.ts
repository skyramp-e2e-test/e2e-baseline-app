// Contract tests for the e2e-repo-3 label service, which keeps labels in memory and reads the app's items.
// Started from a Skyramp contract draft for POST /api/labels. The service has no delete route, so labels
// a test makes are named "testbot label <uuid>" and stay until the service restarts.
import { randomUUID } from 'crypto';
import { test, expect, SkyrampClient } from '@skyramp/skyramp';

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';
const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_LABELS || 'http://localhost:3100';

const client = new SkyrampClient();
const headers = { 'Content-Type': 'application/json' };

async function call(url: string, method: string, p: string, body?: unknown) {
  const res = await client.sendRequest({
    url, path: p, method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.statusCode, body: JSON.parse(res.responseBody) };
}

async function labels(): Promise<Array<{ id: number; name: string }>> {
  const res = await call(LABELS_URL, 'GET', '/api/labels');
  expect(res.status).toBe(200);
  return res.body;
}

test('label service health check answers ok', async () => {
  const res = await call(LABELS_URL, 'GET', '/health');
  expect(res.status).toBe(200);
  expect(res.body).toStrictEqual({ status: 'ok' });
});

test('GET /api/labels returns the list of {id, name}', async () => {
  const created = await call(LABELS_URL, 'POST', '/api/labels', { name: `testbot label ${randomUUID()}` });
  expect(created.status).toBe(201);
  const list = await labels();
  expect(Array.isArray(list)).toBe(true);
  for (const label of list) {
    expect(Object.keys(label).sort()).toStrictEqual(['id', 'name']);
    expect(Number.isInteger(label.id)).toBe(true);
    expect(typeof label.name).toBe('string');
  }
  expect(list).toContainEqual(created.body);
});

test('POST /api/labels stores a trimmed label', async () => {
  const before = await labels();
  const name = `testbot label urgent ${randomUUID()}`;
  const res = await call(LABELS_URL, 'POST', '/api/labels', { name: ` ${name} ` });
  expect(res.status).toBe(201);
  expect(Number.isInteger(res.body.id)).toBe(true);
  expect(res.body).toStrictEqual({ id: res.body.id, name });
  const after = await labels();
  expect(after.length).toBe(before.length + 1);
  expect(after).toContainEqual({ id: res.body.id, name });
});

test('POST /api/labels without a usable name is refused and stores nothing', async () => {
  const before = await labels();
  for (const body of [{}, { name: '  ' }, { name: 3 }]) {
    const res = await call(LABELS_URL, 'POST', '/api/labels', body);
    expect.soft(res.status, JSON.stringify(body)).toBe(400);
    expect.soft(res.body, JSON.stringify(body)).toStrictEqual({ error: 'name is required' });
  }
  expect((await labels()).length).toBe(before.length);
});

test('GET /api/summary reports the label count and the app item count', async () => {
  const labelList = await labels();
  const items = await call(APP_URL, 'GET', '/api/items');
  const summary = await call(LABELS_URL, 'GET', '/api/summary');
  expect(summary.status).toBe(200);
  expect(summary.body).toStrictEqual({ labels: labelList.length, items: items.body.length });

  const created = await call(APP_URL, 'POST', '/api/items', { name: `testbot item ${randomUUID()}` });
  expect(created.status).toBe(201);
  const next = await call(LABELS_URL, 'GET', '/api/summary');
  expect(next.status).toBe(200);
  expect(next.body).toStrictEqual({ labels: labelList.length, items: items.body.length + 1 });
});
