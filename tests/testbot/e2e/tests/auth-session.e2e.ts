// Started from a Skyramp integration draft of POST /login -> GET /api/me -> POST /logout.
import { test, SkyrampClient } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, FORM_HEADERS, body, credentials, header, postLogin, sessionCookie } from "../support/app-api";

async function me(client: SkyrampClient, cookie?: string): Promise<any> {
  return client.sendRequest({
    url: APP_URL, path: "/api/me", method: "GET", headers: cookie ? { Cookie: cookie } : {},
  });
}

test.describe("sign-in session", () => {
  test("POST /login with the right credentials starts a signed session", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const loginPostResponse = await postLogin(client, email, password);

    expect(loginPostResponse.statusCode).toBe(303);
    expect(header(loginPostResponse, "Location")).toBe("/items");
    const setCookie = header(loginPostResponse, "Set-Cookie") as string;
    expect(setCookie).toMatch(/^session=s%3A/);
    expect(setCookie).toMatch(/HttpOnly/);

    const meGetResponse = await me(client, sessionCookie(loginPostResponse));
    expect(meGetResponse.statusCode).toBe(200);
    expect(body(meGetResponse)).toStrictEqual({ email: email.toLowerCase() });
  });

  test("POST /login with a wrong password, an unknown email or empty fields starts no session", async () => {
    const client = new SkyrampClient();
    const { email } = credentials();
    const attempts = [
      new URLSearchParams({ email, password: "wrong" }).toString(),
      new URLSearchParams({ email: "nobody@example.com", password: "password123" }).toString(),
      "",
    ];
    for (const form of attempts) {
      const response = await client.sendRequest({
        url: APP_URL, path: "/login", method: "POST", body: form, headers: FORM_HEADERS,
      });
      expect(response.statusCode, `POST /login ${form}`).toBe(303);
      expect(header(response, "Location"), `POST /login ${form}`).toBe("/login?error=1");
      expect(sessionCookie(response), `POST /login ${form}`).toBeUndefined();
    }
    const meGetResponse = await me(client);
    expect(meGetResponse.statusCode).toBe(401);
  });

  test("POST /login matches the email ignoring surrounding spaces and case", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const loginPostResponse = await postLogin(client, `  ${email.toUpperCase()} `, password);
    expect(loginPostResponse.statusCode).toBe(303);
    expect(header(loginPostResponse, "Location")).toBe("/items");

    const meGetResponse = await me(client, sessionCookie(loginPostResponse));
    expect(meGetResponse.statusCode).toBe(200);
    expect(body(meGetResponse)).toStrictEqual({ email: "test@example.com" });
  });

  test("GET /api/me refuses with 401 when nobody is signed in or the cookie is tampered", async () => {
    const client = new SkyrampClient();
    for (const cookie of [undefined, "session=test@example.com", "session=s%3Atest%40example.com.forged"]) {
      const response = await me(client, cookie);
      expect(response.statusCode, `cookie ${cookie}`).toBe(401);
      expect(body(response), `cookie ${cookie}`).toStrictEqual({ error: "Not signed in" });
    }
  });

  test("POST /logout clears the session cookie and redirects home", async () => {
    const client = new SkyrampClient();
    const { email, password } = credentials();
    const cookie = sessionCookie(await postLogin(client, email, password));
    expect(cookie).toBeDefined();

    const logoutPostResponse = await client.sendRequest({
      url: APP_URL, path: "/logout", method: "POST", headers: { Cookie: cookie as string },
    });
    expect(logoutPostResponse.statusCode).toBe(303);
    expect(header(logoutPostResponse, "Location")).toBe("/");
    const setCookie = header(logoutPostResponse, "Set-Cookie") as string;
    expect(setCookie).toMatch(/^session=;/);
    const expires = /Expires=([^;]+)/.exec(setCookie);
    expect(expires).not.toBeNull();
    expect(new Date((expires as RegExpExecArray)[1]).getTime()).toBeLessThan(Date.now());

    // A client that applies the cleared cookie sends no session.
    const meGetResponse = await me(client, sessionCookie(logoutPostResponse));
    expect(meGetResponse.statusCode).toBe(401);
    expect(body(meGetResponse)).toStrictEqual({ error: "Not signed in" });
  });
});
