// Contract tests for the items API: name trimming on create (EWA-7 AC1) and GET /api/items/count.
// The app has no route that deletes an item, so the items these tests create stay; each has a run-unique name.
import { test, expect, getBaseUrl } from '@skyramp/skyramp';
import type { APIRequestContext } from '@playwright/test';

const baseUrl = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');

function headers(): Record<string, string> {
    const token = process.env.SKYRAMP_TEST_TOKEN;
    return token ? { Authorization: `Bearer ${token}` } : {};
}

type Item = { id: number; name: string; created_at: string };

const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function listItems(request: APIRequestContext): Promise<Item[]> {
    const res = await request.get(`${baseUrl}/api/items`, { headers: headers() });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    return body;
}

async function getCount(request: APIRequestContext): Promise<number> {
    const res = await request.get(`${baseUrl}/api/items/count`, { headers: headers() });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.count).toBe('number');
    return body.count;
}

async function createItem(request: APIRequestContext, name: string): Promise<Item> {
    const res = await request.post(`${baseUrl}/api/items`, { headers: headers(), data: { name } });
    expect(res.status()).toBe(201);
    return res.json();
}

test.describe('POST /api/items trims item names', () => {
    test('a name padded on both sides is saved without the spaces', async ({ request }) => {
        const name = unique('trim');
        const created = await createItem(request, `   ${name}   `);
        expect(created.name).toBe(name);

        const items = await listItems(request);
        const stored = items.filter((i) => i.id === created.id);
        expect(stored).toHaveLength(1);
        expect(stored[0].name).toBe(name);
        expect(items.filter((i) => i.name === `   ${name}   `)).toHaveLength(0);
    });

    test('only leading or only trailing spaces are removed', async ({ request }) => {
        const lead = unique('lead');
        const tail = unique('tail');
        const createdLead = await createItem(request, `   ${lead}`);
        expect(createdLead.name).toBe(lead);
        const createdTail = await createItem(request, `${tail}   `);
        expect(createdTail.name).toBe(tail);

        const items = await listItems(request);
        expect(items.find((i) => i.id === createdLead.id)?.name).toBe(lead);
        expect(items.find((i) => i.id === createdTail.id)?.name).toBe(tail);
    });

    test('spaces inside the name are kept', async ({ request }) => {
        const name = `two words-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const created = await createItem(request, `  ${name}  `);
        expect(created.name).toBe(name);

        const items = await listItems(request);
        expect(items.find((i) => i.id === created.id)?.name).toBe(name);
    });
});

test.describe('GET /api/items/count', () => {
    // The count is of the whole table, which other tests running at the same time add to: these tests run serially
    // within this file, and each comparison with the list is retried until no concurrent create lands between reads.
    test.describe.configure({ mode: 'serial' });

    test('answers a JSON integer equal to the number of items listed', async ({ request }) => {
        await expect(async () => {
            const listed = (await listItems(request)).length;
            const res = await request.get(`${baseUrl}/api/items/count`, { headers: headers() });
            expect(res.status()).toBe(200);
            expect(res.headers()['content-type']).toContain('application/json');
            const body = await res.json();
            expect(typeof body.count).toBe('number');
            expect(Number.isInteger(body.count)).toBe(true);
            expect(body.count).toBe(listed);
        }).toPass({ timeout: 15000 });
    });

    test('goes up by exactly one after an item is created', async ({ request }) => {
        const name = unique('count');
        await expect(async () => {
            const before = await getCount(request);
            const created = await createItem(request, `${name}-${before}`);
            const after = await getCount(request);
            expect(after).toBe(before + 1);
            const items = await listItems(request);
            expect(items.filter((i) => i.id === created.id)).toHaveLength(1);
            expect(items.length).toBe(after);
        }).toPass({ timeout: 15000 });
    });

    test('a rejected create does not change the count', async ({ request }) => {
        await expect(async () => {
            const before = await getCount(request);
            for (const data of [{ name: '   ' }, {}, { name: 123 }]) {
                const res = await request.post(`${baseUrl}/api/items`, { headers: headers(), data });
                expect(res.status()).toBe(400);
                expect(await res.json()).toEqual({ error: 'name is required' });
            }
            const after = await getCount(request);
            expect(after).toBe(before);
            expect((await listItems(request)).length).toBe(after);
        }).toPass({ timeout: 15000 });
    });

    test('the count route answers an object while GET /api/items still answers the list', async ({ request }) => {
        const list = await request.get(`${baseUrl}/api/items`, { headers: headers() });
        expect(list.status()).toBe(200);
        expect(Array.isArray(await list.json())).toBe(true);

        const count = await request.get(`${baseUrl}/api/items/count`, { headers: headers() });
        expect(count.status()).toBe(200);
        const body = await count.json();
        expect(Array.isArray(body)).toBe(false);
        expect(Object.keys(body)).toEqual(['count']);
        expect(Number.isInteger(body.count)).toBe(true);
    });
});
