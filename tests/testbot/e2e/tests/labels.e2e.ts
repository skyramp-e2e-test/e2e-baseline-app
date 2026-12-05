// Started from a Skyramp contract draft (skyramp generate contract rest .../api/labels --method POST).
// Checks the e2e-repo-3 label service, which this repo's app feeds through GET /api/summary.
import { test, expect, SkyrampClient, uniqueSuffix } from '@skyramp/skyramp';
import { LABELS_URL, bodyOf } from '../support/app-api';

async function listLabels(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const response = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
    expect(response.statusCode, 'list status').toBe(200);
    return bodyOf(response);
}

test('POST /api/labels creates a trimmed label and refuses a missing or blank name', async () => {
    const client = new SkyrampClient();
    const before = await listLabels(client);
    const name = uniqueSuffix("lab");

    const labelsPostRequestBody: string = `{
        "name": "lab-x"
    }`;
    const labelsPostResponse = await client.sendRequest({
        url: LABELS_URL,
        path: "/api/labels",
        method: "POST",
        body: labelsPostRequestBody,
        dataOverride: { "name": `  ${name}  ` },
    });
    expect(labelsPostResponse.statusCode, 'status code').toBe(201);
    const created = bodyOf(labelsPostResponse);
    expect(Number.isInteger(created.id), 'id is an integer').toBe(true);
    expect(created, 'body').toStrictEqual({ id: created.id, name });

    for (const body of ['{}', '{"name":" "}']) {
        const refused = await client.sendRequest({
            url: LABELS_URL,
            path: "/api/labels",
            method: "POST",
            body,
            headers: { "Content-Type": "application/json" },
        });
        expect(refused.statusCode, `status for ${body}`).toBe(400);
        expect(bodyOf(refused), `body for ${body}`).toStrictEqual({ error: "name is required" });
    }

    const after = await listLabels(client);
    expect(after, 'created label listed').toContainEqual({ id: created.id, name });
    const beforeIds = new Set(before.map((label) => label.id));
    const added = after.filter((label) => !beforeIds.has(label.id));
    for (const label of added) {
        expect(label.name.trim(), 'no refused label stored').not.toBe("");
    }
});
