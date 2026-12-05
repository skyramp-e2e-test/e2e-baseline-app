// e2e-repo-3's label service and its summary of e2e-baseline-app's items.
// Started from a Skyramp integration draft (create label -> list labels -> summary).
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";
import assert from "assert";
import { jsonBody } from "../support/app-api";

const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_E2E_REPO_3", "http://localhost:3100");

test("labels are created, refused without a name, and listed", async () => {
  const client = new SkyrampClient();
  const labelsPostRequestBody = `{
        "name": "lbl-x"
    }`;
  const labelsPostResponse = await client.sendRequest({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    body: labelsPostRequestBody,
    dataOverride: { name: uniqueSuffix("lbl-x") },
  });
  assert.strictEqual(labelsPostResponse.statusCode, 201, "status code");
  const created = jsonBody(labelsPostResponse);
  assert.ok(Number.isInteger(created.id), "id is an integer");
  assert.match(created.name, /^lbl-x/, "name");

  for (const body of [`{}`, `{"name": "  "}`]) {
    const refused = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "POST", body });
    assert.strictEqual(refused.statusCode, 400, `status code for ${body}`);
    assert.deepStrictEqual(jsonBody(refused), { error: "name is required" }, `error for ${body}`);
  }

  const labelsGetResponse = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  assert.strictEqual(labelsGetResponse.statusCode, 200, "status code");
  assert.deepStrictEqual(
    jsonBody(labelsGetResponse).filter((l: any) => l.id === created.id),
    [created],
    "list holds the created label"
  );
});
