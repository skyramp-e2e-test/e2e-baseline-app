// Contract tests for GET /api/items/count (started from a Skyramp contract draft).
// The count is of every item, so each read takes the count between two reads of the list and uses it only
// when the list did not change in between: another test adding an item at the same time cannot skew it.
import { test, expect, checkSchema } from '@skyramp/skyramp';
import { send, json, header, unique, listItems, createItem } from '../support/app-api';

const expectedCountGetResponseBody: string = `{
    "count": 3
}`;

async function getCount(): Promise<number> {
    const countGetResponse = await send({ path: '/api/items/count', method: 'GET' });
    expect(countGetResponse.statusCode, 'status code').toBe(200);
    expect(header(countGetResponse, 'content-type'), 'content type').toMatch(/application\/json/);
    expect(checkSchema(countGetResponse, expectedCountGetResponseBody), 'schema').toBeTruthy();
    const body = json(countGetResponse);
    expect(Object.keys(body), 'keys').toStrictEqual(['count']);
    expect(Number.isInteger(body.count), 'count is an integer').toBe(true);
    return body.count;
}

/** The count and the list, read while the list stayed the same. */
async function countWithList(): Promise<{ count: number; items: Array<{ id: number; name: string }> }> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const before = await listItems();
        const count = await getCount();
        const after = await listItems();
        if (before.length === after.length) return { count, items: after };
    }
    throw new Error('GET /api/items kept changing while the count was read');
}

test.describe('GET /api/items/count', () => {
    test('answers 200 JSON {count} equal to the number of items GET /api/items lists', async () => {
        const { count, items } = await countWithList();
        expect(count, 'count equals the number of items GET /api/items lists').toBe(items.length);
    });

    test('rises by exactly one after a successful POST /api/items', async () => {
        const { count: c0, items: list0 } = await countWithList();
        const name = unique('count-probe');
        const created = await createItem(name);
        expect(created.name).toBe(name);
        const { count: c1, items: list1 } = await countWithList();

        // Items other tests add meanwhile are allowed for: only this test's item may account for the change.
        const others = list1.filter((i) => i.name !== name && !list0.some((o) => o.id === i.id)).length;
        expect(list1.filter((i) => i.id === created.id), 'the new item is listed').toHaveLength(1);
        expect(c1 - others, 'count rose by exactly one').toBe(c0 + 1);
        expect(c1, 'count equals the list length after the POST').toBe(list1.length);
    });

    test('stays as it was after refused POSTs and still equals the list length', async () => {
        const { count: c0, items: list0 } = await countWithList();
        for (const body of [{}, { name: '' }, { name: '   ' }, { name: 123 }, { name: null }]) {
            const refused = await send({
                path: '/api/items',
                method: 'POST',
                body: JSON.stringify(body),
                headers: { 'Content-Type': 'application/json' },
            });
            expect(refused.statusCode, `status for ${JSON.stringify(body)}`).toBe(400);
            expect(json(refused), `body for ${JSON.stringify(body)}`).toStrictEqual({ error: 'name is required' });
        }
        const { count: c1, items: list1 } = await countWithList();

        const others = list1.filter((i) => !list0.some((o) => o.id === i.id)).length;
        expect(c1 - others, 'count unchanged by refused POSTs').toBe(c0);
        expect(c1, 'count equals the list length').toBe(list1.length);
    });

    test('equals the list length with the new item included', async () => {
        const name = unique('cp5');
        const created = await createItem(name);
        const { count, items } = await countWithList();
        expect(items.some((i) => i.id === created.id && i.name === name), 'the new item is listed').toBe(true);
        expect(count, 'count equals the list length, the new item included').toBe(items.length);
    });
});
