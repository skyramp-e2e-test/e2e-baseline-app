// GET /api/items/count: the number of rows in the items table, the same number GET /api/items lists.
// Started from a Skyramp integration draft (GET count, POST item, GET count, GET items).
import { test, expect } from '@skyramp/skyramp';
import {
  createItem,
  deleteItemsNamed,
  getCount,
  listItems,
  postJson,
  uniqueName,
  withDb,
} from '../support/app-api';

// Some tests empty the items table; keep this file's tests in order with each other.
test.describe.configure({ mode: 'serial' });

/**
 * Empties the items table for one test and puts the rows that were there back afterwards (same ids),
 * so the app is left as it was found.
 */
async function withEmptyItemsTable(body: () => Promise<void>): Promise<void> {
  const saved = await withDb(async (pool) => {
    const { rows } = await pool.query('SELECT id, name, created_at FROM items ORDER BY id');
    await pool.query('DELETE FROM items');
    return rows;
  });
  try {
    await body();
  } finally {
    await withDb(async (pool) => {
      await pool.query("DELETE FROM items WHERE name LIKE 'tb-%'");
      for (const r of saved) {
        await pool.query(
          'INSERT INTO items (id, name, created_at) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
          [r.id, r.name, r.created_at],
        );
      }
    });
  }
}

const created: string[] = [];
test.afterEach(async () => {
  await deleteItemsNamed(created.splice(0));
});

test('count answers 200 with exactly one integer field count', async () => {
  const res = await getCount();
  expect(res.status, 'status code').toBe(200);
  expect(Object.keys(res.json)).toEqual(['count']);
  expect(typeof res.json.count).toBe('number');
  expect(Number.isInteger(res.json.count)).toBe(true);
  expect(res.json.count).toBeGreaterThanOrEqual(0);
});

test('count on an empty items table is 0 (checkpoint-failure-1)', async () => {
  await withEmptyItemsTable(async () => {
    expect(await listItems()).toEqual([]);
    const res = await getCount();
    expect(res.status, 'status code').toBe(200);
    expect(res.json).toEqual({ count: 0 });
  });
});

test('count on an empty items table stays 0 when read twice (checkpoint-failure-5)', async () => {
  await withEmptyItemsTable(async () => {
    const first = await getCount();
    expect(first.status, 'status code').toBe(200);
    expect(first.json.count, 'count on an empty items table').toBe(0);
    const second = await getCount();
    expect(second.status, 'status code').toBe(200);
    expect(second.json.count, 'count on an empty items table').toBe(0);
  });
});

test('count equals the GET /api/items length with existing rows (checkpoint-failure-2)', async () => {
  for (let n = 1; n <= 3; n++) {
    const name = uniqueName(`count-seed-${n}`);
    created.push(name);
    await createItem(name);
  }
  const items = await listItems();
  const res = await getCount();
  expect(res.status, 'status code').toBe(200);
  expect(res.json.count, 'count equals GET /api/items length').toBe(items.length);
});

test('count is 1 after emptying the table and adding one item (checkpoint-failure-4)', async () => {
  await withEmptyItemsTable(async () => {
    const name = uniqueName('one');
    created.push(name);
    const item = await createItem(name);
    const items = await listItems();
    expect(items.map((i) => i.id)).toEqual([item.id]);
    const res = await getCount();
    expect(res.status, 'status code').toBe(200);
    expect(res.json.count, 'count equals GET /api/items length').toBe(items.length);
    expect(res.json.count).toBe(1);
  });
});

test('creating an item raises the count by exactly one (checkpoint-failure-3)', async () => {
  const before = await getCount();
  expect(before.status, 'status code').toBe(200);

  const name = uniqueName('inc');
  created.push(name);
  const post = await postJson('/api/items', { name });
  expect(post.status, 'status code').toBe(201);

  const after = await getCount();
  expect(after.status, 'status code').toBe(200);
  const items = await listItems();
  expect(after.json.count, 'count rises by one after a create').toBe(before.json.count + 1);
  expect(after.json.count, 'count equals GET /api/items length').toBe(items.length);
});

test('count equals the GET /api/items length right after a create (checkpoint-failure-6)', async () => {
  const name = uniqueName('after');
  created.push(name);
  const post = await postJson('/api/items', { name });
  expect(post.status, 'status code').toBe(201);
  const after = await getCount();
  expect(after.status, 'status code').toBe(200);
  const items = await listItems();
  expect(items.some((i) => i.name === name)).toBe(true);
  expect(after.json.count, 'count equals GET /api/items length after the create').toBe(items.length);
});

test('a rejected create leaves the count unchanged', async () => {
  const before = await getCount();
  expect(before.status, 'status code').toBe(200);
  for (const body of [{}, { name: '   ' }]) {
    const res = await postJson('/api/items', body);
    expect(res.status, `status for ${JSON.stringify(body)}`).toBe(400);
    expect(res.json).toEqual({ error: 'name is required' });
  }
  const after = await getCount();
  const items = await listItems();
  expect(after.json.count).toBe(before.json.count);
  expect(after.json.count).toBe(items.length);
});
