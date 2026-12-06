// Shared request helpers for the e2e-baseline-app API tests (Skyramp client).
import { SkyrampClient, getBaseUrl } from '@skyramp/skyramp';

export const APP_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_APP", "http://localhost:3000");
export const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

// The seeded test user's sign-in comes from the run's login variables.
export function seededCredentials(): { email: string; password: string } {
    const email = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
    return { email, password };
}

export const client = new SkyrampClient();

/** The parsed JSON body of a Skyramp response. */
export function jsonBody(response: any): any {
    return JSON.parse(response.responseBody);
}

/** A response header, looked up case-insensitively. */
export function header(response: any, name: string): string | undefined {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : headers[key];
}

/** POST /login with form-encoded credentials; redirects are not followed. */
export async function postLogin(email: string, password: string): Promise<any> {
    return client.sendRequest({
        url: APP_URL,
        path: "/login",
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        formParams: { email, password },
    });
}

/** Signs in as the seeded user and returns the "session=..." cookie pair. */
export async function signIn(): Promise<string> {
    const { email, password } = seededCredentials();
    const response = await postLogin(email, password);
    const setCookie = header(response, "Set-Cookie") || "";
    const pair = setCookie.split(";")[0];
    if (response.statusCode !== 303 || !pair.startsWith("session=")) {
        throw new Error(`sign-in failed: ${response.statusCode} ${setCookie}`);
    }
    return pair;
}

/** GET /api/items, parsed. */
export async function listItems(): Promise<any[]> {
    const response = await client.sendRequest({ url: APP_URL, path: "/api/items", method: "GET", headers: {} });
    if (response.statusCode !== 200) throw new Error(`GET /api/items answered ${response.statusCode}`);
    return jsonBody(response);
}
