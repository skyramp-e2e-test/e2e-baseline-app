// Label service: labels and the summary of e2e-baseline-app items.
// Started from a Skyramp integration draft (POST label, GET labels, GET summary).
import { test, expect, SkyrampClient } from '@skyramp/skyramp';

const LABELS_URL = process.env.SKYRAMP_TEST_SERVICE_URL_E2E_REPO_3 || 'http://localhost:3100';
const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_E2E_BASELINE_APP || 'http://localhost:3000';

const client = new SkyrampClient();

async function call(url: string, method: string, path: string, data?: unknown) {
  const r: any = await client.sendRequest({
    url,
    path,
    method,
    body: data === undefined ? undefined : JSON.stringify(data),
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
  });
  let json: any;
  try {
    json = JSON.parse(r.responseBody);
  } catch {
    json = undefined;
  }
  return { status: r.statusCode as number, json };
}

test('labels can be created with a trimmed name, a missing name is refused, and they are listed', async () => {
  const name = `tb-tag-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const created = await call(LABELS_URL, 'POST', '/api/labels', { name: ` ${name} ` });
  expect(created.status, 'status code').toBe(201);
  expect(Object.keys(created.json).sort()).toEqual(['id', 'name']);
  expect(Number.isInteger(created.json.id)).toBe(true);
  expect(created.json.name).toBe(name);

  for (const body of [{}, { name: '   ' }]) {
    const bad = await call(LABELS_URL, 'POST', '/api/labels', body);
    expect(bad.status, `status for ${JSON.stringify(body)}`).toBe(400);
    expect(bad.json).toStrictEqual({ error: 'name is required' });
  }

  const list = await call(LABELS_URL, 'GET', '/api/labels');
  expect(list.status).toBe(200);
  expect(list.json.filter((l: any) => l.id === created.json.id)).toEqual([{ id: created.json.id, name }]);
});
