// Started from a Skyramp contract draft for GET /api/me.
import { expect } from "@playwright/test";
import { test, SkyrampClient } from "@skyramp/skyramp";
import { APP_URL, testUser } from "../support/app-session";

const bodyOf = (res: any) => JSON.parse(res.responseBody);

/** "test@example.com" -> "  TEST@Example.com " */
function mixedCasePadded(email: string): string {
  const [local, domain] = email.split("@");
  return `  ${local.toUpperCase()}@${domain.charAt(0).toUpperCase()}${domain.slice(1)} `;
}

async function me(client: SkyrampClient, session?: string) {
  return client.sendRequest({
    url: APP_URL,
    path: "/api/me",
    method: "GET",
    ...(session ? { cookies: { session } } : {}),
  });
}

test("sign-in with the seeded user redirects to /items and /api/me reports the user", async () => {
  const client = new SkyrampClient();
  const { email, password } = testUser();
  for (const typed of [email, mixedCasePadded(email)]) {
    const loginPostResponse = await client.sendRequest({
      url: APP_URL, path: "/login", method: "POST", formParams: { email: typed, password },
    });
    expect(loginPostResponse.statusCode, typed).toBe(303);
    expect(loginPostResponse.responseHeaders["Location"], typed).toBe("/items");
    expect(loginPostResponse.responseHeaders["Set-Cookie"], typed).toMatch(/^session=s%3A/);

    const meGetResponse = await me(client, loginPostResponse.cookies.session);
    expect(meGetResponse.statusCode).toBe(200);
    expect(bodyOf(meGetResponse)).toStrictEqual({ email: email.toLowerCase() });
  }
});
