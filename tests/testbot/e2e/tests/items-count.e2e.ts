// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright
// --language javascript), then completed to check GET /api/items/count against GET /api/items and POST /api/items.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';
import assert from 'assert';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

// These tests compare the count with the list and with what they create, so they run one after another.
test.describe.configure({ mode: 'serial' });

const client = new SkyrampClient();

type SkyrampResponse = {
  statusCode: number;
  responseBody: string;
  responseHeaders?: { [name: string]: string };
};

async function send(options: Parameters<SkyrampClient['sendRequest']>[0]): Promise<SkyrampResponse> {
  return (await client.sendRequest(options)) as unknown as SkyrampResponse;
}

function header(response: SkyrampResponse, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? String(headers[key]) : '';
}

async function getCount(cookies?: { [name: string]: string }): Promise<SkyrampResponse> {
  return send({ url: URL_localhost, path: '/api/items/count', method: 'GET', cookies });
}

async function readCount(): Promise<number> {
  const response = await getCount();
  assert.strictEqual(response.statusCode, 200, 'status code');
  return JSON.parse(response.responseBody).count;
}

async function listItems(): Promise<Array<{ id: number; name: string }>> {
  const response = await send({ url: URL_localhost, path: '/api/items', method: 'GET' });
  assert.strictEqual(response.statusCode, 200, 'status code');
  return JSON.parse(response.responseBody);
}

async function createItem(base: string): Promise<{ id: number; name: string }> {
  const itemsPostRequestBody = `{
        "name": "count-a"
    }`;
  const itemsPostResponse = await send({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: itemsPostRequestBody,
    dataOverride: { name: uniqueSuffix(base) },
  });
  assert.strictEqual(itemsPostResponse.statusCode, 201, 'status code');
  return JSON.parse(itemsPostResponse.responseBody);
}

// Signs in as the app's seeded test user and returns the signed session cookie's value.
async function signInSessionCookie(): Promise<string> {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  assert.ok(email && password, 'SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set');
  const res = await fetch(`${URL_localhost}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }).toString(),
  });
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/(?:^|,\s*)session=([^;]+)/);
  assert.ok(match, `sign-in gave no session cookie (status ${res.status})`);
  return match[1];
}

test('count equals the number of items the list returns, whatever the query', async () => {
  test.setTimeout(60000);

  const items = await listItems();

  const countGetResponse = await getCount();
  assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
  assert.match(header(countGetResponse, 'content-type'), /^application\/json/);
  assert.deepStrictEqual(JSON.parse(countGetResponse.responseBody), { count: items.length });

  const withQuery = await send({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
    queryParams: { name: 'zzz', limit: 1 },
  });
  assert.strictEqual(withQuery.statusCode, 200, 'status code');
  assert.match(header(withQuery, 'content-type'), /^application\/json/);
  assert.deepStrictEqual(JSON.parse(withQuery.responseBody), { count: items.length });
});

test('count rises by exactly one for each item created', async () => {
  test.setTimeout(60000);

  const before = await readCount();

  const first = await createItem('count-a');
  assert.strictEqual(await readCount(), before + 1);

  const more = [];
  for (const base of ['count-b', 'count-c', 'count-d']) {
    more.push(await createItem(base));
  }
  const after = await readCount();
  assert.strictEqual(after, before + 4);

  const items = await listItems();
  assert.strictEqual(after, items.length);
  const names = items.map((item) => item.name);
  for (const created of [first, ...more]) {
    assert.ok(names.includes(created.name), `list holds ${created.name}`);
  }
});

test('a refused create leaves the count unchanged', async () => {
  test.setTimeout(60000);

  const before = await readCount();

  const invalidBodies = ['{}', '{"name": ""}', '{"name": "   "}', '{"name": 123}', '{"name": null}'];
  for (const body of invalidBodies) {
    const itemsPost1Response = await send({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json' },
    });
    assert.strictEqual(itemsPost1Response.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(JSON.parse(itemsPost1Response.responseBody), { error: 'name is required' }, `body for ${body}`);
  }

  assert.strictEqual(await readCount(), before);
});

test('count is a JSON integer and the only key', async () => {
  test.setTimeout(60000);

  const countGetResponse = await getCount();
  assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
  const body = JSON.parse(countGetResponse.responseBody);
  assert.deepStrictEqual(Object.keys(body), ['count']);
  assert.strictEqual(typeof body.count, 'number');
  assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
  assert.ok(body.count >= 0, `count ${body.count} is not negative`);
});

test('count needs no sign-in and ignores the session cookie', async () => {
  test.setTimeout(60000);

  const anonymous = await getCount();
  const signedIn = await getCount({ session: await signInSessionCookie() });
  const tampered = await getCount({ session: 's%3Ajunk.bad' });

  for (const [label, response] of [['anonymous', anonymous], ['signed in', signedIn], ['tampered cookie', tampered]] as const) {
    assert.strictEqual(response.statusCode, 200, `status code (${label})`);
  }
  const body = JSON.parse(anonymous.responseBody);
  assert.strictEqual(typeof body.count, 'number');
  assert.deepStrictEqual(JSON.parse(signedIn.responseBody), body);
  assert.deepStrictEqual(JSON.parse(tampered.responseBody), body);
});
