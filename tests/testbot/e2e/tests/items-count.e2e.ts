// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest
// --framework playwright --language javascript) and extended to the cases of GET /api/items/count.

import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type SkyrampResponse = Awaited<ReturnType<SkyrampClient['sendRequest']>>;

function headerValue(response: SkyrampResponse, name: string): string {
  const headers = (response.responseHeaders || {}) as Record<string, string | string[]>;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  const value = key ? headers[key] : '';
  return Array.isArray(value) ? value.join('\n') : value;
}

async function getCount(client: SkyrampClient, cookies?: Record<string, string>): Promise<SkyrampResponse> {
  return client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    ...(cookies ? { cookies } : {}),
  });
}

async function readCount(client: SkyrampClient): Promise<number> {
  const response = await getCount(client);
  assert.strictEqual(response.statusCode, 200, 'count status code');
  return JSON.parse(response.responseBody).count;
}

async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const response = await client.sendRequest({ url: URL_localhost, path: '/api/items', method: 'GET' });
  assert.strictEqual(response.statusCode, 200, 'list status code');
  return JSON.parse(response.responseBody);
}

async function createItem(client: SkyrampClient, name: string): Promise<SkyrampResponse> {
  const itemsPostRequestBody = `{
        "name": "count-test"
    }`;
  return client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
}

test.describe('GET /api/items/count', () => {
  test.describe.configure({ mode: 'serial' });

  test('count equals the length of GET /api/items, as a JSON body', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const items = await listItems(client);
    const countGetResponse = await getCount(client);

    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(headerValue(countGetResponse, 'Content-Type'), /^application\/json/, 'content type');
    assert.deepStrictEqual(JSON.parse(countGetResponse.responseBody), { count: items.length });
  });

  test('count is a non-negative integer number and the only field', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const countGetResponse = await getCount(client);
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number', 'count is a JSON number, not a string');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    assert.ok(body.count >= 0, `count ${body.count} is not negative`);
  });

  test('creating items raises the count by exactly the number created', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readCount(client);
    const names = [1, 2, 3, 4].map(() => uniqueSuffix('count-test'));

    const itemsPostResponse = await createItem(client, names[0]);
    assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(JSON.parse(itemsPostResponse.responseBody).name, names[0]);

    assert.strictEqual(await readCount(client), before + 1, 'count after one create');
    let items = await listItems(client);
    assert.strictEqual(items.filter((i) => i.name === names[0]).length, 1, 'created item listed once');
    assert.strictEqual(await readCount(client), (await listItems(client)).length, 'count equals list length');

    for (const name of names.slice(1)) {
      const response = await createItem(client, name);
      assert.strictEqual(response.statusCode, 201, `create ${name}`);
    }

    const after = await readCount(client);
    assert.strictEqual(after, before + 4, 'count after four creates');
    items = await listItems(client);
    for (const name of names) {
      assert.strictEqual(items.filter((i) => i.name === name).length, 1, `${name} listed once`);
    }
    assert.strictEqual(after, items.length, 'count equals list length');
  });

  test('a refused create does not change the count', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const before = await readCount(client);
    const invalidBodies = ['{}', '{"name":""}', '{"name":"   "}', '{"name":5}', '{"name":null}'];
    for (const itemsPost1RequestBody of invalidBodies) {
      const itemsPost1Response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: itemsPost1RequestBody,
      });
      assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${itemsPost1RequestBody}`);
      assert.deepStrictEqual(
        JSON.parse(itemsPost1Response.responseBody),
        { error: 'name is required' },
        `error body for ${itemsPost1RequestBody}`,
      );
    }

    assert.strictEqual(await readCount(client), before, 'count after refused creates');
  });

  test('count is public and the same for a signed-in user or a tampered cookie', async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD name the seeded test user');

    const loginResponse = await client.sendRequest({
      url: URL_localhost,
      path: '/login',
      method: 'POST',
      formParams: { email, password },
    });
    assert.strictEqual(loginResponse.statusCode, 303, 'login status code');
    assert.strictEqual(headerValue(loginResponse, 'Location'), '/items', 'login succeeded');
    const sessionMatch = /(?:^|\n|,\s*)session=([^;]+)/.exec(headerValue(loginResponse, 'Set-Cookie'));
    assert.ok(sessionMatch, 'login set the session cookie');
    const session = sessionMatch[1];

    const anonymous = await getCount(client);
    const signedIn = await getCount(client, { session });
    const tampered = await getCount(client, { session: 's%3Ajunk.bad' });

    assert.strictEqual(anonymous.statusCode, 200, 'anonymous status code');
    assert.strictEqual(signedIn.statusCode, 200, 'signed-in status code');
    assert.strictEqual(tampered.statusCode, 200, 'tampered-cookie status code');
    const anonymousBody = JSON.parse(anonymous.responseBody);
    assert.deepStrictEqual(Object.keys(anonymousBody), ['count']);
    assert.deepStrictEqual(JSON.parse(signedIn.responseBody), anonymousBody, 'signed-in body');
    assert.deepStrictEqual(JSON.parse(tampered.responseBody), anonymousBody, 'tampered-cookie body');
  });
});
