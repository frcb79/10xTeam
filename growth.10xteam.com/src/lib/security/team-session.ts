import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const TEAM_ACCESS_COOKIE = "team_access_v2";
const TTL_SECONDS = 8 * 60 * 60;

function signingKey(): string | null {
  // Existing server-only key; do not require or expose a new credential.
  const secret = process.env.TEAM_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const passcode = process.env.TEAM_ADMIN_PASSCODE;
  if (!secret || !passcode) return null;
  return createHmac("sha256", secret).update("10xteam/team-session/v2\0" + passcode).digest("hex");
}

function equal(a: string, b: string): boolean {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

export function validTeamPasscode(value: unknown): boolean {
  const expected = process.env.TEAM_ADMIN_PASSCODE;
  if (!expected || typeof value !== "string" || value.length > 512) return false;
  // Fixed length comparison, without logging submitted credentials.
  const digest = (v: string) => createHmac("sha256", "10xteam/passcode-comparison/v2").update(v).digest("hex");
  return equal(digest(value), digest(expected));
}

export function issueTeamSession(now = Date.now()): string | null {
  const key = signingKey();
  if (!key) return null;
  const body = `${Math.floor(now / 1000) + TTL_SECONDS}.${randomBytes(18).toString("base64url")}`;
  return body + "." + createHmac("sha256", key).update(body).digest("base64url");
}

export function verifyTeamSession(token: string | undefined, now = Date.now()): boolean {
  if (!token || token.length > 160) return false;
  const key = signingKey();
  if (!key) return false;
  const m = /^(\d{10})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return false;
  const expires = Number(m[1]);
  const current = Math.floor(now / 1000);
  if (expires <= current || expires > current + TTL_SECONDS) return false;
  return equal(m[3], createHmac("sha256", key).update(m[1] + "." + m[2]).digest("base64url"));
}

export async function hasTeamSession(): Promise<boolean> {
  return verifyTeamSession((await cookies()).get(TEAM_ACCESS_COOKIE)?.value);
}
