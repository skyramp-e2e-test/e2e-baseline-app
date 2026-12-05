// Pages, static assets and the not-found answer. Started from a Skyramp contract draft of an unknown path.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL } from "../support/app-api";

test("pages answer HTML and the stylesheet is served", async () => {
  const client = new SkyrampClient();
  for (const [path, title] of [
    ["/", "<title>Home - E2E Baseline App</title>"],
    ["/login", "<title>Login - E2E Baseline App</title>"],
    ["/items", "<title>Items - E2E Baseline App</title>"],
  ]) {
    const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${path} status code`);
    assert.match(response.responseHeaders["Content-Type"], /^text\/html/, `${path} content type`);
    assert.ok(response.responseBody.includes(title), `${path} title`);
    if (path === "/items") assert.ok(response.responseBody.includes('data-testid="items-list"'), "items list element");
  }
  const css = await client.sendRequest({ url: APP_URL, path: "/static/styles.css", method: "GET" });
  assert.strictEqual(css.statusCode, 200, "stylesheet status code");
  assert.match(css.responseHeaders["Content-Type"], /^text\/css/, "stylesheet content type");
});
