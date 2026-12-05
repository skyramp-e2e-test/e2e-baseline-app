// Started from a Skyramp contract draft (skyramp generate contract rest .../health --method GET).
import { test, expect, SkyrampClient, checkSchema } from '@skyramp/skyramp';
import { APP_URL, bodyOf } from '../support/app-api';

const expectedHealthGetResponseBody: string = `{
    "status": "ok"
}`;

for (const path of ["/health", "/healthz"]) {
    test(`GET ${path} answers 200 {"status": "ok"}`, async () => {
        const client = new SkyrampClient();
        const healthGetResponse = await client.sendRequest({
            url: APP_URL,
            path,
            method: "GET",
        });

        expect(healthGetResponse.statusCode, 'status code').toBe(200);
        expect(checkSchema(healthGetResponse, expectedHealthGetResponseBody), 'schema').toBeTruthy();
        expect(bodyOf(healthGetResponse), 'body').toStrictEqual({ status: "ok" });
    });
}
