// Helpers shared by the count endpoint tests: read a JSON body, and the length of a list
// read twice in a row with the same result, so a count read in between can be compared with it.
import assert from 'assert';
import { SkyrampClient } from '@skyramp/skyramp';

type Response = { statusCode: number; responseBody?: string; responseHeaders?: Record<string, string> };

export function jsonBody(response: Response): any {
    return JSON.parse(response.responseBody ?? '');
}

export function header(response: Response, name: string): string | undefined {
    const headers = response.responseHeaders ?? {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    if (key === undefined) return undefined;
    const value: unknown = headers[key];
    return Array.isArray(value) ? value.join(', ') : String(value);
}

/**
 * Reads the list, then the count, then the list again, until both list reads agree
 * (another writer may add a record in between), and returns the list length and the count.
 */
export async function listLengthAndCount(
    client: SkyrampClient,
    url: string,
    listPath: string,
    countPath: string,
): Promise<{ length: number; countResponse: Response }> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const before = await client.sendRequest({ url, path: listPath, method: 'GET' });
        assert.strictEqual(before.statusCode, 200, `GET ${listPath} status code`);
        const countResponse = await client.sendRequest({ url, path: countPath, method: 'GET' });
        const after = await client.sendRequest({ url, path: listPath, method: 'GET' });
        assert.strictEqual(after.statusCode, 200, `GET ${listPath} status code`);
        const lengthBefore = jsonBody(before).length;
        if (lengthBefore === jsonBody(after).length) return { length: lengthBefore, countResponse };
    }
    throw new Error(`${listPath} kept changing while its count was read`);
}
