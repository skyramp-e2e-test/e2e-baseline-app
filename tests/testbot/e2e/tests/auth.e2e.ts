// Started from a Skyramp integration draft (POST /login, GET /api/me, POST /logout).
import { test, expect, SkyrampClient } from '@skyramp/skyramp';
import { APP_URL, bodyOf, headerOf, postLogin, seededCredentials } from '../support/app-api';

async function getMe(client: SkyrampClient, session?: string) {
    return client.sendRequest({
        url: APP_URL,
        path: "/api/me",
        method: "GET",
        ...(session === undefined ? {} : { cookies: { session } }),
    });
}

test('sign-in with the seeded user, email in any case, sets a session that /api/me reports', async () => {
    const client = new SkyrampClient();
    const { email, password } = seededCredentials();
    const loginPostResponse = await postLogin(client, email.toUpperCase(), password);

    expect(loginPostResponse.statusCode, 'status code').toBe(303);
    expect(headerOf(loginPostResponse, "location"), 'location').toMatch(/\/items$/);
    const session = (loginPostResponse as any).cookies?.session;
    expect(session, 'session cookie set').toBeTruthy();

    const meGetResponse = await getMe(client, session);
    expect(meGetResponse.statusCode, 'status code').toBe(200);
    expect(bodyOf(meGetResponse), 'body').toStrictEqual({ email: email.toLowerCase() });
});
