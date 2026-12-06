// Started from a Skyramp v1.3.56 integration-test draft (skyramp generate integration rest
// --framework playwright --language javascript), then fixed and strengthened by hand.
//
// GET /api/items/count must answer {"count": <integer>} equal to the number of stored items.
// The app has no DELETE route for items, so the items these tests create stay in the app;
// their names start with "count-probe-".

import { expect } from '@playwright/test';
const { test, SkyrampClient, getBaseUrl, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_ = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://127.0.0.1:3000');

type Item = { id: number; name: string; created_at: string };
type Snapshot = { count: number; ids: Set<number> };

// The Skyramp client sends no cookie of its own, so every request here is unauthenticated.
const client = new SkyrampClient();

async function getItems(): Promise<Item[]> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items',
    method: 'GET',
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
  return JSON.parse(itemsGetResponse.responseBody);
}

async function getCount(): Promise<number> {
  const countGetResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items/count',
    method: 'GET',
  });
  assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ['count'], 'count body has exactly the key "count"');
  assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
  return body.count;
}

// Reads the count and the list back to back. Another test writing between the two reads would
// make them differ, so the pair is re-read until both describe the same moment.
async function snapshot(): Promise<Snapshot> {
  let snap: Snapshot = { count: -1, ids: new Set() };
  await expect
    .poll(
      async () => {
        const before = await getItems();
        const count = await getCount();
        const after = await getItems();
        snap = { count, ids: new Set(after.map((i) => i.id)) };
        return before.length === after.length ? count - after.length : NaN;
      },
      { message: 'GET /api/items/count equals GET /api/items length', timeout: 10000 }
    )
    .toBe(0);
  return snap;
}

// Items that appeared between two snapshots and were not created by this test.
function othersCreated(from: Snapshot, to: Snapshot, mine: number[]): number {
  return [...to.ids].filter((id) => !from.ids.has(id) && !mine.includes(id)).length;
}

async function createItem(name: string): Promise<Item> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe"
  }`;
  const itemsPostResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items',
    method: 'POST',
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
  const created = JSON.parse(itemsPostResponse.responseBody);
  assert.strictEqual(created.name, name, 'created item name');
  return created;
}

test('count is a JSON integer equal to the number of listed items', async () => {
  test.setTimeout(30000);
  const countGetResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items/count',
    method: 'GET',
  });
  assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
  assert.match(
    countGetResponse.responseHeaders['Content-Type'] ?? countGetResponse.responseHeaders['content-type'],
    /^application\/json/,
    'Content-Type'
  );
  const snap = await snapshot();
  assert.strictEqual(snap.count, snap.ids.size, 'count equals GET /api/items length');
});

test('count goes up by exactly one for each created item', async () => {
  test.setTimeout(30000);
  const s0 = await snapshot();

  const first = await createItem(uniqueSuffix('count-probe'));
  const s1 = await snapshot();
  assert.ok(s1.ids.has(first.id), 'first created item is listed');
  assert.strictEqual(s1.count, s0.count + 1 + othersCreated(s0, s1, [first.id]), 'count after first create');

  const second = await createItem(uniqueSuffix('count-probe'));
  const s2 = await snapshot();
  assert.ok(s2.ids.has(second.id), 'second created item is listed');
  assert.strictEqual(
    s2.count,
    s0.count + 2 + othersCreated(s0, s2, [first.id, second.id]),
    'count after second create'
  );
});

test('count is unchanged by creates refused for a missing or blank name', async () => {
  test.setTimeout(30000);
  const s0 = await snapshot();

  for (const body of ['{}', '{"name": "   "}', '{"name": 5}']) {
    const itemsPostResponse = await client.sendRequest({
      url: URL_,
      path: '/api/items',
      method: 'POST',
      body,
    });
    assert.strictEqual(itemsPostResponse.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(
      JSON.parse(itemsPostResponse.responseBody),
      { error: 'name is required' },
      `error body for ${body}`
    );
  }

  const s1 = await snapshot();
  assert.strictEqual(s1.count, s0.count + othersCreated(s0, s1, []), 'count after refused creates');
});

test('count and item list are both readable without a session cookie', async () => {
  test.setTimeout(30000);
  const countGetResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items/count',
    method: 'GET',
  });
  assert.strictEqual(countGetResponse.statusCode, 200, 'count status code without a session');
  const count = JSON.parse(countGetResponse.responseBody).count;
  assert.strictEqual(typeof count, 'number', 'count is a JSON number');
  assert.ok(Number.isInteger(count), `count ${count} is an integer`);

  const itemsGetResponse = await client.sendRequest({
    url: URL_,
    path: '/api/items',
    method: 'GET',
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, 'list status code without a session');
});
