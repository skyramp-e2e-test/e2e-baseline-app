// Integration tests for the e2e-repo-3 label service
// (started from a Skyramp integration draft).
import { test, expect, uniqueSuffix } from '@skyramp/skyramp';
import { client, json, LABELS_URL, Response } from '../support/app-api';

async function labels(path: string, method: string, body?: string): Promise<Response> {
    return (await client.sendRequest({
        url: LABELS_URL,
        path,
        method,
        body,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    })) as Response;
}

test.describe('label service', () => {
    test('creates a label from a trimmed name and refuses one without a name', async () => {
        const before = json(await labels('/api/labels', 'GET'));
        const name = uniqueSuffix('label');
        const labelsPostResponse = await client.sendRequest({
            url: LABELS_URL,
            path: '/api/labels',
            method: 'POST',
            body: JSON.stringify({ name: 'label-x' }),
            headers: { 'Content-Type': 'application/json' },
            dataOverride: { name: ` ${name} ` },
        }) as Response;
        expect(labelsPostResponse.statusCode, 'status code').toBe(201);
        const created = json(labelsPostResponse);
        expect(Number.isInteger(created.id), 'id is an integer').toBe(true);
        expect(created).toStrictEqual({ id: created.id, name });

        for (const body of ['{}', '{"name":"  "}']) {
            const refused = await labels('/api/labels', 'POST', body);
            expect(refused.statusCode, `status for ${body}`).toBe(400);
            expect(json(refused), `body for ${body}`).toStrictEqual({ error: 'name is required' });
        }

        const labelsGetResponse = await labels('/api/labels', 'GET');
        expect(labelsGetResponse.statusCode, 'status code').toBe(200);
        const after = json(labelsGetResponse);
        expect(after.filter((l: { id: number }) => l.id === created.id), 'created label listed').toStrictEqual([{ id: created.id, name }]);
        expect(after.length, 'only the created label was added').toBe(before.length + 1);
    });
});
