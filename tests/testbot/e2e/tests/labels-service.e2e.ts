// Label service (e2e-repo-3): health, labels and the summary it builds from the app's items.
import { test, SkyrampClient, getBaseUrl } from "@skyramp/skyramp";
import * as assert from "assert";

const LABELS = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");

async function getJson(client: SkyrampClient, url: string, p: string) {
  const response = await client.sendRequest({ url, path: p, method: "GET", headers: {} });
  assert.strictEqual(response.statusCode, 200, `${url}${p} status code`);
  return JSON.parse(response.responseBody);
}

test("label service health answers 200 ok", async () => {
  const client = new SkyrampClient();
  assert.deepStrictEqual(await getJson(client, LABELS, "/health"), { status: "ok" });
});
