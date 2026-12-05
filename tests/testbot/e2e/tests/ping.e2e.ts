// Started from a Skyramp contract draft (skyramp generate contract rest http://localhost:3000/api/ping --method GET).
// GET /api/ping answers 200 with {"pong": true}, without sign-in.
import { test, SkyrampClient, checkSchema } from '@skyramp/skyramp';
import assert from 'assert';
import { APP_URL, authHeaders, header, parseBody, signIn, testLogin } from '../support/app-api';

test.describe('GET /api/ping', () => {
    test('answers 200 {pong: true} without a session', async () => {
        const client = new SkyrampClient();
        const expectedPingGetResponseBody = `{
            "pong": true
        }`;

        const pingGetResponse = await client.sendRequest({
            url: APP_URL,
            path: '/api/ping',
            method: 'GET',
            headers: authHeaders(),
        });

        assert.strictEqual(pingGetResponse.statusCode, 200, 'status code');
        assert.match(header(pingGetResponse, 'content-type') || '', /^application\/json/, 'content type');
        assert.ok(checkSchema(pingGetResponse, expectedPingGetResponseBody), 'schema should match');
        assert.deepStrictEqual(parseBody(pingGetResponse), { pong: true });
    });

    test('answers 200 {pong: true} with a signed-in session too', async () => {
        const client = new SkyrampClient();
        const { email, password } = testLogin();
        const login = await signIn(client, email, password);
        assert.strictEqual(login.statusCode, 303, 'sign-in status');
        const session = login.cookies && login.cookies.session;
        assert.ok(session, 'sign-in set a session cookie');

        const pingGetResponse = await client.sendRequest({
            url: APP_URL,
            path: '/api/ping',
            method: 'GET',
            headers: authHeaders({ Cookie: `session=${session}` }),
        });

        assert.strictEqual(pingGetResponse.statusCode, 200, 'status code');
        assert.deepStrictEqual(parseBody(pingGetResponse), { pong: true });
    });

    test('POST /api/ping is not routed and answers the JSON 404 like any unknown path', async () => {
        const client = new SkyrampClient();
        const pingPostResponse = await client.sendRequest({ url: APP_URL, path: '/api/ping', method: 'POST', headers: authHeaders() });
        const unknownResponse = await client.sendRequest({ url: APP_URL, path: '/api/does-not-exist', method: 'GET', headers: authHeaders() });

        assert.strictEqual(pingPostResponse.statusCode, 404, 'status code');
        assert.deepStrictEqual(parseBody(pingPostResponse), { error: 'Not found' });
        assert.strictEqual(unknownResponse.statusCode, 404, 'unknown path status code');
        assert.deepStrictEqual(parseBody(unknownResponse), { error: 'Not found' });
    });
});
