// Sign-in, the signed session cookie, /api/me and sign-out.
// Started from a Skyramp contract draft for GET /api/me.
import assert from "assert";
import { test } from "@skyramp/skyramp";
import { credentials, header, postLogin } from "../app-api";

test("sign-in ignores email case and spaces, redirects to /items and sets a signed session", async () => {
  const { email, password } = credentials();
  const response = await postLogin(`  ${email.toUpperCase()} `, password);
  assert.strictEqual(response.statusCode, 303);
  assert.strictEqual(header(response, "location"), "/items");
  const cookie = header(response, "set-cookie") || "";
  assert.match(cookie, /^session=s%3A[^;]+/, "signed session cookie");
  assert.match(cookie, /HttpOnly/);
});
