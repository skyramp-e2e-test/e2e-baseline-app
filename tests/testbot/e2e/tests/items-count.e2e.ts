// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright).
// GET /api/items/count: the number of stored items, as {"count": <integer>}.

// Import of required libraries
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Client = InstanceType<typeof SkyrampClient>;

async function listItems(client: Client, cookies?: { [name: string]: string }) {
  const itemsGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(itemsGetResponse.statusCode, 200, 'GET /api/items status code');
  const items = JSON.parse(itemsGetResponse.responseBody);
  assert.ok(Array.isArray(items), 'GET /api/items returns an array');
  return items as Array<{ id: number; name: string }>;
}

async function getCount(client: Client, cookies?: { [name: string]: string }) {
  const countGetResponse = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    ...(cookies ? { cookies } : {}),
  });
  assert.strictEqual(countGetResponse.statusCode, 200, 'GET /api/items/count status code');
  assert.match(
    String(countGetResponse.responseHeaders['Content-Type'] ?? countGetResponse.responseHeaders['content-type']),
    /application\/json/,
    'GET /api/items/count content type',
  );
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ['count'], 'count body holds only "count"');
  assert.ok(Number.isInteger(body.count), `count is an integer, got ${JSON.stringify(body.count)}`);
  return body as { count: number };
}

test.describe('GET /api/items/count', () => {
  test('count equals the number of items GET /api/items lists', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const listed = (await listItems(client)).length;
    const { count } = await getCount(client);

    assert.strictEqual(count, listed, 'count equals the number of listed items');
    assert.notStrictEqual(count, listed + 1, `count is one more than the ${listed} listed items`);
  });

  test('count rises by exactly one after an item is created and matches the list', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = (await getCount(client)).count;

    // Request Body
    const itemsPostRequestBody = `{
      "name": "count-test-abc"
    }`;
    const name = uniqueSuffix('count-test-abc');

    // Execute Request
    const itemsPostResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: itemsPostRequestBody,
      dataOverride: { name },
    });
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'POST /api/items status code');
    const created = JSON.parse(itemsPostResponse.responseBody);
    assert.strictEqual(created.name, name, 'created item name');

    const after = (await getCount(client)).count;
    const items = await listItems(client);

    assert.ok(
      items.some((item) => item.id === created.id && item.name === name),
      `created item ${name} is listed`,
    );
    assert.strictEqual(after, before + 1, 'count rises by exactly one');
    assert.strictEqual(after, items.length, 'count equals the number of listed items after the create');
  });

  test('refused item creations leave the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const before = (await getCount(client)).count;

    const blankResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: '{"name": "   "}',
    });
    assert.strictEqual(blankResponse.statusCode, 400, 'blank name status code');
    assert.deepStrictEqual(JSON.parse(blankResponse.responseBody), { error: 'name is required' });

    const emptyResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: '{}',
    });
    assert.strictEqual(emptyResponse.statusCode, 400, 'missing name status code');
    assert.deepStrictEqual(JSON.parse(emptyResponse.responseBody), { error: 'name is required' });

    const after = (await getCount(client)).count;
    assert.strictEqual(after, before, 'count is unchanged after refused creates');
  });

  test('count is readable without signing in and gives a signed-in user the same answer', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const anonymous = await getCount(client);

    const loginResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/login',
      method: 'POST',
      formParams: {
        email: process.env.SKYRAMP_UI_USERNAME as string,
        password: process.env.SKYRAMP_UI_PASSWORD as string,
      },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'POST /login status code');
    const session = loginResponse.cookies?.session;
    assert.ok(session, 'POST /login sets the session cookie');

    const meResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/api/me',
      method: 'GET',
      cookies: { session },
    });
    assert.strictEqual(meResponse.statusCode, 200, 'session cookie signs the user in');

    const signedIn = await getCount(client, { session });
    assert.deepStrictEqual(signedIn, anonymous, 'signed-in count equals the anonymous count');
  });
});
