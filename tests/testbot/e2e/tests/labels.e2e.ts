// Started from a Skyramp contract draft for POST /api/labels (e2e-repo-3 label service).
import { test } from "@skyramp/skyramp";
import { expect } from "@playwright/test";
import { LABELS_URL, json, send } from "../support/app-api";

test.describe("label service", () => {
  test("GET /health answers 200 {status: ok}", async () => {
    const response = await send(LABELS_URL, "GET", "/health");
    expect(response.statusCode).toBe(200);
    expect(json(response)).toEqual({ status: "ok" });
  });
});
