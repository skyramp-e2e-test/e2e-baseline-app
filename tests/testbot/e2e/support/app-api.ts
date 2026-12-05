// Shared request helpers for the API tests of e2e-baseline-app and its label service.
import { expect, SkyrampClient, getBaseUrl } from '@skyramp/skyramp';
import { randomUUID } from 'crypto';

export const APP_URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_APP', 'http://localhost:3000');
export const LABELS_URL = getBaseUrl('SKYRAMP_TEST_SERVICE_URL_LABELS', 'http://localhost:3100');

// The user the app's setup seeds; its password comes from the run's login variables.
export const TEST_EMAIL = 'test@example.com';
export function testPassword(): string {
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!password) throw new Error('SKYRAMP_UI_PASSWORD is not set');
    return password;
}

export const client = new SkyrampClient();

export type SendOptions = Parameters<SkyrampClient['sendRequest']>[0];
export type Response = Awaited<ReturnType<SkyrampClient['sendRequest']>> & {
    statusCode: number;
    responseBody?: string;
    responseHeaders?: Record<string, string>;
    cookies?: Record<string, string>;
};

export async function send(options: SendOptions): Promise<Response> {
    return (await client.sendRequest({ url: APP_URL, ...options })) as Response;
}

export function json(response: Response): any {
    return JSON.parse(response.responseBody ?? '');
}

/** A response header, looked up without regard to case. */
export function header(response: Response, name: string): string | undefined {
    const headers = response.responseHeaders ?? {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : headers[key];
}

export function unique(prefix: string): string {
    return `${prefix}-${randomUUID()}`;
}

export async function listItems(): Promise<Array<{ id: number; name: string; created_at: string }>> {
    const response = await send({ path: '/api/items', method: 'GET' });
    expect(response.statusCode, 'GET /api/items status').toBe(200);
    return json(response);
}

export async function createItem(name: string): Promise<{ id: number; name: string; created_at: string }> {
    const response = await send({
        path: '/api/items',
        method: 'POST',
        body: JSON.stringify({ name }),
        headers: { 'Content-Type': 'application/json' },
    });
    expect(response.statusCode, 'POST /api/items status').toBe(201);
    return json(response);
}

/** Signs in as the seeded user and returns the signed session cookie value. */
export async function signIn(email: string = TEST_EMAIL): Promise<string> {
    const response = await send({
        path: '/login',
        method: 'POST',
        formParams: { email, password: testPassword() },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(response.statusCode, 'POST /login status').toBe(303);
    const session = response.cookies?.session;
    expect(session, 'session cookie').toBeTruthy();
    return session as string;
}
