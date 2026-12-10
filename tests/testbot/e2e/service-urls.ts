// Addresses of the services these tests call. Each comes only from its variable: a default address
// would quietly test the wrong place when the package runs outside Testbot.
export function serviceUrl(envVar: string): string {
    const url = process.env[envVar];
    if (!url) {
        throw new Error(`${envVar} is not set: point it at the running service these tests call`);
    }
    return url;
}

/** The value of a response header, whatever case the client gives its name in. */
export function headerValue(headers: Record<string, unknown>, name: string): string {
    const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
    const value = key === undefined ? undefined : headers[key];
    return Array.isArray(value) ? value.join(', ') : String(value ?? '');
}
