// Started from a Skyramp contract draft (skyramp generate contract rest .../nope --method GET).
import { test, expect, SkyrampClient } from '@skyramp/skyramp';
import { APP_URL, bodyOf, headerOf } from '../support/app-api';

test('pages /, /login and /items and the stylesheet are served', async () => {
    const client = new SkyrampClient();
    const expected: Array<[string, RegExp, string]> = [
        ["/", /text\/html/, "<html"],
        ["/login", /text\/html/, "<html"],
        ["/items", /text\/html/, 'data-testid="items-list"'],
        ["/static/styles.css", /text\/css/, ""],
    ];
    for (const [path, type, marker] of expected) {
        const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
        expect(response.statusCode, `status for ${path}`).toBe(200);
        expect(headerOf(response, "content-type"), `content type for ${path}`).toMatch(type);
        expect((response as any).responseBody, `body for ${path}`).toContain(marker);
    }
});

test('an unknown path answers 404 {"error": "Not found"}', async () => {
    const client = new SkyrampClient();
    const nopeGetResponse = await client.sendRequest({
        url: APP_URL,
        path: "/nope",
        method: "GET",
    });

    expect(nopeGetResponse.statusCode, 'status code').toBe(404);
    expect(bodyOf(nopeGetResponse), 'body').toStrictEqual({ error: "Not found" });
});
