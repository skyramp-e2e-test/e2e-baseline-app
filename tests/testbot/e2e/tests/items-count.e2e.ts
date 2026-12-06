// GET /api/items/count: the number of items, as JSON.
// Started from a Skyramp integration draft (skyramp generate integration rest, playwright/javascript).
// Items cannot be deleted through the API (there is no DELETE route), so the items these tests create stay;
// their names start with "count-test-" and carry a run-unique suffix.
import { expect } from '@playwright/test';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Response = { statusCode: number; responseBody?: string; responseHeaders?: Record<string, string> };

function header(response: Response, name: string): string {
  const headers = response.responseHeaders || {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : '';
}

function body(response: Response): unknown {
  return JSON.parse(response.responseBody || '');
}

async function getItems(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
  const itemsGetResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'GET',
  });
  expect(itemsGetResponse.statusCode, 'GET /api/items status').toBe(200);
  return body(itemsGetResponse) as Array<{ id: number; name: string }>;
}

async function getCount(client: SkyrampClient): Promise<number> {
  const countGetResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items/count',
    method: 'GET',
  });
  expect(countGetResponse.statusCode, 'GET /api/items/count status').toBe(200);
  const { total } = body(countGetResponse) as { total: unknown };
  expect(typeof total, 'total is a JSON number').toBe('number');
  expect(Number.isInteger(total), 'total is an integer').toBe(true);
  return total as number;
}

async function createItem(client: SkyrampClient, name: string): Promise<{ id: number; name: string }> {
  // Request Body
  const itemsPostRequestBody = `{
    "name": "count-test-1"
  }`;
  // Execute Request
  const itemsPostResponse: Response = await client.sendRequest({
    url: URL_localhost,
    path: '/api/items',
    method: 'POST',
    body: itemsPostRequestBody,
    dataOverride: { name },
  });
  expect(itemsPostResponse.statusCode, 'POST /api/items status').toBe(201);
  const created = body(itemsPostResponse) as { id: number; name: string };
  expect(created.name).toBe(name);
  return created;
}

test.describe('GET /api/items/count', () => {
  test('answers 200 with a JSON integer total equal to the number of items listed', async () => {
    test.setTimeout(30000);
    // Invocation of Skyramp Client
    const client = new SkyrampClient();

    const items = await getItems(client);

    // Execute Request
    const countGetResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items/count',
      method: 'GET',
    });

    expect(countGetResponse.statusCode).toBe(200);
    expect(header(countGetResponse, 'content-type')).toContain('application/json');
    const payload = body(countGetResponse) as { total: unknown };
    expect(Object.keys(payload)).toEqual(['total']);
    expect(typeof payload.total).toBe('number');
    expect(Number.isInteger(payload.total)).toBe(true);
    expect(payload).toEqual({ total: items.length });
  });

  test('rises by exactly one for each item created', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const first = uniqueSuffix('count-test-1');
    const second = uniqueSuffix('count-test-2');

    const c0 = await getCount(client);

    await createItem(client, first);
    expect(await getCount(client)).toBe(c0 + 1);

    await createItem(client, second);
    expect(await getCount(client)).toBe(c0 + 2);

    const items = await getItems(client);
    expect(items.length).toBe(c0 + 2);
    expect(items.filter((i) => i.name === first)).toHaveLength(1);
    expect(items.filter((i) => i.name === second)).toHaveLength(1);
  });

  test('does not change when a create is refused for a missing or blank name', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();

    const c0 = await getCount(client);

    // Request Body
    const itemsPost1RequestBody = `{}`;
    // Execute Request
    const itemsPost1Response: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: itemsPost1RequestBody,
    });
    expect(itemsPost1Response.statusCode).toBe(400);
    expect(body(itemsPost1Response)).toEqual({ error: 'name is required' });

    const blankResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items',
      method: 'POST',
      body: `{
    "name": "   "
  }`,
    });
    expect(blankResponse.statusCode).toBe(400);
    expect(body(blankResponse)).toEqual({ error: 'name is required' });

    expect(await getCount(client)).toBe(c0);
  });

  test('is readable without signing in', async () => {
    test.setTimeout(30000);
    // No cookies are sent: the client has no session.
    const client = new SkyrampClient();

    const meResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/me',
      method: 'GET',
    });
    expect(meResponse.statusCode, 'the request carries no session').toBe(401);

    const countGetResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items/count',
      method: 'GET',
    });
    expect(countGetResponse.statusCode).toBe(200);
    const { total } = body(countGetResponse) as { total: unknown };
    expect(typeof total).toBe('number');
    expect(Number.isInteger(total)).toBe(true);
  });

  test('ignores query strings and does not serve other methods', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const name = uniqueSuffix('count-test-post');

    const c0 = await getCount(client);

    const queryResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items/count?x=1',
      method: 'GET',
    });
    expect(queryResponse.statusCode).toBe(200);
    expect(body(queryResponse)).toEqual({ total: c0 });

    // Request Body
    const countPostRequestBody = `{
    "name": "x"
  }`;
    // Execute Request
    const countPostResponse: Response = await client.sendRequest({
      url: URL_localhost,
      path: '/api/items/count',
      method: 'POST',
      body: countPostRequestBody,
      dataOverride: { name },
    });
    expect(countPostResponse.statusCode).toBe(404);
    expect(body(countPostResponse)).toEqual({ error: 'Not found' });

    expect(await getCount(client)).toBe(c0);
    const items = await getItems(client);
    expect(items.filter((i) => i.name === name)).toHaveLength(0);
  });
});
