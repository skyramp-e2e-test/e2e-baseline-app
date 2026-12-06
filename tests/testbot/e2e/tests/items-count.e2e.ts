// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of items stored, as JSON {"count": <integer>}.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// The count is a whole-table total: run these one after another so this file's own writes don't race its reads.
test.describe.configure({ mode: 'serial' });

// Invocation of Skyramp Client
const client = new SkyrampClient();

// Definition of authentication header
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== '') {
    headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
  }
  return headers;
}

async function getItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
    headers: authHeaders(),
  });
  assert.strictEqual(response.statusCode, 200, 'GET /api/items status code');
  const items = JSON.parse(response.responseBody);
  assert.ok(Array.isArray(items), 'GET /api/items returns an array');
  return items;
}

async function getCountResponse(path = '/api/items/count', headers = authHeaders(), queryParams?: Record<string, string[]>) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path,
    method: 'GET',
    headers,
    ...(queryParams ? { queryParams } : {}),
  });
  assert.strictEqual(response.statusCode, 200, `GET ${path} status code`);
  assert.match(String(response.responseHeaders['Content-Type']), /^application\/json/, `GET ${path} Content-Type`);
  return { response, body: JSON.parse(response.responseBody) };
}

async function getCount(): Promise<number> {
  const { body } = await getCountResponse();
  return body.count;
}

async function createItem(name: string) {
  const response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: JSON.stringify({ name }),
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
  });
  assert.strictEqual(response.statusCode, 201, 'POST /api/items status code');
  const created = JSON.parse(response.responseBody);
  assert.strictEqual(created.name, name, 'created item name');
  return created;
}

test('count equals the number of items GET /api/items lists', async () => {
  test.setTimeout(60000);
  const items = await getItems();
  const { body } = await getCountResponse();
  assert.deepStrictEqual(Object.keys(body), ['count'], 'body has only the count key');
  assert.strictEqual(body.count, items.length, 'count equals the list length');
});

test('count is a non-negative integer JSON number, not a string', async () => {
  test.setTimeout(60000);
  const { response, body } = await getCountResponse();
  assert.strictEqual(typeof body.count, 'number', 'count is a JSON number');
  assert.ok(Number.isInteger(body.count), 'count is an integer');
  assert.ok(body.count >= 0, 'count is non-negative');
  // The raw body carries the number unquoted.
  assert.match(response.responseBody.trim(), /^\{"count":\d+\}$/, 'count is serialised as a bare number');
});

test('creating an item raises the count by exactly one each time', async () => {
  test.setTimeout(60000);
  const c0 = await getCount();

  const first = await createItem(uniqueSuffix('count-probe'));
  const c1 = await getCount();
  assert.strictEqual(c1, c0 + 1, 'count after the first create');
  const itemsAfterFirst = await getItems();
  assert.strictEqual(c1, itemsAfterFirst.length, 'count equals the list length after the first create');
  assert.ok(itemsAfterFirst.some((i) => i.id === first.id && i.name === first.name), 'first item is listed');

  const second = await createItem(uniqueSuffix('count-probe'));
  const c2 = await getCount();
  assert.strictEqual(c2, c0 + 2, 'count after the second create');
  const itemsAfterSecond = await getItems();
  assert.strictEqual(c2, itemsAfterSecond.length, 'count equals the list length after the second create');
  assert.ok(itemsAfterSecond.some((i) => i.id === second.id && i.name === second.name), 'second item is listed');
});

test('a refused create leaves the count unchanged', async () => {
  test.setTimeout(60000);
  const c0 = await getCount();

  for (const requestBody of ['{}', '{"name": "   "}', '{"name": 123}']) {
    // Execute Request
    const response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: requestBody,
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    });
    assert.strictEqual(response.statusCode, 400, `status code for ${requestBody}`);
    assert.deepStrictEqual(JSON.parse(response.responseBody), { error: 'name is required' }, `error body for ${requestBody}`);
  }

  assert.strictEqual(await getCount(), c0, 'count after the refused creates');
});

test('count is readable without signing in and with a session cookie', async () => {
  test.setTimeout(60000);
  const anonymous = await getCountResponse('/api/items/count', {});
  assert.strictEqual(typeof anonymous.body.count, 'number', 'anonymous count is a number');

  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
  const login = await client.sendRequest({
    url: URL_localhost,
    path: '/login',
    method: 'POST',
    formParams: { email, password },
  });
  assert.strictEqual(login.statusCode, 303, 'login status code');
  assert.strictEqual(login.responseHeaders['Location'], '/items', 'login redirects to the items page');
  const session = login.cookies['session'];
  assert.ok(session, 'login sets the session cookie');

  const signedIn = await getCountResponse('/api/items/count', { Cookie: `session=${session}` });
  assert.strictEqual(signedIn.body.count, anonymous.body.count, 'signed-in count equals the anonymous count');
});

test('a query string and a trailing slash do not change the count', async () => {
  test.setTimeout(60000);
  const plain = await getCountResponse();
  const withLimit = await getCountResponse('/api/items/count', authHeaders(), { limit: ['1'] });
  const trailingSlash = await getCountResponse('/api/items/count/');
  assert.strictEqual(withLimit.body.count, plain.body.count, 'count with ?limit=1');
  assert.strictEqual(trailingSlash.body.count, plain.body.count, 'count with a trailing slash');
  assert.strictEqual(plain.body.count, (await getItems()).length, 'count is the total of all items');
});
