// Contract tests for POST /api/items and GET /api/items (started from a Skyramp contract draft).
import { test, expect, checkSchema, getResponseValue } from '@skyramp/skyramp';
import { send, json, header, unique, listItems } from '../support/app-api';

function postItem(body: string) {
    return send({ path: '/api/items', method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
}

test.describe('POST /api/items', () => {
    test('creates an item from a trimmed name and lists it last, ids ascending', async () => {
        const name = unique('item');
        const expectedItemsPostResponseBody: string = `{
            "created_at": "2026-12-05T00:00:00.000Z",
            "id": 1,
            "name": "item-x"
        }`;
        const itemsPostResponse = await send({
            path: '/api/items',
            method: 'POST',
            body: JSON.stringify({ name: 'item-x' }),
            headers: { 'Content-Type': 'application/json' },
            dataOverride: { name: `  ${name}  ` },
        });

        expect(itemsPostResponse.statusCode, 'status code').toBe(201);
        expect(checkSchema(itemsPostResponse, expectedItemsPostResponseBody), 'schema').toBeTruthy();
        const created = json(itemsPostResponse);
        expect(getResponseValue(itemsPostResponse, 'name'), 'trimmed name').toBe(name);
        expect(Number.isInteger(created.id), 'id is an integer').toBe(true);
        expect(Number.isNaN(Date.parse(created.created_at)), 'created_at is a date').toBe(false);

        const items = await listItems();
        const listed = items.filter((i) => i.id === created.id);
        expect(listed, 'listed once with the same id and name').toStrictEqual([
            { id: created.id, name, created_at: created.created_at },
        ]);
        // Ordered by id: items other tests add at the same time may come after it, never before it.
        const ids = items.map((i) => i.id);
        expect(ids, 'ids strictly ascend').toStrictEqual([...ids].sort((a, b) => a - b));
        expect(new Set(ids).size, 'ids are distinct').toBe(ids.length);
        expect(items.indexOf(listed[0]), 'listed after every older item').toBe(items.filter((i) => i.id < created.id).length);
    });

    test('refuses a missing, empty, blank or non-string name with 400 and creates nothing', async () => {
        const before = await listItems();
        for (const body of [{}, { name: '' }, { name: '   ' }, { name: 123 }]) {
            const response = await postItem(JSON.stringify(body));
            expect(response.statusCode, `status for ${JSON.stringify(body)}`).toBe(400);
            expect(json(response), `body for ${JSON.stringify(body)}`).toStrictEqual({ error: 'name is required' });
        }
        const added = (await listItems()).filter((i) => !before.some((b) => b.id === i.id));
        expect(added.filter((i) => ['', '   ', '123'].includes(i.name)), 'no refused item was stored').toStrictEqual([]);
    });

    test('answers a body it cannot parse as a client error, not 500, and creates nothing', async () => {
        const before = await listItems();
        const malformed = await postItem('{bad');
        expect.soft(malformed.statusCode, 'malformed JSON status').toBe(400);
        expect.soft(header(malformed, 'content-type'), 'malformed JSON error is JSON').toMatch(/application\/json/);

        const marker = unique('oversize');
        const oversize = await postItem(JSON.stringify({ name: marker + 'x'.repeat(200000) }));
        expect.soft([400, 413], `oversize body status (got ${oversize.statusCode})`).toContain(oversize.statusCode);

        const added = (await listItems()).filter((i) => !before.some((b) => b.id === i.id));
        expect(added.filter((i) => i.name.startsWith(marker)), 'the oversize item was not stored').toStrictEqual([]);
    });
});
