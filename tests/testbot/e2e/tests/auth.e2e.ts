// Started from the Skyramp integration draft for POST /login -> GET /api/me -> POST /logout.
import { test, expect } from "@skyramp/skyramp";
import { APP_URL, SEEDED_EMAIL, SEEDED_PASSWORD, authHeaders, send } from "../support/app-api";

const sessionCookie = (setCookie: string | undefined) => /(?:^|,\s*)session=([^;]*)/.exec(setCookie || "");

test.describe("sign-in and session", () => {
  test("valid credentials sign in and the cookie identifies the user", async () => {
    const res = await send("POST", "/login", { form: { email: SEEDED_EMAIL, password: SEEDED_PASSWORD } });
    expect(res.status).toBe(303);
    expect(res.headers["location"]).toBe("/items");
    const setCookie = res.headers["set-cookie"];
    expect(setCookie).toMatch(/session=s%3A/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    const cookie = `session=${sessionCookie(setCookie)![1]}`;
    const me = await send("GET", "/api/me", { headers: { Cookie: cookie } });
    expect(me.status).toBe(200);
    expect(me.json).toStrictEqual({ email: SEEDED_EMAIL });
  });

  test("a malformed JSON body to /login is a client error", async ({ request }) => {
    const res = await request.post(`${APP_URL}/login`, {
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      data: '{"email":',
      maxRedirects: 0,
    });
    expect(res.status()).toBe(400);
    expect(sessionCookie(res.headers()["set-cookie"])).toBeNull();
  });

  test("GET /api/me without a session is refused", async () => {
    const res = await send("GET", "/api/me");
    expect(res.status).toBe(401);
    expect(res.json).toStrictEqual({ error: "Not signed in" });
  });

  test("logout clears the session cookie", async ({ request }) => {
    const login = await request.post(`${APP_URL}/login`, {
      form: { email: SEEDED_EMAIL, password: SEEDED_PASSWORD },
      maxRedirects: 0,
    });
    expect(login.status()).toBe(303);
    expect((await request.get(`${APP_URL}/api/me`)).status()).toBe(200);
    const res = await request.post(`${APP_URL}/logout`, { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toBe("/");
    const setCookie = res.headers()["set-cookie"] || "";
    expect(setCookie).toMatch(/^session=;/);
    expect(setCookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    const me = await request.get(`${APP_URL}/api/me`);
    expect(me.status()).toBe(401);
    expect(await me.json()).toStrictEqual({ error: "Not signed in" });
  });
});
