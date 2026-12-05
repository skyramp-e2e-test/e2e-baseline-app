// Started from a Skyramp v1.3.56 integration draft (GET count, POST item, GET count, GET items),
// then strengthened to check GET /api/items/count against the items the API lists.

import { expect } from '@playwright/test';
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from '@skyramp/skyramp';

// URL for test requests
const URL_localhost = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

type Item = { id: number; name: string; created_at: string };

async function getCount(client: SkyrampClient) {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items/count',
        method: 'GET',
    });
    expect(response.statusCode, 'status code').toBe(200);
    return { response, body: JSON.parse(response.responseBody) };
}

async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'GET',
    });
    expect(response.statusCode, 'status code').toBe(200);
    const items = JSON.parse(response.responseBody);
    expect(Array.isArray(items)).toBe(true);
    return items;
}

async function createItem(client: SkyrampClient, base: string): Promise<Item> {
    // Request Body
    const itemsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    const response = await client.sendRequest({
        url: URL_localhost,
        path: '/api/items',
        method: 'POST',
        body: itemsPostRequestBody,
        dataOverride: { name },
    });
    expect(response.statusCode, 'status code').toBe(201);
    const item = JSON.parse(response.responseBody);
    expect(item.name).toBe(name);
    return item;
}

test.describe('GET /api/items/count', () => {
    test('answers 200 with a JSON object whose only field is an integer count', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        const { response, body } = await getCount(client);
        const contentType = Object.entries(response.responseHeaders || {})
            .find(([k]) => k.toLowerCase() === 'content-type')?.[1];
        expect(String(contentType)).toContain('application/json');
        expect(Object.keys(body)).toEqual(['count']);
        expect(typeof body.count).toBe('number');
        expect(Number.isInteger(body.count)).toBe(true);
        expect(body.count).toBeGreaterThanOrEqual(0);
    });

    test('count equals the number of items GET /api/items lists', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        const seeded = await createItem(client, 'count-seed');
        const items = await listItems(client);
        expect(items.map((i) => i.name)).toContain(seeded.name);
        const { body } = await getCount(client);

        expect(body).toEqual({ count: items.length });
    });

    test('creating an item raises the count by exactly one and it still matches the list', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        const { body: before } = await getCount(client);
        const created = await createItem(client, 'count-inc');
        const { body: after } = await getCount(client);
        const items = await listItems(client);

        expect(after.count).toBe(before.count + 1);
        expect(items.filter((i) => i.name === created.name)).toHaveLength(1);
        expect(after.count).toBe(items.length);
    });

    test('count is 0 when no items are stored, otherwise the list length', async () => {
        test.setTimeout(30000);
        const client = new SkyrampClient();

        // The API has no delete, so on an app other tests already wrote to the list is not empty:
        // then the count must still be exactly its length (0 on a fresh app, never 1).
        const items = await listItems(client);
        const { body } = await getCount(client);

        expect(body).toEqual({ count: items.length });
    });
});
