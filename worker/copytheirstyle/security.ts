// Copy Their Style access-control helpers (kept separate from Rawatlogi's worker/rawatlogi/auth.ts).
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
export const isLoopback = (url: string) => LOOPBACK.includes(new URL(url).hostname);

// Constant-time comparison: hash both values first so lengths match.
async function sameSecret(a: string, b: string) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

/** True only for `Bearer <token>` matching a configured token of at least 32 characters. */
export async function tokenValid(header: string | undefined, expected: string | undefined) {
  if (!expected || expected.length < 32) return false;
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return !!match && (await sameSecret(match[1].trim(), expected));
}
