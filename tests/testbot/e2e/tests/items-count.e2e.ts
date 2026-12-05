// Started from a Skyramp contract draft (skyramp generate contract rest http://localhost:3000/api/items/count --method GET).
// GET /api/items/count must answer {"count": <integer>} equal to the number of items GET /api/items lists.
import { test, SkyrampClient, checkSchema, getResponseValue } from '@skyramp/skyramp';
import assert from 'assert';
import {
    APP_URL, Item, authHeaders, countWithList, createItem, header, parseBody, postItem, uniqueName,
} from '../support/app-api';

// These tests compare the count before and after their own writes: run them one after another.
test.describe.configure({ mode: 'serial' });

/** Items another test added after `lastId`, apart from the ones this test made. */
function othersAfter(items: Item[], lastId: number, mine: number[]): number {
    return items.filter((item) => item.id > lastId && !mine.includes(item.id)).length;
}

function lastIdOf(items: Item[]): number {
    return items.reduce((max, item) => Math.max(max, item.id), 0);
}

test.describe('GET /api/items/count', () => {
    test('answers 200 JSON with a non-negative integer count', async () => {
        const client = new SkyrampClient();
        const expectedCountGetResponseBody = `{
            "count": 18
        }`;

        const countGetResponse = await client.sendRequest({
            url: APP_URL,
            path: '/api/items/count',
            method: 'GET',
            headers: authHeaders(),
        });

        assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
        assert.match(header(countGetResponse, 'content-type') || '', /^application\/json/, 'content type');
        assert.ok(checkSchema(countGetResponse, expectedCountGetResponseBody), 'schema should match');
        const body = parseBody(countGetResponse);
        assert.deepStrictEqual(Object.keys(body), ['count'], 'only a count field');
        assert.strictEqual(typeof getResponseValue(countGetResponse, 'count'), 'number', 'count is a number, not a string');
        assert.ok(Number.isInteger(body.count), 'count is an integer');
        assert.ok(body.count >= 0, 'count is not negative');
    });

    test('equals the number of items GET /api/items lists', async () => {
        const client = new SkyrampClient();
        await createItem(client, uniqueName('count-list'));
        const { count, items } = await countWithList(client);
        assert.strictEqual(count, items.length, 'count === items listed');
    });

    test('rises by exactly 1 after one item is created and still equals the list', async () => {
        const client = new SkyrampClient();
        const before = await countWithList(client);
        const created = await createItem(client, uniqueName('count-item'));
        const after = await countWithList(client);
        const others = othersAfter(after.items, lastIdOf(before.items), [created.id]);
        assert.ok(after.items.some((item) => item.id === created.id && item.name === created.name), 'created item listed');
        assert.strictEqual(after.count, before.count + 1 + others, 'count rose by 1');
        assert.strictEqual(after.count, after.items.length, 'count === items listed');
    });

    test('rises by exactly 2 after two items are created and still equals the list', async () => {
        const client = new SkyrampClient();
        const before = await countWithList(client);
        const first = await createItem(client, uniqueName('count-pair'));
        const second = await createItem(client, uniqueName('count-pair'));
        const after = await countWithList(client);
        const others = othersAfter(after.items, lastIdOf(before.items), [first.id, second.id]);
        assert.strictEqual(after.count, before.count + 2 + others, 'count rose by 2');
        assert.strictEqual(after.count, after.items.length, 'count === items listed');
    });

    test('is unchanged when a POST without a name is refused', async () => {
        const client = new SkyrampClient();
        const before = await countWithList(client);
        const itemsPost1Response = await postItem(client, '{}');
        assert.strictEqual(itemsPost1Response.statusCode, 400, 'status code');
        assert.deepStrictEqual(parseBody(itemsPost1Response), { error: 'name is required' });
        const after = await countWithList(client);
        const others = othersAfter(after.items, lastIdOf(before.items), []);
        assert.strictEqual(after.count, before.count + others, 'count unchanged');
        assert.strictEqual(after.count, after.items.length, 'count === items listed');
    });

    test('equals the number listed after three items are created in a row', async () => {
        const client = new SkyrampClient();
        for (let i = 0; i < 3; i++) await createItem(client, uniqueName('multi'));
        const { count, items } = await countWithList(client);
        assert.strictEqual(count, items.length, 'count === items listed');
    });

    test('counts a name with surrounding spaces once, stored trimmed', async () => {
        const client = new SkyrampClient();
        const name = uniqueName('padded');
        const before = await countWithList(client);
        const response = await postItem(client, JSON.stringify({ name: `  ${name}  ` }));
        assert.strictEqual(response.statusCode, 201, 'status code');
        const created = parseBody(response);
        assert.strictEqual(created.name, name, 'name trimmed');
        const after = await countWithList(client);
        const others = othersAfter(after.items, lastIdOf(before.items), [created.id]);
        assert.strictEqual(after.count, before.count + 1 + others, 'count rose by 1');
        assert.strictEqual(after.count, after.items.length, 'count === items listed');
    });

    test('is unchanged when blank or non-string names are refused', async () => {
        const client = new SkyrampClient();
        const before = await countWithList(client);
        for (const body of [{ name: '   ' }, { name: '' }, { name: 123 }, { name: null }]) {
            const response = await postItem(client, JSON.stringify(body));
            assert.strictEqual(response.statusCode, 400, `status code for ${JSON.stringify(body)}`);
            assert.deepStrictEqual(parseBody(response), { error: 'name is required' }, `body for ${JSON.stringify(body)}`);
        }
        const after = await countWithList(client);
        const others = othersAfter(after.items, lastIdOf(before.items), []);
        assert.strictEqual(after.count, before.count + others, 'count unchanged');
        assert.strictEqual(after.count, after.items.length, 'count === items listed');
    });

    test('is the exact stored total, not one more', async () => {
        const client = new SkyrampClient();
        await createItem(client, uniqueName('not-inflated'));
        const { count, items } = await countWithList(client);
        assert.notStrictEqual(count, items.length + 1, 'count is not inflated by one');
        assert.strictEqual(count, items.length, 'count === items listed');
    });
});
