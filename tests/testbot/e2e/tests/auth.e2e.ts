// Started from a Skyramp integration draft of GET /api/me then POST /logout.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, client, credentials, header, parseBody, postLogin } from "../support/app-api";

test.describe("sign-in, /api/me and sign-out", () => {
  test("valid credentials, in any case and padded, sign in", async () => {
    const { email, password } = credentials();
    const response = await postLogin(`  ${email.toUpperCase()}  `, password);
    expect(response.statusCode).toBe(303);
    expect(header(response, "Location")).toBe("/items");
    const cookie = /(session=[^;]+)/.exec(header(response, "Set-Cookie") ?? "")?.[1];
    expect(cookie).toBeTruthy();
    const me = await client.sendRequest({ url: APP_URL, path: "/api/me", method: "GET", headers: { Cookie: cookie! } });
    expect(me.statusCode).toBe(200);
    expect(parseBody(me)).toEqual({ email: email.toLowerCase() });
  });
});
