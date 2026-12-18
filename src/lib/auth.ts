import crypto from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "wf_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || "dev-fallback-secret-change-in-prod";
}

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin1234";
}

/** Verify plaintext admin password using constant-time comparison. */
export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Create an HMAC-SHA256 signed session token containing an expiry timestamp. */
export function createSessionToken(now = Date.now()): string {
  const expiresAt = String(now + SESSION_TTL_MS);
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(expiresAt)
    .digest("hex");
  return `${expiresAt}.${sig}`;
}

/** Validate an HMAC-SHA256 signed session token and check expiration. */
export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expiresAtStr, sigHex] = parts;
  if (!/^[0-9a-f]{64}$/i.test(sigHex)) return false;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < now) return false;

  const expectedHex = crypto
    .createHmac("sha256", getSessionSecret())
    .update(expiresAtStr)
    .digest("hex");

  const a = Buffer.from(sigHex, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Check whether an incoming Next.js request carries a valid admin session cookie. */
export function isAdminRequest(req: NextRequest): boolean {
  const cookie = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(cookie);
}
