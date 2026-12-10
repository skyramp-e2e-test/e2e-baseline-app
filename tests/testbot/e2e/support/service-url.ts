// Address of a service under test, read only from its variable: a default would quietly test the wrong place.
export function serviceUrl(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set: give the address of the service these tests call`);
    }
    return value;
}
