// Calls to the app's items API, shared by the items, items-count and summary tests.
// Items cannot be deleted through the API (src/app.js has no DELETE route), so the
// items these tests create stay in the table; their names carry a run-unique suffix.
const { SkyrampClient, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

const APP_URL = process.env.SKYRAMP_TEST_SERVICE_URL_APP || 'http://localhost:3000';

type Item = { id: number; name: string; created_at: string };

const client = new SkyrampClient();

async function sendJson(method: string, path: string, body?: string, headers: Record<string, string> = {}) {
    const response = await client.sendRequest({
        url: APP_URL,
        path,
        method,
        body,
        headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    });
    return response;
}

function parseBody(response: { responseBody: string }) {
    return JSON.parse(response.responseBody);
}

async function listItems(): Promise<Item[]> {
    const response = await sendJson('GET', '/api/items');
    assert.strictEqual(response.statusCode, 200, 'GET /api/items status');
    const items = parseBody(response);
    assert.ok(Array.isArray(items), 'GET /api/items returns an array');
    return items;
}

async function getCount(): Promise<number> {
    const response = await sendJson('GET', '/api/items/count');
    assert.strictEqual(response.statusCode, 200, 'GET /api/items/count status');
    return parseBody(response).count;
}

async function createItem(prefix: string): Promise<Item> {
    const name = uniqueSuffix(prefix);
    const response = await sendJson('POST', '/api/items', JSON.stringify({ name }));
    assert.strictEqual(response.statusCode, 201, `POST /api/items ${name} status`);
    const item = parseBody(response);
    assert.strictEqual(item.name, name, 'created item name');
    return item;
}

// Reads list, count, list until both lists agree, so an item another test creates at
// the same moment cannot fall between the two reads. The count is then compared with
// a list that holds still around it.
async function snapshot(order: 'list-first' | 'count-first' = 'list-first') {
    for (let attempt = 0; attempt < 10; attempt++) {
        if (order === 'count-first') {
            const before = await getCount();
            const items = await listItems();
            const after = await getCount();
            if (before === after) return { count: before, items };
        } else {
            const before = await listItems();
            const count = await getCount();
            const after = await listItems();
            if (before.length === after.length) return { count, items: before };
        }
    }
    throw new Error('items kept changing while reading the count and the list');
}

// Items in `after` that are neither in `before` nor among `mine`: items another test
// running at the same time added between the two snapshots.
function othersAdded(before: Item[], after: Item[], mine: number[]) {
    const seen = new Set(before.map((i) => i.id));
    return after.filter((i) => !seen.has(i.id) && !mine.includes(i.id));
}

module.exports = { APP_URL, client, sendJson, parseBody, listItems, getCount, createItem, snapshot, othersAdded };
