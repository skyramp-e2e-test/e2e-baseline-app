// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of stored items as {"count": <integer>}, public like GET /api/items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN != '') {
    headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
    headers: authHeaders(),
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
  const items = JSON.parse(itemsGetResponse.responseBody as string);
  assert.ok(Array.isArray(items), 'GET /api/items returns a JSON array');
  return items;
}

async function getCount(headers: Record<string, string> = authHeaders()) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    headers,
  });
  return countGetResponse;
}

async function readCount(): Promise<number> {
  const countGetResponse = await getCount();
  assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
  return JSON.parse(countGetResponse.responseBody as string).count;
}

async function createItem(base: string) {
  const name = uniqueSuffix(base);
  // Request Body
  const itemsPostRequestBody = JSON.stringify({ name });
  // Execute Request
  const itemsPostResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: itemsPostRequestBody,
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
  const created = JSON.parse(itemsPostResponse.responseBody as string);
  assert.strictEqual(created.name, name, 'created item name');
  return created;
}

test.describe('GET /api/items/count', () => {
  test('count equals the number of items GET /api/items lists, and repeats the same value', async () => {
    test.setTimeout(30000);
    const items = await listItems();
    const first = await readCount();
    assert.strictEqual(first, items.length, 'count equals the length of GET /api/items');
    const second = await readCount();
    assert.strictEqual(second, items.length, 'a repeated count gives the same value');
  });

  test('count rises by exactly one after a create and equals the new list length', async () => {
    test.setTimeout(30000);
    const before = await readCount();
    const created = await createItem('count-test');
    const after = await readCount();
    const items = await listItems();
    assert.ok(items.some((i) => i.id === created.id && i.name === created.name), 'created item is listed');
    assert.strictEqual(after, before + 1, 'count goes up by exactly one');
    assert.strictEqual(after, items.length, 'count equals the length of GET /api/items after the create');
  });

  test('a rejected blank-name create leaves the count unchanged', async () => {
    test.setTimeout(30000);
    const before = await readCount();
    // Request Body
    const itemsPost1RequestBody = `{
        "name": "   "
    }`;
    // Execute Request
    const itemsPost1Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: itemsPost1RequestBody,
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, 'blank-name create status code');
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody as string), { error: 'name is required' });
    const after = await readCount();
    assert.strictEqual(after, before, 'count is unchanged after a rejected create');
  });

  test('count responds with JSON holding a single non-negative integer count', async () => {
    test.setTimeout(30000);
    const countGetResponse = await getCount();
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const headers = countGetResponse.responseHeaders || {};
    const contentType = Object.entries(headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1];
    assert.match(String(contentType), /application\/json/, 'content-type');
    const body = JSON.parse(countGetResponse.responseBody as string);
    assert.deepStrictEqual(Object.keys(body), ['count'], 'body has the single field count');
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
    assert.ok(Number.isInteger(body.count), 'count is an integer');
    assert.ok(body.count >= 0, 'count is not negative');
  });

  test('count is readable without signing in and with an invalid session cookie', async () => {
    test.setTimeout(30000);
    const anonymous = await getCount({});
    assert.strictEqual(anonymous.statusCode, 200, 'status code without a session');
    const anonymousCount = JSON.parse(anonymous.responseBody as string).count;
    assert.ok(Number.isInteger(anonymousCount), 'count is an integer without a session');
    const badCookie = await getCount({ Cookie: 'session=garbage' });
    assert.strictEqual(badCookie.statusCode, 200, 'status code with an invalid session cookie');
    assert.strictEqual(JSON.parse(badCookie.responseBody as string).count, anonymousCount, 'same count with an invalid session cookie');
  });

  test('count is not one more than the stored items once the table holds an item', async () => {
    test.setTimeout(30000);
    const created = await createItem('off-by-one');
    const items = await listItems();
    assert.ok(items.some((i) => i.id === created.id), 'created item is listed');
    const count = await readCount();
    assert.strictEqual(count, items.length, 'count equals the number of stored items');
  });
});
