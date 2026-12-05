// Started from a Skyramp contract draft for POST /api/labels on the labels service (e2e-repo-3).
import { expect } from "@playwright/test";
import { test, SkyrampClient, getBaseUrl, uniqueSuffix } from "@skyramp/skyramp";

const LABELS_URL = getBaseUrl("SKYRAMP_TEST_SERVICE_URL_LABELS", "http://localhost:3100");
const bodyOf = (res: any) => JSON.parse(res.responseBody);

test("POST /api/labels creates a trimmed label, refuses a missing name, and lists it", async () => {
  const client = new SkyrampClient();
  const labelsPostRequestBody = `{
    "name": "lbl-1"
  }`;
  const name = uniqueSuffix("lbl-1");
  const labelsPostResponse = await client.sendRequest({
    url: LABELS_URL,
    path: "/api/labels",
    method: "POST",
    body: labelsPostRequestBody,
    headers: { "Content-Type": "application/json" },
    dataOverride: { name: `  ${name}  ` },
  });

  expect(labelsPostResponse.statusCode).toBe(201);
  const label = bodyOf(labelsPostResponse);
  expect(Object.keys(label).sort()).toStrictEqual(["id", "name"]);
  expect(Number.isInteger(label.id)).toBe(true);
  expect(label.name).toBe(name);

  for (const bad of [{}, { name: "" }]) {
    const res = await client.sendRequest({
      url: LABELS_URL, path: "/api/labels", method: "POST", body: JSON.stringify(bad),
      headers: { "Content-Type": "application/json" },
    });
    expect(res.statusCode, JSON.stringify(bad)).toBe(400);
    expect(bodyOf(res), JSON.stringify(bad)).toStrictEqual({ error: "name is required" });
  }

  const list = await client.sendRequest({ url: LABELS_URL, path: "/api/labels", method: "GET" });
  expect(list.statusCode).toBe(200);
  expect(bodyOf(list)).toContainEqual({ id: label.id, name });
});
