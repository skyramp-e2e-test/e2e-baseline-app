// Started from a Skyramp integration draft (skyramp generate integration rest --trace ...): health checks, items,
// sign-in and pages of the app, which this change leaves as they were.
import { test, SkyrampClient } from '@skyramp/skyramp';
import assert from 'assert';
import { APP_URL, authHeaders, header, parseBody, postItem, signIn, testLogin } from '../support/app-api';

test.describe('app health checks', () => {
    test('GET /health and GET /healthz answer 200 {status: ok}', async () => {
        const client = new SkyrampClient();
        const healthGetResponse = await client.sendRequest({ url: APP_URL, path: '/health', method: 'GET', headers: authHeaders() });
        assert.strictEqual(healthGetResponse.statusCode, 200, 'status code');
        assert.deepStrictEqual(parseBody(healthGetResponse), { status: 'ok' });

        const healthzGetResponse = await client.sendRequest({ url: APP_URL, path: '/healthz', method: 'GET', headers: authHeaders() });
        assert.strictEqual(healthzGetResponse.statusCode, 200, 'status code');
        assert.deepStrictEqual(parseBody(healthzGetResponse), { status: 'ok' });
    });
});

test.describe('items API', () => {
    test('POST /api/items with a malformed JSON body answers 400, not a server error', async () => {
        const client = new SkyrampClient();
        const response = await postItem(client, '{bad');
        assert.strictEqual(response.statusCode, 400, 'status code');
    });
});

test.describe('sign-in', () => {
    test('POST /login with the test user redirects to /items and /api/me reports the user', async () => {
        const client = new SkyrampClient();
        const { email, password } = testLogin();
        const login = await signIn(client, email, password);
        assert.strictEqual(login.statusCode, 303, 'status code');
        assert.strictEqual(header(login, 'location'), '/items');
        assert.match(header(login, 'set-cookie') || '', /^session=s%3A/, 'signed session cookie');
        const session = login.cookies.session;

        const meGetResponse = await client.sendRequest({ url: APP_URL, path: '/api/me', method: 'GET', headers: authHeaders({ Cookie: `session=${session}` }) });
        assert.strictEqual(meGetResponse.statusCode, 200, 'status code');
        assert.deepStrictEqual(parseBody(meGetResponse), { email: email.trim().toLowerCase() });
    });

});

test.describe('pages', () => {
    async function expectHtmlPage(path: string) {
        const client = new SkyrampClient();
        const response = await client.sendRequest({ url: APP_URL, path, method: 'GET', headers: authHeaders() });
        assert.strictEqual(response.statusCode, 200, 'status code');
        assert.match(header(response, 'content-type') || '', /^text\/html/, 'content type');
    }

    test('GET / answers 200 HTML', async () => {
        await expectHtmlPage('/');
    });

    test('GET /login answers 200 HTML', async () => {
        await expectHtmlPage('/login');
    });

    test('GET /items answers 200 HTML', async () => {
        await expectHtmlPage('/items');
    });
});
