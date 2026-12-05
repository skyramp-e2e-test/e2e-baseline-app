// Signing in as the seeded user, and /api/me.
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import { APP_URL, authHeaders, credentials, json } from "./api-client";

test.describe("POST /login", () => {
  test("signs the seeded user in and sets a session /api/me accepts", async () => {
    const client = new SkyrampClient();
    const { email: seeded, password } = credentials();
    const mixedCase = seeded.charAt(0).toUpperCase() + seeded.slice(1, seeded.indexOf("@")).toUpperCase() + seeded.slice(seeded.indexOf("@"));
    for (const email of [seeded, ` ${mixedCase} `]) {
      const loginPostResponse = await client.sendRequest({
        url: APP_URL,
        path: "/login",
        method: "POST",
        headers: authHeaders(),
        formParams: { email, password },
      });
      expect(loginPostResponse.statusCode, email).toBe(303);
      expect(loginPostResponse.responseHeaders?.["Location"], email).toBe("/items");
      expect(loginPostResponse.responseHeaders?.["Set-Cookie"], email).toMatch(/^session=/);
      const session = loginPostResponse.cookies?.session;
      expect(session, email).toBeTruthy();
      const meGetResponse = await client.sendRequest({
        url: APP_URL,
        path: "/api/me",
        method: "GET",
        headers: authHeaders(),
        cookies: { session: session! },
      });
      expect(meGetResponse.statusCode, email).toBe(200);
      expect(json(meGetResponse), email).toStrictEqual({ email: seeded.trim().toLowerCase() });
    }
  });
});
