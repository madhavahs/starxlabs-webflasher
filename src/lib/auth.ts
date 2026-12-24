import crypto from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "wf_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const SCRYPT_KEY_LEN = 64;

export interface AdminSessionPayload {
  uid: string;
  username: string;
  exp: number;
}

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || "dev-fallback-secret-change-in-prod";
}

/** Hash a plaintext password with Node scrypt and a random 16-byte salt. */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

/** Verify a plaintext password against a stored `scrypt:<salt>:<hash>` string. */
export function verifyPasswordHash(candidate: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !/^[0-9a-f]{128}$/i.test(hashHex)) return false;

  try {
    const derived = crypto.scryptSync(candidate, salt, SCRYPT_KEY_LEN);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Verify plaintext password against env ADMIN_PASSWORD (used for bootstrap/legacy checks). */
export function verifyAdminPassword(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD || "admin1234";
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Create an HMAC-SHA256 signed session token encoding user id, username, and expiry. */
export function createSessionToken(
  user: { id: string; username: string },
  now = Date.now()
): string {
  const payload: AdminSessionPayload = {
    uid: user.id,
    username: user.username,
    exp: now + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("hex");
  return `${payloadB64}.${sig}`;
}

/** Parse and validate an HMAC-SHA256 signed session token, returning the payload or null. */
export function parseSessionToken(
  token: string | undefined,
  now = Date.now()
): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigHex] = parts;
  if (!payloadB64 || !/^[0-9a-f]{64}$/i.test(sigHex)) return null;

  const expectedHex = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("hex");

  const a = Buffer.from(sigHex, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length !== b.length || a.length === 0) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed.uid !== "string" ||
      typeof parsed.username !== "string" ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp < now
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      username: parsed.username,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/** Validate an HMAC-SHA256 signed session token and check expiration. */
export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  return parseSessionToken(token, now) !== null;
}

/** Extract and validate the admin session payload from a Next.js request. */
export function getAdminSession(req: NextRequest): AdminSessionPayload | null {
  const cookie = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return parseSessionToken(cookie);
}

/** Check whether an incoming Next.js request carries a valid admin session cookie. */
export function isAdminRequest(req: NextRequest): boolean {
  return getAdminSession(req) !== null;
}
