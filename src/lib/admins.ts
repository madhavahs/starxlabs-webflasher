import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { get, put } from "@vercel/blob";
import { hashPassword, verifyPasswordHash } from "./auth";
import {
  getDataDir,
  getStorageMode,
  isNotFoundBlobError,
  withBlobAccess,
} from "./storage";
import { AdminUser, PublicAdminUser } from "./types";

const BLOB_ADMINS_PATH = "webflasher/admins.json";
const MIN_PASSWORD_LENGTH = 6;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

function getAdminsFilePath(): string {
  return path.join(getDataDir(), "admins.json");
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(username: string): string {
  const normalized = normalizeUsername(username);
  if (!USERNAME_PATTERN.test(normalized)) {
    throw new Error(
      "Username must be 3-32 characters using lowercase letters, numbers, '.', '_', or '-'."
    );
  }
  return normalized;
}

export function validatePassword(password: string): string {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  return password;
}

export function toPublicAdmin(admin: AdminUser): PublicAdminUser {
  return {
    id: admin.id,
    username: admin.username,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
  };
}

async function readAdminsRaw(): Promise<AdminUser[]> {
  if (getStorageMode() === "vercel-blob") {
    try {
      const result = await withBlobAccess((access) =>
        get(BLOB_ADMINS_PATH, { access, useCache: false })
      );
      if (!result || result.statusCode !== 200 || !result.stream) {
        return [];
      }
      const raw = await new Response(result.stream).text();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (isNotFoundBlobError(err)) {
        return [];
      }
      throw err;
    }
  }

  await fs.mkdir(getDataDir(), { recursive: true });
  try {
    const raw = await fs.readFile(getAdminsFilePath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeAdminsRaw(admins: AdminUser[]): Promise<void> {
  const json = JSON.stringify(admins, null, 2);

  if (getStorageMode() === "vercel-blob") {
    await withBlobAccess((access) =>
      put(BLOB_ADMINS_PATH, json, {
        access,
        allowOverwrite: true,
        addRandomSuffix: false,
        contentType: "application/json",
      })
    );
    return;
  }

  await fs.mkdir(getDataDir(), { recursive: true });
  const target = getAdminsFilePath();
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, json, "utf8");
  await fs.rename(tmp, target);
}

/**
 * List all admin accounts. Automatically seeds the initial bootstrap admin from
 * ADMIN_USERNAME (default "admin") and ADMIN_PASSWORD when none exist yet.
 */
export async function listAdmins(): Promise<AdminUser[]> {
  const existing = await readAdminsRaw();
  if (existing.length > 0) {
    return existing;
  }

  const bootstrapUsername = normalizeUsername(process.env.ADMIN_USERNAME || "admin") || "admin";
  const bootstrapPassword = process.env.ADMIN_PASSWORD || "admin1234";
  const now = new Date().toISOString();

  const initial: AdminUser = {
    id: crypto.randomUUID(),
    username: bootstrapUsername,
    passwordHash: hashPassword(bootstrapPassword),
    createdAt: now,
    updatedAt: now,
  };

  await writeAdminsRaw([initial]);
  return [initial];
}

export async function findAdminById(id: string): Promise<AdminUser | null> {
  const all = await listAdmins();
  return all.find((a) => a.id === id) ?? null;
}

export async function authenticateAdmin(
  username: string,
  password: string
): Promise<AdminUser | null> {
  const normalized = normalizeUsername(username);
  if (!normalized || typeof password !== "string") return null;

  const all = await listAdmins();
  const match = all.find((a) => a.username === normalized);
  if (!match) return null;

  if (!verifyPasswordHash(password, match.passwordHash)) {
    return null;
  }
  return match;
}

export async function createAdmin(username: string, password: string): Promise<AdminUser> {
  const validUsername = validateUsername(username);
  const validPassword = validatePassword(password);

  const all = await listAdmins();
  if (all.some((a) => a.username === validUsername)) {
    throw new Error(`Admin username "${validUsername}" already exists.`);
  }

  const now = new Date().toISOString();
  const created: AdminUser = {
    id: crypto.randomUUID(),
    username: validUsername,
    passwordHash: hashPassword(validPassword),
    createdAt: now,
    updatedAt: now,
  };

  all.push(created);
  await writeAdminsRaw(all);
  return created;
}

export async function updateAdminPassword(
  id: string,
  newPassword: string
): Promise<AdminUser | null> {
  const validPassword = validatePassword(newPassword);
  const all = await listAdmins();
  const idx = all.findIndex((a) => a.id === id);
  if (idx === -1) return null;

  const updated: AdminUser = {
    ...all[idx],
    passwordHash: hashPassword(validPassword),
    updatedAt: new Date().toISOString(),
  };
  all[idx] = updated;
  await writeAdminsRaw(all);
  return updated;
}

export async function deleteAdmin(id: string, actingAdminId: string): Promise<boolean> {
  if (id === actingAdminId) {
    throw new Error("You cannot delete your own active admin account.");
  }

  const all = await listAdmins();
  const target = all.find((a) => a.id === id);
  if (!target) return false;

  if (all.length <= 1) {
    throw new Error("Cannot delete the last remaining admin account.");
  }

  const remaining = all.filter((a) => a.id !== id);
  await writeAdminsRaw(remaining);
  return true;
}
