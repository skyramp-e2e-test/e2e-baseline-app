// Started from a Skyramp v1.3.56 integration draft (GET /api/items/count, GET /api/items, POST /api/items).
// Contract tests for GET /api/items/count and the items list route beside it.
//
// The count is a total over the shared items table, so the tests that compare it with an earlier
// read or with the list length run serially in this file; the items they create are found by the
// run-unique names they sent. The app has no route to delete an item, so those items stay.
import { randomUUID } from 'crypto';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

test.describe.configure({ mode: 'serial' });

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

async function getCount(options: { cookies?: Record<string, string>; queryParams?: Record<string, string | number> } = {}) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    ...options,
  });
  assert.strictEqual(response.statusCode, 200, 'status code');
  const body = JSON.parse(response.responseBody);
  assert.strictEqual(typeof body.total, 'number', 'total is a JSON number');
  assert.ok(Number.isInteger(body.total), 'total is an integer');
  return body.total as number;
}

async function getItems(): Promise<Item[]> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
  });
  assert.strictEqual(response.statusCode, 200, 'status code');
  const body = JSON.parse(response.responseBody);
  assert.ok(Array.isArray(body), 'GET /api/items answers an array');
  return body;
}

async function createItem(name: string) {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-probe-1"
  }`;
  return client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
}

test('count answers 200 with a non-negative integer total as JSON', async () => {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
  });

  assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
  assert.match(countGetResponse.responseHeaders['Content-Type'], /^application\/json/);
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ['total']);
  assert.ok(!('count' in body), 'the old count field is gone');
  assert.strictEqual(typeof body.total, 'number', 'total is a JSON number, not a string');
  assert.ok(Number.isInteger(body.total), 'total is an integer');
  assert.ok(body.total >= 0, 'total is not negative');
});

test('count equals the number of items the list returns', async () => {
  const items = await getItems();
  const count = await getCount();
  assert.strictEqual(count, items.length);
});

test('count goes up by one for each item created after an earlier read', async () => {
  const c0 = await getCount();
  const names = [uniqueSuffix(`count-probe-${randomUUID()}-1`), uniqueSuffix(`count-probe-${randomUUID()}-2`)];
  for (const name of names) {
    const itemsPostResponse = await createItem(name);
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, name);
  }

  const count = await getCount();
  assert.strictEqual(count, c0 + 2);
  const items = await getItems();
  for (const name of names) {
    assert.strictEqual(items.filter((item) => item.name === name).length, 1, `${name} is listed once`);
  }
  assert.strictEqual(count, items.length);
});

test('count follows items created concurrently', async () => {
  const c0 = await getCount();
  const names = Array.from({ length: 10 }, (_, i) => uniqueSuffix(`count-par-${randomUUID()}-${i}`));
  const responses = await Promise.all(names.map((name) => createItem(name)));
  const created = responses.filter((response) => response.statusCode === 201).length;

  const count = await getCount();
  assert.strictEqual(count, c0 + created);
  const items = await getItems();
  assert.strictEqual(items.filter((item) => names.includes(item.name)).length, created);
  assert.strictEqual(count, items.length);
});

test('a refused create leaves the count unchanged', async () => {
  const c0 = await getCount();

  const emptyResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: '{}',
  });
  assert.strictEqual(emptyResponse.statusCode, 400, 'status code for {}');

  const blankResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: '{"name": "   "}',
  });
  assert.strictEqual(blankResponse.statusCode, 400, 'status code for a blank name');

  assert.strictEqual(await getCount(), c0);
});

test('count is readable without signing in and the same when signed in', async () => {
  const username = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(username && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');

  const anonymous = await getCount();

  const loginResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    formParams: { email: username, password },
  });
  assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
  assert.strictEqual(loginResponse.responseHeaders['Location'], '/items', 'login succeeded');
  const session = loginResponse.cookies?.session;
  assert.ok(session, 'login set the session cookie');

  const signedIn = await getCount({ cookies: { session } });
  assert.strictEqual(signedIn, anonymous);
});

test('query parameters do not change the count', async () => {
  const plain = await getCount();
  const withParams = await getCount({ queryParams: { limit: 1, name: 'x' } });
  assert.strictEqual(withParams, plain);
});

test('items list still answers an array of items ordered by id', async () => {
  const names = [uniqueSuffix(`list-probe-${randomUUID()}-1`), uniqueSuffix(`list-probe-${randomUUID()}-2`)];
  for (const name of names) {
    assert.strictEqual((await createItem(name)).statusCode, 201, 'status code');
  }

  const items = await getItems();
  assert.ok(items.length >= 2, 'the list holds the items this test created');
  const mine = items.filter((item) => names.includes(item.name));
  assert.deepStrictEqual(mine.map((item) => item.name), names, 'created items listed in creation order');
  for (const item of items) {
    assert.deepStrictEqual(Object.keys(item).sort(), ['created_at', 'id', 'name']);
  }
  for (let i = 1; i < items.length; i++) {
    assert.ok(items[i].id > items[i - 1].id, `ids ascend at index ${i}`);
  }
});
