// Started from a Skyramp contract draft (malformed-json.spec.js). The Skyramp client validates a request body
// before sending it and refuses one that is not JSON, so the malformed bodies go through Playwright's request client.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, readItemCount } from "../support/app-api";

const JSON_HEADERS = { "Content-Type": "application/json" };

test.describe("malformed JSON request bodies", () => {
  test("POST /api/items with a malformed JSON body is refused with 400 and stores nothing", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await readItemCount(client);
    const res = await request.post(`${APP_URL}/api/items`, { headers: JSON_HEADERS, data: '{"name":' });
    assert.strictEqual(res.status(), 400, "status code");
    assert.strictEqual(await readItemCount(client), before, "count unchanged");
  });

  test("malformed JSON bodies on items, login and ping are client errors, not server errors", async ({ request }) => {
    const client = new SkyrampClient();
    const before = await readItemCount(client);
    const items = await request.post(`${APP_URL}/api/items`, { headers: JSON_HEADERS, data: '{"name":' });
    const login = await request.post(`${APP_URL}/login`, { headers: JSON_HEADERS, data: '{"email":', maxRedirects: 0 });
    const ping = await request.fetch(`${APP_URL}/api/ping`, { method: "GET", headers: JSON_HEADERS, data: '{"name":"ok"' });
    assert.deepStrictEqual(
      { items: items.status(), login: login.status(), ping: ping.status() },
      { items: 400, login: 400, ping: 400 },
      "each malformed body is answered 400",
    );
    assert.strictEqual(await readItemCount(client), before, "count unchanged");
  });
});
