// Started from a Skyramp integration draft (skyramp generate integration rest --trace ...) of the labels service
// (e2e-repo-3).
import { test, SkyrampClient } from '@skyramp/skyramp';
import assert from 'assert';
import { LABELS_URL, authHeaders, parseBody } from '../support/app-api';

test.describe('labels service', () => {
    test('GET /health answers 200 {status: ok}', async () => {
        const client = new SkyrampClient();
        const response = await client.sendRequest({ url: LABELS_URL, path: '/health', method: 'GET', headers: authHeaders() });
        assert.strictEqual(response.statusCode, 200, 'status code');
        assert.deepStrictEqual(parseBody(response), { status: 'ok' });
    });
});
