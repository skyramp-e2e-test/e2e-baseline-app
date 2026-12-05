// Contract tests for sign-in: POST /login, GET /api/me, POST /logout (started from a Skyramp contract draft).
import { test, expect, checkSchema, getResponseValue } from '@skyramp/skyramp';
import { send, json, header, testPassword, TEST_EMAIL } from '../support/app-api';

function login(email: string, password: string) {
    return send({
        path: '/login',
        method: 'POST',
        formParams: { email, password },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
}

test.describe('sign-in', () => {
    test('POST /login with the seeded user redirects to /items and GET /api/me reports the email', async () => {
        // Mixed case and a trailing space, which the app normalises.
        const loginResponse = await login('Test@Example.com ', testPassword());
        expect(loginResponse.statusCode, 'login status').toBe(303);
        expect(header(loginResponse, 'location'), 'login redirect').toBe('/items');
        const session = loginResponse.cookies?.session;
        expect(session, 'session cookie set').toBeTruthy();

        const expectedMeGetResponseBody: string = `{
            "email": "test@example.com"
        }`;
        const meGetResponse = await send({ path: '/api/me', method: 'GET', cookies: { session: session as string } });
        expect(meGetResponse.statusCode, 'status code').toBe(200);
        expect(checkSchema(meGetResponse, expectedMeGetResponseBody), 'schema').toBeTruthy();
        expect(getResponseValue(meGetResponse, 'email'), 'value').toBe(TEST_EMAIL);
        expect(json(meGetResponse)).toStrictEqual({ email: TEST_EMAIL });
    });
});
