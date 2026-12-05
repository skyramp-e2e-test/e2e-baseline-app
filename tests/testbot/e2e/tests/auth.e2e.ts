// Sign-in, session cookie, /api/me and sign-out.
import { test, expect } from "@playwright/test";
import { SkyrampClient } from "@skyramp/skyramp";
import { randomUUID } from "crypto";
import { APP_URL, postLogin, sessionCookie, signIn, testUser } from "../support/app-session";

test("the seeded user signs in and /api/me returns them", async ({ request }) => {
  const res = await postLogin(request, testUser());
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/items");
  const setCookie = res.headersArray().find((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith("session="));
  expect(setCookie?.value).toMatch(/HttpOnly/);
  expect(setCookie?.value).toMatch(/SameSite=Lax/);
  const cookie = sessionCookie(res) as string;
  const client = new SkyrampClient();
  const meGetResponse = await client.sendRequest({
    url: APP_URL,
    path: "/api/me",
    method: "GET",
    headers: { Cookie: `session=${cookie}` },
  });
  expect(meGetResponse.statusCode).toBe(200);
  expect(JSON.parse(meGetResponse.responseBody)).toEqual({ email: testUser().email });
});

test("a wrong password is refused without a session", async ({ request }) => {
  const wrong = await postLogin(request, { email: testUser().email, password: `wrong-${randomUUID()}` });
  expect(wrong.status()).toBe(303);
  expect(wrong.headers()["location"]).toBe("/login?error=1");
  expect(sessionCookie(wrong)).toBeUndefined();
});

test("an email containing a NUL character is refused like an unknown email", async ({ request }) => {
  const res = await request.post(`${APP_URL}/login`, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    data: "email=a%00b&password=x",
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/login?error=1");
  expect(sessionCookie(res)).toBeUndefined();
});

test("a malformed JSON sign-in body answers 400 without a session", async ({ request }) => {
  const res = await request.post(`${APP_URL}/login`, {
    headers: { "Content-Type": "application/json" },
    data: "{bad",
    maxRedirects: 0,
  });
  expect(res.status()).toBe(400);
  expect(sessionCookie(res)).toBeUndefined();
});

test("/api/me without a valid session answers 401", async ({ request }) => {
  const anon = await request.get(`${APP_URL}/api/me`);
  expect(anon.status()).toBe(401);
  expect(await anon.json()).toEqual({ error: "Not signed in" });

});

test("POST /logout clears the session and goes home", async ({ request }) => {
  await signIn(request);
  expect((await request.get(`${APP_URL}/api/me`)).status()).toBe(200);
  const res = await request.post(`${APP_URL}/logout`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/");
  const clear = res.headersArray().find((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith("session=;"));
  expect(clear?.value).toMatch(/Expires=Thu, 01 Jan 1970/);
  const me = await request.get(`${APP_URL}/api/me`);
  expect(me.status()).toBe(401);
});
