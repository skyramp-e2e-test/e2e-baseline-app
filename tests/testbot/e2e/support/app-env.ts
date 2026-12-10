// Addresses and sign-in details the tests read from the environment.
// There is no default: outside Testbot a default address would quietly test the wrong place.

export function serviceUrl(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: set it to the address of the service under test`);
  return value.replace(/\/+$/, "");
}

/** The seeded test user's sign-in, from SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD. */
export function testUser(): { email: string; password: string } {
  const email = process.env.SKYRAMP_UI_USERNAME;
  const password = process.env.SKYRAMP_UI_PASSWORD;
  if (!email) throw new Error("SKYRAMP_UI_USERNAME is not set: set it to the seeded test user's email");
  if (!password) throw new Error("SKYRAMP_UI_PASSWORD is not set: set it to the seeded test user's password");
  return { email, password };
}
