// Contract tests for GET /api/ping, the liveness check (started from a Skyramp contract draft).
import { test, expect, checkSchema, getResponseValue } from '@skyramp/skyramp';
import { send, json, header, signIn } from '../support/app-api';

test.describe('GET /api/ping', () => {
    test('answers 200 {"pong": true} to an anonymous caller', async () => {
        const expectedPingGetResponseBody: string = `{
            "pong": true
        }`;
        const pingGetResponse = await send({ path: '/api/ping', method: 'GET' });

        expect(pingGetResponse.statusCode, 'status code').toBe(200);
        expect(header(pingGetResponse, 'content-type'), 'content type').toMatch(/application\/json/);
        expect(checkSchema(pingGetResponse, expectedPingGetResponseBody), 'schema').toBeTruthy();
        const body = json(pingGetResponse);
        expect(body).toStrictEqual({ pong: true });
        expect(typeof body.pong, 'pong is a boolean').toBe('boolean');
        expect(getResponseValue(pingGetResponse, 'pong'), 'value').toBe(true);
    });

    test('answers the same with a signed session cookie or a tampered one', async () => {
        const session = await signIn();

        const signedIn = await send({ path: '/api/ping', method: 'GET', cookies: { session } });
        expect(signedIn.statusCode, 'status with signed cookie').toBe(200);
        expect(json(signedIn)).toStrictEqual({ pong: true });

        const tampered = await send({ path: '/api/ping', method: 'GET', cookies: { session: 's%3Afoo.bar' } });
        expect(tampered.statusCode, 'status with tampered cookie').toBe(200);
        expect(json(tampered)).toStrictEqual({ pong: true });
    });

    test('routes only GET: POST /api/ping gets the JSON 404 every unknown route gets', async () => {
        const post = await send({
            path: '/api/ping',
            method: 'POST',
            body: '{}',
            headers: { 'Content-Type': 'application/json' },
        });
        const unknown = await send({ path: '/api/does-not-exist', method: 'GET' });

        expect(post.statusCode, 'POST /api/ping status').toBe(404);
        expect(json(post)).toStrictEqual({ error: 'Not found' });
        expect(unknown.statusCode, 'GET /api/does-not-exist status').toBe(404);
        expect(json(unknown)).toStrictEqual({ error: 'Not found' });
    });
});
