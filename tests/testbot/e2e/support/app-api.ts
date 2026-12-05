// Shared request helpers for the Testbot API tests of the app (port 3000) and the labels service (port 3100).
import { SkyrampClient, getBaseUrl } from '@skyramp/skyramp';

export const APP_URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');
export const LABELS_URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_LABELS', 'http://localhost:3100');

export type Item = { id: number; name: string; created_at: string };

/** Headers every request carries: the run's bearer token when one is set, plus any extra. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (process.env.SKYRAMP_TEST_TOKEN && process.env.SKYRAMP_TEST_TOKEN !== '') {
        headers['Authorization'] = 'Bearer ' + process.env.SKYRAMP_TEST_TOKEN;
    }
    return headers;
}

export function parseBody(response: { responseBody: string }): any {
    return JSON.parse(response.responseBody);
}

/** A header of a Skyramp response, looked up case-insensitively. */
export function header(response: { responseHeaders?: Record<string, string> }, name: string): string | undefined {
    const entries = Object.entries(response.responseHeaders || {});
    const found = entries.find(([key]) => key.toLowerCase() === name.toLowerCase());
    return found ? found[1] : undefined;
}

export function uniqueName(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function getCount(client: SkyrampClient): Promise<number> {
    const response = await client.sendRequest({ url: APP_URL, path: '/api/items/count', method: 'GET', headers: authHeaders() });
    if (response.statusCode !== 200) throw new Error(`GET /api/items/count answered ${response.statusCode}`);
    return parseBody(response).count;
}

export async function listItems(client: SkyrampClient): Promise<Item[]> {
    const response = await client.sendRequest({ url: APP_URL, path: '/api/items', method: 'GET', headers: authHeaders() });
    if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
    return parseBody(response);
}

/**
 * The count and the list read with no other write in between: count, list, count again, retried until both counts
 * agree, so an item another test adds at the same time cannot make them differ.
 */
export async function countWithList(client: SkyrampClient): Promise<{ count: number; items: Item[] }> {
    for (let attempt = 0; attempt < 10; attempt++) {
        const before = await getCount(client);
        const items = await listItems(client);
        const after = await getCount(client);
        if (before === after) return { count: after, items };
    }
    throw new Error('the item table kept changing while the count and the list were read');
}

export async function postItem(client: SkyrampClient, body: string) {
    return client.sendRequest({
        url: APP_URL,
        path: '/api/items',
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body,
    });
}

export async function createItem(client: SkyrampClient, name: string): Promise<Item> {
    const response = await postItem(client, JSON.stringify({ name }));
    if (response.statusCode !== 201) throw new Error(`POST /api/items answered ${response.statusCode}: ${response.responseBody}`);
    return parseBody(response);
}

/** Signs in through POST /login with the run's test login and returns the response (a 303 that sets the session). */
export async function signIn(client: SkyrampClient, email: string, password: string) {
    return client.sendRequest({
        url: APP_URL,
        path: '/login',
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
        body: new URLSearchParams({ email, password }).toString(),
    });
}

/** The run's test login, read from the environment. */
export function testLogin(): { email: string; password: string } {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) throw new Error('SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in');
    return { email, password };
}
