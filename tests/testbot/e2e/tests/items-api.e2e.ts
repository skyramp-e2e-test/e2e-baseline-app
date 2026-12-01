// POST /api/items name trimming (EWA-7 AC1) and GET /api/items/count.
// No sign-in: both routes answer without a session cookie.
import { test, expect, getBaseUrl } from '@skyramp/skyramp';
import type { APIRequestContext } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };
type Snapshot = { count: number; items: Item[] };

// Names carry "tbe2e-" so .skyramp/cleanup/delete-test-items.sh can find them: the app has no delete route.
function uniqueSuffix(): string {
  return `tbe2e-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

async function listItems(request: APIRequestContext): Promise<Item[]> {
  const res = await request.get(`${baseUrl}/api/items`);
  expect(res.status()).toBe(200);
  return (await res.json()) as Item[];
}

async function readCount(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${baseUrl}/api/items/count`);
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(Object.keys(body)).toEqual(['count']);
  expect(typeof body.count).toBe('number');
  expect(Number.isInteger(body.count)).toBe(true);
  return body.count;
}

/**
 * The count read between two reads of the list. Other tests may add items at the same time, so this retries until
 * the list did not change around the count; the caller then checks the count against that list.
 */
async function snapshot(request: APIRequestContext): Promise<Snapshot> {
  let last: Snapshot = { count: -1, items: [] };
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await listItems(request);
    const count = await readCount(request);
    const after = await listItems(request);
    last = { count, items: after };
    if (before.length === after.length && count === after.length) return last;
  }
  return last;
}

/** Items in `after` that were not in `before`, other than the ones listed in `ours`. */
function othersAdded(before: Snapshot, after: Snapshot, ours: number[] = []): number {
  const seen = new Set(before.items.map((i) => i.id));
  return after.items.filter((i) => !seen.has(i.id) && !ours.includes(i.id)).length;
}

function othersRemoved(before: Snapshot, after: Snapshot): number {
  const now = new Set(after.items.map((i) => i.id));
  return before.items.filter((i) => !now.has(i.id)).length;
}

function newItems(before: Snapshot, after: Snapshot): Item[] {
  const seen = new Set(before.items.map((i) => i.id));
  return after.items.filter((i) => !seen.has(i.id));
}

test.describe('POST /api/items name trimming', () => {
  test('a name with outer spaces is saved without them, inner spaces kept', async ({ request }) => {
    const name = `Big  Box ${uniqueSuffix()}`;
    const res = await request.post(`${baseUrl}/api/items`, { data: { name: `  ${name}  ` } });

    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);
    expect(Number.isInteger(created.id)).toBe(true);

    const saved = (await listItems(request)).filter((i) => i.id === created.id);
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe(name);
    expect(saved[0].name.startsWith('Big  Box ')).toBe(true);
  });

  test('a name of only spaces is refused like a missing name and nothing is saved', async ({ request }) => {
    const before = await snapshot(request);
    expect(before.count).toBe(before.items.length);

    const blank = await request.post(`${baseUrl}/api/items`, { data: { name: '    ' } });
    const missing = await request.post(`${baseUrl}/api/items`, { data: {} });

    expect(blank.status()).toBe(400);
    expect(await blank.json()).toEqual({ error: 'name is required' });
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toEqual({ error: 'name is required' });

    const after = await snapshot(request);
    expect(after.count).toBe(after.items.length);
    expect(newItems(before, after).filter((i) => i.name.trim() === '')).toEqual([]);
    expect(after.count).toBe(before.count + othersAdded(before, after) - othersRemoved(before, after));
  });
});

test.describe('GET /api/items/count', () => {
  test('answers the number of items GET /api/items lists, as a JSON integer, without sign-in', async ({ request }) => {
    const before = await listItems(request);
    const res = await request.get(`${baseUrl}/api/items/count`);
    const after = await listItems(request);

    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Object.keys(body)).toEqual(['count']);
    expect(typeof body.count).toBe('number');
    expect(Number.isInteger(body.count)).toBe(true);
    // The list read just before or just after; both are the same unless another test added an item in between.
    expect([before.length, after.length]).toContain(body.count);

    const settled = await snapshot(request);
    expect(settled.count).toBe(settled.items.length);
  });

  test('goes up by exactly one after an item is added', async ({ request }) => {
    const name = `count-probe-${uniqueSuffix()}`;
    const before = await snapshot(request);
    expect(before.count).toBe(before.items.length);

    const res = await request.post(`${baseUrl}/api/items`, { data: { name } });
    expect(res.status()).toBe(201);
    const created = await res.json();
    expect(created.name).toBe(name);

    const after = await snapshot(request);
    expect(after.items.filter((i) => i.id === created.id && i.name === name)).toHaveLength(1);
    expect(after.count).toBe(after.items.length);
    // One more than before, apart from what other tests added or removed meanwhile.
    expect(after.count - othersAdded(before, after, [created.id]) + othersRemoved(before, after)).toBe(before.count + 1);
  });

  test('does not change when an add is refused', async ({ request }) => {
    const before = await snapshot(request);
    expect(before.count).toBe(before.items.length);

    const res = await request.post(`${baseUrl}/api/items`, { data: { name: '' } });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: 'name is required' });

    const after = await snapshot(request);
    expect(after.count).toBe(after.items.length);
    expect(newItems(before, after).filter((i) => i.name === '')).toEqual([]);
    expect(after.count).toBe(before.count + othersAdded(before, after) - othersRemoved(before, after));
  });
});
