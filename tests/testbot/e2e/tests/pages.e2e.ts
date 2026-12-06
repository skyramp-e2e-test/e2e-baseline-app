// The pages and stylesheet the app serves.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, header } from "../support/app-api";

test("home, login and items pages and the stylesheet are served", async () => {
  const client = new SkyrampClient();
  const expected: Array<[string, RegExp]> = [
    ["/", /^text\/html/],
    ["/login", /^text\/html/],
    ["/items", /^text\/html/],
    ["/static/styles.css", /^text\/css/],
  ];
  for (const [path, contentType] of expected) {
    const response = await client.sendRequest({ url: APP_URL, path, method: "GET" });
    assert.strictEqual(response.statusCode, 200, `${path} status code`);
    assert.match(header(response, "content-type") || "", contentType, `${path} content type`);
  }
});
