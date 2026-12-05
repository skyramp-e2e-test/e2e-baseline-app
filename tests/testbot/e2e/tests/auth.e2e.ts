// Started from a Skyramp integration draft for POST /login, GET /api/me, POST /logout.
import { test } from "@skyramp/skyramp";
import { expect, request } from "@playwright/test";
import { APP_URL, json, send } from "../support/app-api";

function credentials(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email || !password) throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set");
  return { email, password };
}

function sessionCookie(setCookie: string | undefined): string | null {
  const match = /session=[^;]+/.exec(setCookie || "");
  return match ? match[0] : null;
}

test.describe("sign-in session", () => {
  test("valid credentials answer 303 to /items with a session that /api/me reads", async () => {
    const { email, password } = credentials();
    const login = await send(APP_URL, "POST", "/login", { form: { email, password } });
    expect(login.statusCode).toBe(303);
    expect(login.responseHeaders["Location"]).toBe("/items");
    const cookie = sessionCookie(login.responseHeaders["Set-Cookie"]);
    expect(cookie).not.toBeNull();
    const me = await send(APP_URL, "GET", "/api/me", { cookie: cookie as string });
    expect(me.statusCode).toBe(200);
    expect(json(me)).toEqual({ email: "test@example.com" });
  });

  test("POST /login with a malformed JSON body is not answered with a server error", async () => {
    const ctx = await request.newContext({ baseURL: APP_URL });
    try {
      const login = await ctx.post("/login", {
        headers: { "Content-Type": "application/json" },
        data: "{bad",
        maxRedirects: 0,
      });
      expect(login.status()).toBeLessThan(500);
      if (login.status() === 303) expect(login.headers()["location"]).toBe("/login?error=1");
      else expect(login.status()).toBe(400);
      expect(sessionCookie(login.headers()["set-cookie"])).toBeNull();
    } finally {
      await ctx.dispose();
    }
  });
});
