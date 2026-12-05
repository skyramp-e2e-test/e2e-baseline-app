// Started from a Skyramp v1.3.56 integration draft (skyramp generate integration rest --framework playwright --language javascript).
// Checks GET /api/labels/count on the labels service (e2e-repo-3): {"count": <integer>} equal to the number of labels held.
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";

// URL for test requests
const URL_labels = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

// The count checks compare before/after totals, so this file's tests must not interleave.
test.describe.configure({ mode: "serial" });

const headers: Record<string, string> = {};

async function readCount(client: SkyrampClient): Promise<number> {
    const countGetResponse = await client.sendRequest({ url: URL_labels, path: "/api/labels/count", method: "GET", headers });
    assert.strictEqual(countGetResponse.statusCode, 200, "status code of GET /api/labels/count");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], `body is {"count": N}: ${countGetResponse.responseBody}`);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number: ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), `count is an integer: ${countGetResponse.responseBody}`);
    return body.count;
}

async function readLabels(client: SkyrampClient): Promise<Array<{ id: number; name: string }>> {
    const labelsGetResponse = await client.sendRequest({ url: URL_labels, path: "/api/labels", method: "GET", headers });
    assert.strictEqual(labelsGetResponse.statusCode, 200, "status code of GET /api/labels");
    const labels = JSON.parse(labelsGetResponse.responseBody);
    assert.ok(Array.isArray(labels), `GET /api/labels returns an array: ${labelsGetResponse.responseBody}`);
    return labels;
}

async function createLabel(client: SkyrampClient): Promise<{ id: number; name: string }> {
    // Request Body
    const labelsPostRequestBody = `{
        "name": "probe"
    }`;
    const name = uniqueSuffix("probe");
    const labelsPostResponse = await client.sendRequest({
        url: URL_labels,
        path: "/api/labels",
        method: "POST",
        body: labelsPostRequestBody,
        headers: headers,
        dataOverride: { name },
    });
    assert.strictEqual(labelsPostResponse.statusCode, 201, `status code of POST /api/labels: ${labelsPostResponse.responseBody}`);
    const created = JSON.parse(labelsPostResponse.responseBody);
    assert.strictEqual(created.name, name, "created label carries the name sent");
    return created;
}

test("label count is an integer equal to the label list length", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const labels = await readLabels(client);
    const countGetResponse = await client.sendRequest({ url: URL_labels, path: "/api/labels/count", method: "GET", headers });

    assert.strictEqual(countGetResponse.statusCode, 200, "status code");
    assert.match(String(countGetResponse.responseHeaders["Content-Type"]), /^application\/json/, "Content-Type");
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ["count"], `body is {"count": N}: ${countGetResponse.responseBody}`);
    assert.strictEqual(typeof body.count, "number", `count is a JSON number, not a string: ${countGetResponse.responseBody}`);
    assert.ok(Number.isInteger(body.count), "count is an integer");
    assert.strictEqual(body.count, labels.length, "count equals the length of GET /api/labels");
});

test("label count rises by exactly one for each created label", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    const first = await createLabel(client);
    const c1 = await readCount(client);
    assert.strictEqual(c1, c0 + 1, "count after one create is count before + 1");
    const labelsAfterFirst = await readLabels(client);
    assert.ok(labelsAfterFirst.some((l) => l.id === first.id && l.name === first.name), "created label is in GET /api/labels");
    assert.strictEqual(c1, labelsAfterFirst.length, "count still equals the length of GET /api/labels");

    const second = await createLabel(client);
    const c2 = await readCount(client);
    assert.strictEqual(c2, c0 + 2, "count after two creates is count before + 2");
    const labelsAfterSecond = await readLabels(client);
    assert.ok(labelsAfterSecond.some((l) => l.id === second.id && l.name === second.name), "second label is in GET /api/labels");
    assert.strictEqual(c2, labelsAfterSecond.length, "count still equals the length of GET /api/labels");
});

test("refused label creates leave the label count unchanged", async () => {
    test.setTimeout(60000);
    const client = new SkyrampClient();

    const c0 = await readCount(client);

    // Request Body
    const labelsPost1RequestBody = `{}`;
    const labelsPost1Response = await client.sendRequest({
        url: URL_labels,
        path: "/api/labels",
        method: "POST",
        body: labelsPost1RequestBody,
        headers: headers,
    });
    assert.strictEqual(labelsPost1Response.statusCode, 400, "status code of POST {}");

    const labelsPost2Response = await client.sendRequest({
        url: URL_labels,
        path: "/api/labels",
        method: "POST",
        body: `{"name": "  "}`,
        headers: headers,
    });
    assert.strictEqual(labelsPost2Response.statusCode, 400, "status code of POST blank name");

    const c1 = await readCount(client);
    assert.strictEqual(c1, c0, "count after refused creates equals count before");
});
