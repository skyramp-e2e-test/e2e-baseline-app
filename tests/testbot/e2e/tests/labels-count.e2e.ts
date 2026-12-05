// Started from a Skyramp integration draft (skyramp generate integration rest, playwright/javascript).
// e2e-repo-3: GET /api/labels/count answers the number of labels held, as JSON {"count": <integer>}.
// The cases compare the count with the whole label list, so they run one after another.
const { test, SkyrampClient, getBaseUrl, getValue, uniqueSuffix } = require('@skyramp/skyramp');
const assert = require('assert');

// URL for test requests
const URL_localhost = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

test.describe.configure({ mode: 'serial' });

function header(response, name) {
    const headers = response.responseHeaders || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? String(headers[key]) : '';
}

async function getCount(client) {
    const countGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/labels/count",
        method: "GET"
    });
    assert.strictEqual(countGetResponse.statusCode, 200, 'status code');
    assert.match(header(countGetResponse, 'content-type'), /^application\/json/);
    const body = JSON.parse(countGetResponse.responseBody);
    assert.deepStrictEqual(Object.keys(body), ['count']);
    assert.strictEqual(typeof body.count, 'number');
    assert.ok(Number.isInteger(body.count), `count ${body.count} is an integer`);
    return body.count;
}

async function getLabels(client) {
    const labelsGetResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/labels",
        method: "GET"
    });
    assert.strictEqual(labelsGetResponse.statusCode, 200, 'status code');
    const labels = JSON.parse(labelsGetResponse.responseBody);
    assert.ok(Array.isArray(labels), 'GET /api/labels answers an array');
    return labels;
}

async function createLabel(client, base) {
    // Request Body
    const labelsPostRequestBody = `{
        "name": "${base}"
    }`;
    const name = uniqueSuffix(base);
    // Execute Request
    const labelsPostResponse = await client.sendRequest({
        url: URL_localhost,
        path: "/api/labels",
        method: "POST",
        body: labelsPostRequestBody,
        dataOverride: {"name": name}
    });
    assert.strictEqual(labelsPostResponse.statusCode, 201, 'status code');
    assert.strictEqual(getValue(labelsPostResponse, "name"), name);
    return name;
}

test('count answers an integer equal to the number of listed labels', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const name = await createLabel(client, "lab-a");

    const labels = await getLabels(client);
    assert.ok(labels.some((i) => i.name === name), 'created label is listed');
    const count = await getCount(client);
    assert.strictEqual(count, labels.length);
});

test('count goes up by exactly one for each label created', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    await createLabel(client, "lab-b");
    assert.strictEqual(await getCount(client), c0 + 1);

    await createLabel(client, "lab-b");
    const c2 = await getCount(client);
    assert.strictEqual(c2, c0 + 2);
    assert.strictEqual((await getLabels(client)).length, c2);
});

test('refused label creations leave the count unchanged', async () => {
    test.setTimeout(30000);
    const client = new SkyrampClient();
    const c0 = await getCount(client);

    for (const body of ['{}', '{"name":""}', '{"name":"  "}', '{"name":5}']) {
        const labelsPostResponse = await client.sendRequest({
            url: URL_localhost,
            path: "/api/labels",
            method: "POST",
            body: body
        });
        assert.strictEqual(labelsPostResponse.statusCode, 400, `status code for ${body}`);
        assert.deepStrictEqual(JSON.parse(labelsPostResponse.responseBody), { error: 'name is required' }, `body for ${body}`);
    }

    assert.strictEqual(await getCount(client), c0);
});
