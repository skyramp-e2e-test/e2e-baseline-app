// Address of the app under test. Read only from SKYRAMP_TEST_SERVICE_URL_APP: a default address would
// quietly test the wrong place when this package runs outside Testbot.
export function appBaseUrl(): string {
    const url = process.env.SKYRAMP_TEST_SERVICE_URL_APP;
    if (!url) {
        throw new Error("SKYRAMP_TEST_SERVICE_URL_APP is not set: set it to the app's base URL");
    }
    return url;
}
