/**
 * Single-user passcode gate. The session cookie holds an HMAC of a fixed message keyed by
 * AUTH_SECRET + APP_PASSCODE, so changing either one signs everybody out. Web Crypto only,
 * so it runs in the proxy (edge) and in route handlers alike.
 */
export const SESSION_COOKIE = "sl_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365; // a year: this lives on one phone

const enc = new TextEncoder();

async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  const code = process.env.APP_PASSCODE;
  if (!secret || !code) return null;
  return `${secret}:${code}`;
}

export async function sessionToken(): Promise<string | null> {
  const key = secretKey();
  return key ? hmac(key, "strengthlog:v1") : null;
}

export async function isValidSession(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const expected = await sessionToken();
  if (!expected || expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export function passcodeMatches(input: string): boolean {
  const code = process.env.APP_PASSCODE ?? "";
  if (!code || input.length !== code.length) return false;
  let diff = 0;
  for (let i = 0; i < code.length; i++) diff |= code.charCodeAt(i) ^ input.charCodeAt(i);
  return diff === 0;
}
