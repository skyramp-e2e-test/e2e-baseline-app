// The app's pages and its unknown-route answer. Started from a Skyramp contract draft.
import { test, SkyrampClient } from "@skyramp/skyramp";
import assert from "assert";
import { APP_URL, authHeaders, header, json } from "../support/services";

test("GET /, /login and /items serve HTML and an unknown route answers 404", async () => {
  const client = new SkyrampClient();
  for (const path of ["/", "/login", "/items"]) {
    const pageResponse = await client.sendRequest({ url: APP_URL, path, method: "GET", headers: authHeaders() });
    assert.strictEqual(pageResponse.statusCode, 200, `${path} status code`);
    assert.ok((header(pageResponse, "content-type") || "").includes("text/html"), `${path} is HTML`);
  }

  const nopeGetResponse = await client.sendRequest({ url: APP_URL, path: "/api/nope", method: "GET", headers: authHeaders() });
  assert.strictEqual(nopeGetResponse.statusCode, 404, "status code");
  assert.deepStrictEqual(json(nopeGetResponse), { error: "Not found" });
});
