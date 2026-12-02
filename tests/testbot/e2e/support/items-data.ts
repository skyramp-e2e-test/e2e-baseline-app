// Shared by the Testbot item tests: where the app is, and run-unique item names.
// The app has no route that deletes an item, so every name a test saves ends in "-tb<run id>";
// .skyramp/cleanup/delete-test-items.sh removes rows named that way.
import { randomBytes } from "crypto";

export const appUrl = process.env.SKYRAMP_TEST_SERVICE_URL_APP || "http://localhost:3000";
export const uiUrl = process.env.SKYRAMP_TEST_SERVICE_URL_UI || appUrl;

/** A value no other run or test uses, for names the test finds its own records by. */
export function uniqueSuffix(): string {
  return `tb${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
}
