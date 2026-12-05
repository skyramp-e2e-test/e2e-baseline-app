// Shared request helpers for the app's backend tests (Skyramp client).
import { SkyrampClient, getBaseUrl, ResponseV2 } from '@skyramp/skyramp';

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

/** The response body parsed as JSON. */
export function bodyOf(response: ResponseV2): any {
    return JSON.parse((response as any).responseBody);
}

/** A response header, looked up case-insensitively. */
export function headerOf(response: ResponseV2, name: string): string | undefined {
    const headers: Record<string, string> = (response as any).responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : headers[key];
}

/** Signs in with the given credentials and returns the POST /login response (the 303, not followed). */
export async function postLogin(client: SkyrampClient, email: string, password: string): Promise<ResponseV2> {
    return client.sendRequest({
        url: APP_URL,
        path: "/login",
        method: "POST",
        formParams: { email, password },
    });
}

/** The seeded user's login, read from the run's environment. */
export function seededCredentials(): { email: string; password: string } {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
    return { email, password };
}

/** GET /api/items, parsed. */
export async function listItems(client: SkyrampClient): Promise<Array<{ id: number; name: string; created_at: string }>> {
    const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET" });
    if ((response as any).statusCode !== 200) throw new Error(`GET /api/items answered ${(response as any).statusCode}`);
    return bodyOf(response);
}
