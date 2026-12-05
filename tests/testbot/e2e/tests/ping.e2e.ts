// Started from a Skyramp contract draft (skyramp generate contract rest .../api/ping --method GET).
import { test, expect, SkyrampClient, checkSchema } from '@skyramp/skyramp';
import { APP_URL, bodyOf, headerOf, postLogin, seededCredentials } from '../support/app-api';

const expectedPingGetResponseBody: string = `{
    "pong": true
}`;

test('GET /api/ping answers 200 {"pong": true} without a session', async () => {
    const client = new SkyrampClient();
    const pingGetResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/ping",
        method: "GET",
    });

    expect(pingGetResponse.statusCode, 'status code').toBe(200);
    expect(headerOf(pingGetResponse, "content-type"), 'content type').toMatch(/application\/json/);
    expect(checkSchema(pingGetResponse, expectedPingGetResponseBody), 'schema').toBeTruthy();
    expect(bodyOf(pingGetResponse), 'body').toStrictEqual({ pong: true });
});

test('GET /api/ping answers the same with a session cookie and with a query string', async () => {
    const client = new SkyrampClient();
    const { email, password } = seededCredentials();
    const loginResponse = await postLogin(client, email, password);
    expect(loginResponse.statusCode, 'login status').toBe(303);
    const session = (loginResponse as any).cookies?.session;
    expect(session, 'session cookie').toBeTruthy();

    const signedIn = await client.sendRequest({
        url: APP_URL,
        path: "/api/ping",
        method: "GET",
        cookies: { session },
    });
    expect(signedIn.statusCode, 'status code with session').toBe(200);
    expect(bodyOf(signedIn), 'body with session').toStrictEqual({ pong: true });

    const withQuery = await client.sendRequest({
        url: APP_URL,
        path: "/api/ping",
        method: "GET",
        queryParams: { x: 1 },
    });
    expect(withQuery.statusCode, 'status code with query').toBe(200);
    expect(bodyOf(withQuery), 'body with query').toStrictEqual({ pong: true });
});
