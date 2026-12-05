// Sign-in, session and sign-out of e2e-baseline-app: POST /login, GET /api/me, POST /logout.
// Started from a Skyramp integration draft of login -> /api/me -> logout -> /api/me.
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { APP_URL, FORM, formBody, header, json, seededUser, send, sessionCookie, signIn } from "../support/app-api";

async function expectRefusedSignIn(fields: Record<string, string>) {
  const res = await send("POST", "/login", { body: formBody(fields), headers: FORM });
  expect(res.statusCode, res.responseBody).toBe(303);
  expect(header(res, "location")).toBe("/login?error=1");
  expect(sessionCookie(res)).toBeUndefined();
}

test.describe("POST /login", () => {
  test("signs in with the right credentials", async () => {
    const user = seededUser();
    const res = await send("POST", "/login", { body: formBody(user), headers: FORM });
    expect(res.statusCode).toBe(303);
    expect(header(res, "location")).toBe("/items");
    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/^session=s%3A/);
    const me = await send("GET", "/api/me", { headers: { Cookie: cookie! } });
    expect(me.statusCode).toBe(200);
    expect(json(me)).toStrictEqual({ email: user.email });
  });

  test("refuses a wrong password, an unknown email and an empty body", async () => {
    const user = seededUser();
    await expectRefusedSignIn({ email: user.email, password: `${user.password}-wrong` });
    await expectRefusedSignIn({ email: `nobody-${Date.now()}@example.com`, password: user.password });
    await expectRefusedSignIn({});
    expect((await send("GET", "/api/me")).statusCode).toBe(401);
  });

  test("refuses an email containing a NUL character like any unknown email", async () => {
    await expectRefusedSignIn({ email: "a\u0000b", password: "x" });
  });

  // Not valid JSON, which the Skyramp client refuses to send, so this goes through Playwright's request client.
  test("a malformed JSON body is not a server error and sets no session", async ({ request }) => {
    const res = await request.post(`${APP_URL}/login`, {
      headers: { "Content-Type": "application/json" },
      data: "{bad",
      maxRedirects: 0,
    });
    expect(res.status(), await res.text()).toBeLessThan(500);
    if (res.status() === 303) expect(res.headers()["location"]).toBe("/login?error=1");
    else expect(res.status()).toBe(400);
    expect(res.headers()["set-cookie"] || "").not.toContain("session=s%3A");
  });
});

test.describe("GET /api/me", () => {
  test("answers 401 without a session", async () => {
    const res = await send("GET", "/api/me");
    expect(res.statusCode).toBe(401);
    expect(json(res)).toStrictEqual({ error: "Not signed in" });
  });

});

test.describe("POST /logout", () => {
  test("clears the session", async () => {
    const cookie = await signIn();
    expect((await send("GET", "/api/me", { headers: { Cookie: cookie } })).statusCode).toBe(200);
    const res = await send("POST", "/logout", { headers: { Cookie: cookie } });
    expect(res.statusCode).toBe(303);
    expect(header(res, "location")).toBe("/");
    const setCookie = header(res, "set-cookie") || "";
    expect(setCookie).toMatch(/^session=;/);
    expect(setCookie).toContain("Expires=Thu, 01 Jan 1970");
    // The jar applies the clearing Set-Cookie: no session cookie remains.
    const me = await send("GET", "/api/me");
    expect(me.statusCode).toBe(401);
    expect(json(me)).toStrictEqual({ error: "Not signed in" });
  });
});
