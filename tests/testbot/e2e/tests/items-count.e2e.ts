// Started from a Skyramp integration draft (GET /api/items/count, POST /api/items, GET /api/items/count, GET /api/items).
// These tests compare the count with the whole list; within this file they run one after another.
import { test, expect, SkyrampClient, uniqueSuffix } from '@skyramp/skyramp';
import { APP_URL, bodyOf, listItems } from '../support/app-api';

async function getCount(client: SkyrampClient): Promise<number> {
    const countGetResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/items/count",
        method: "GET",
    });
    expect(countGetResponse.statusCode, 'status code').toBe(200);
    const body = bodyOf(countGetResponse);
    expect(Object.keys(body), 'count body fields').toStrictEqual(["count"]);
    expect(Number.isInteger(body.count), 'count is an integer').toBe(true);
    return body.count;
}

async function createItem(client: SkyrampClient, prefix: string): Promise<{ id: number; name: string }> {
    const itemsPostRequestBody: string = `{
        "name": "count-x"
    }`;
    const name = uniqueSuffix(prefix);
    const itemsPostResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: itemsPostRequestBody,
        dataOverride: { "name": name },
    });
    expect(itemsPostResponse.statusCode, 'status code').toBe(201);
    const created = bodyOf(itemsPostResponse);
    expect(created.name, 'created name').toBe(name);
    return created;
}

test('GET /api/items/count', async () => {
    const client = new SkyrampClient();
    const items = await listItems(client);
    const count = await getCount(client);
    expect(count, 'count equals the length of GET /api/items').toBe(items.length);
});

test('GET /api/items/count.2', async () => {
    const client = new SkyrampClient();
    const c0 = await getCount(client);
    const created = await createItem(client, "count");
    const c1 = await getCount(client);
    const items = await listItems(client);

    expect(c1, 'count rose by exactly one').toBe(c0 + 1);
    expect(items.some((item) => item.id === created.id && item.name === created.name), 'created item listed').toBe(true);
    expect(c1, 'count equals the length of GET /api/items').toBe(items.length);
});

test('GET /api/items/count.6', async () => {
    const client = new SkyrampClient();
    for (let i = 0; i < 3; i++) await createItem(client, `count-many-${i}`);
    const items = await listItems(client);
    const count = await getCount(client);
    expect(count, 'count equals the length of GET /api/items').toBe(items.length);
});

test('GET /api/items/count is unchanged by a refused create', async () => {
    const client = new SkyrampClient();
    const c0 = await getCount(client);
    const refused = await client.sendRequest({
        url: APP_URL,
        path: "/api/items",
        method: "POST",
        body: '{"name":"   "}',
        headers: { "Content-Type": "application/json" },
    });
    expect(refused.statusCode, 'refused status').toBe(400);
    expect(bodyOf(refused), 'refused body').toStrictEqual({ error: "name is required" });
    const c1 = await getCount(client);
    const items = await listItems(client);
    expect(c1, 'count unchanged').toBe(c0);
    expect(c1, 'count equals the length of GET /api/items').toBe(items.length);
});
