import fs from "fs/promises";
import fsSync from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { Readable } from "stream";
import { del, get, head, put } from "@vercel/blob";
import {
  BoardType,
  DEFAULT_ESP_CONFIG,
  DEFAULT_UNO_CONFIG,
  EspConfig,
  FirmwareProfile,
  FirmwareVariant,
  PublicFirmwareProfile,
  UnoConfig,
} from "./types";

const MAX_FILE_SIZE_BYTES = 16 * 1024 * 1024; // 16 MB
const BLOB_METADATA_PATH = "webflasher/firmwares.json";
export const BLOB_UPLOADS_PREFIX = "webflasher/uploads/";

export type StorageMode = "vercel-blob" | "filesystem" | "ephemeral-tmp";
export type BlobAccessMode = "private" | "public";

let detectedBlobAccess: BlobAccessMode | null = null;

/** Determine which storage backend is active based on environment variables. */
export function getStorageMode(): StorageMode {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
    return "vercel-blob";
  }
  if (process.env.WEBFLASHER_DATA_DIR) {
    return "filesystem";
  }
  if (process.env.VERCEL) {
    return "ephemeral-tmp";
  }
  return "filesystem";
}

export function getBlobAccessMode(): BlobAccessMode {
  const configured = process.env.BLOB_ACCESS?.toLowerCase();
  if (configured === "public" || configured === "private") {
    return configured;
  }
  return detectedBlobAccess ?? "private";
}

function isBlobAccessError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === "BlobAccessError" ||
    Boolean(e.message && /access.*(private|public)|public.*store|private.*store/i.test(e.message))
  );
}

export async function withBlobAccess<T>(fn: (access: BlobAccessMode) => Promise<T>): Promise<T> {
  const initial = getBlobAccessMode();
  try {
    const res = await fn(initial);
    if (!process.env.BLOB_ACCESS) {
      detectedBlobAccess = initial;
    }
    return res;
  } catch (err) {
    if (!process.env.BLOB_ACCESS && isBlobAccessError(err)) {
      const fallback: BlobAccessMode = initial === "private" ? "public" : "private";
      const res = await fn(fallback);
      detectedBlobAccess = fallback;
      return res;
    }
    throw err;
  }
}

export function getDataDir(): string {
  if (process.env.WEBFLASHER_DATA_DIR) {
    return process.env.WEBFLASHER_DATA_DIR;
  }
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "webflasher-data");
  }
  return path.join(process.cwd(), "data");
}

function getMetadataPath(): string {
  return path.join(getDataDir(), "firmwares.json");
}

function getUploadsDir(): string {
  return path.join(getDataDir(), "uploads");
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
  await fs.mkdir(getUploadsDir(), { recursive: true });
}

export function isNotFoundBlobError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string };
  return e.name === "BlobNotFoundError" || Boolean(e.message && /not found/i.test(e.message));
}

/** Read all firmware profiles from the active store. */
export async function listFirmwares(): Promise<FirmwareProfile[]> {
  if (getStorageMode() === "vercel-blob") {
    try {
      const result = await withBlobAccess((access) =>
        get(BLOB_METADATA_PATH, { access, useCache: false })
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

  await ensureDirs();
  try {
    const raw = await fs.readFile(getMetadataPath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeFirmwares(items: FirmwareProfile[]): Promise<void> {
  const json = JSON.stringify(items, null, 2);

  if (getStorageMode() === "vercel-blob") {
    await withBlobAccess((access) =>
      put(BLOB_METADATA_PATH, json, {
        access,
        allowOverwrite: true,
        addRandomSuffix: false,
        contentType: "application/json",
      })
    );
    return;
  }

  await ensureDirs();
  const target = getMetadataPath();
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, json, "utf8");
  await fs.rename(tmp, target);
}

/** Convert any name or custom string into a URL-safe lowercase slug. */
export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveUniqueSlug(
  desired: string,
  all: FirmwareProfile[],
  excludeId?: string
): string {
  const base = slugify(desired) || "firmware";
  const taken = new Set(
    all.filter((f) => f.id !== excludeId && f.slug).map((f) => f.slug)
  );
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base}-${counter}`)) {
    counter++;
  }
  return `${base}-${counter}`;
}

/** Convert a full profile into the stripped public representation. */
export function toPublicProfile(p: FirmwareProfile): PublicFirmwareProfile {
  return {
    id: p.id,
    slug: p.slug || p.id,
    name: p.name,
    version: p.version,
    description: p.description,
    boardType: p.boardType,
    fileFormat: p.fileFormat,
    fileSize: p.fileSize,
    ...(p.variants && p.variants.length > 0
      ? {
          variants: p.variants.map((v) => ({
            id: v.id,
            label: v.label,
            boardType: v.boardType,
            fileFormat: v.fileFormat,
            fileSize: v.fileSize,
          })),
        }
      : {}),
    updatedAt: p.updatedAt,
  };
}

/** Find a specific variant inside a firmware profile (or null if not found). */
export function getFirmwareVariant(
  profile: FirmwareProfile,
  variantId?: string | null
): FirmwareVariant | null {
  if (!variantId || !profile.variants || profile.variants.length === 0) {
    return null;
  }
  return profile.variants.find((v) => v.id === variantId) ?? null;
}

/** Validate uploaded firmware filename extension against the target board. */
export function validateFirmwareFile(
  boardType: BoardType,
  fileName: string,
  byteLength: number
): "bin" | "hex" {
  if (byteLength <= 0) {
    throw new Error("Uploaded firmware file is empty.");
  }
  if (byteLength > MAX_FILE_SIZE_BYTES) {
    throw new Error("Firmware file exceeds the 16 MB limit.");
  }
  const ext = path.extname(fileName).toLowerCase();
  if (boardType === "esp32") {
    if (ext !== ".bin") {
      throw new Error("ESP32 firmware must be a .bin file.");
    }
    return "bin";
  }
  if (ext !== ".bin" && ext !== ".hex") {
    throw new Error("Arduino Uno firmware must be a .bin or .hex file.");
  }
  return ext === ".hex" ? "hex" : "bin";
}

function validateBlobUploadPathname(blobPathname: string): string {
  if (!blobPathname.startsWith(BLOB_UPLOADS_PREFIX)) {
    throw new Error("Invalid firmware blob pathname.");
  }
  const storedFileName = blobPathname.slice(BLOB_UPLOADS_PREFIX.length);
  if (!storedFileName || storedFileName.includes("/") || storedFileName.includes("..")) {
    throw new Error("Invalid firmware blob filename.");
  }
  return storedFileName;
}

export interface CreateFirmwareInput {
  name: string;
  slug?: string;
  version: string;
  description: string;
  boardType: BoardType;
  enabled: boolean;
  fileName: string;
  fileBuffer?: Buffer;
  blobPathname?: string;
  espConfig?: Partial<EspConfig>;
  unoConfig?: Partial<UnoConfig>;
}

/** Create a new firmware profile and persist its binary/hex payload outside public/. */
export async function createFirmware(input: CreateFirmwareInput): Promise<FirmwareProfile> {
  const mode = getStorageMode();
  let id: string = crypto.randomUUID();
  let storedFileName: string;
  let fileFormat: "bin" | "hex";
  let fileSize: number;

  if (input.blobPathname) {
    if (mode !== "vercel-blob") {
      throw new Error("Direct blob upload is only supported when Vercel Blob is enabled.");
    }
    storedFileName = validateBlobUploadPathname(input.blobPathname);
    const meta = await head(input.blobPathname);
    fileSize = meta.size;
    fileFormat = validateFirmwareFile(input.boardType, input.fileName, fileSize);
    const parsedId = path.basename(storedFileName, path.extname(storedFileName));
    if (parsedId) id = parsedId;
  } else if (input.fileBuffer) {
    fileSize = input.fileBuffer.length;
    fileFormat = validateFirmwareFile(input.boardType, input.fileName, fileSize);
    storedFileName = `${id}.${fileFormat}`;

    if (mode === "vercel-blob") {
      const buffer = input.fileBuffer;
      await withBlobAccess((access) =>
        put(`${BLOB_UPLOADS_PREFIX}${storedFileName}`, buffer, {
          access,
          allowOverwrite: true,
          addRandomSuffix: false,
          contentType: "application/octet-stream",
        })
      );
    } else {
      await ensureDirs();
      await fs.writeFile(path.join(getUploadsDir(), storedFileName), input.fileBuffer);
    }
  } else {
    throw new Error("Firmware file is required.");
  }

  const now = new Date().toISOString();
  const all = await listFirmwares();
  const slug = resolveUniqueSlug(input.slug?.trim() || input.name, all);

  const profile: FirmwareProfile = {
    id,
    slug,
    name: input.name.trim(),
    version: input.version.trim() || "1.0.0",
    description: input.description.trim(),
    boardType: input.boardType,
    enabled: input.enabled,
    fileName: path.basename(input.fileName),
    fileFormat,
    fileSize,
    storedFileName,
    ...(input.boardType === "esp32"
      ? { espConfig: { ...DEFAULT_ESP_CONFIG, ...input.espConfig } }
      : { unoConfig: { ...DEFAULT_UNO_CONFIG, ...input.unoConfig } }),
    createdAt: now,
    updatedAt: now,
  };

  all.unshift(profile);
  await writeFirmwares(all);
  return profile;
}

export async function getFirmwareById(id: string): Promise<FirmwareProfile | null> {
  const all = await listFirmwares();
  return all.find((item) => item.id === id) ?? null;
}

/** Look up a firmware profile by either its URL slug or its UUID. */
export async function getFirmwareByIdOrSlug(idOrSlug: string): Promise<FirmwareProfile | null> {
  const all = await listFirmwares();
  return all.find((item) => item.slug === idOrSlug || item.id === idOrSlug) ?? null;
}

export interface UpdateFirmwareInput {
  name?: string;
  slug?: string;
  version?: string;
  description?: string;
  boardType?: BoardType;
  enabled?: boolean;
  fileName?: string;
  fileBuffer?: Buffer;
  blobPathname?: string;
  espConfig?: Partial<EspConfig>;
  unoConfig?: Partial<UnoConfig>;
}

/** Update an existing firmware profile and optionally replace its uploaded file. */
export async function updateFirmware(
  id: string,
  input: UpdateFirmwareInput
): Promise<FirmwareProfile | null> {
  const all = await listFirmwares();
  const idx = all.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const mode = getStorageMode();
  const existing = all[idx];
  const nextBoard = input.boardType ?? existing.boardType;

  let fileName = existing.fileName;
  let fileFormat = existing.fileFormat;
  let fileSize = existing.fileSize;
  let storedFileName = existing.storedFileName;

  if (input.blobPathname && input.fileName) {
    if (mode !== "vercel-blob") {
      throw new Error("Direct blob upload is only supported when Vercel Blob is enabled.");
    }
    const nextStored = validateBlobUploadPathname(input.blobPathname);
    const meta = await head(input.blobPathname);
    fileFormat = validateFirmwareFile(nextBoard, input.fileName, meta.size);
    if (nextStored !== existing.storedFileName) {
      await del(`${BLOB_UPLOADS_PREFIX}${existing.storedFileName}`).catch(() => {});
    }
    fileName = path.basename(input.fileName);
    fileSize = meta.size;
    storedFileName = nextStored;
  } else if (input.fileBuffer && input.fileName) {
    fileFormat = validateFirmwareFile(nextBoard, input.fileName, input.fileBuffer.length);
    const nextStored = `${id}.${fileFormat}`;
    if (mode === "vercel-blob") {
      const buffer = input.fileBuffer;
      await withBlobAccess((access) =>
        put(`${BLOB_UPLOADS_PREFIX}${nextStored}`, buffer, {
          access,
          allowOverwrite: true,
          addRandomSuffix: false,
          contentType: "application/octet-stream",
        })
      );
      if (nextStored !== existing.storedFileName) {
        await del(`${BLOB_UPLOADS_PREFIX}${existing.storedFileName}`).catch(() => {});
      }
    } else {
      await ensureDirs();
      await fs.writeFile(path.join(getUploadsDir(), nextStored), input.fileBuffer);
      if (nextStored !== existing.storedFileName) {
        await fs.rm(path.join(getUploadsDir(), existing.storedFileName), { force: true });
      }
    }
    fileName = path.basename(input.fileName);
    fileSize = input.fileBuffer.length;
    storedFileName = nextStored;
  } else if (nextBoard === "esp32" && fileFormat !== "bin") {
    throw new Error("Switching to ESP32 requires uploading a .bin firmware file.");
  }

  const updated: FirmwareProfile = {
    ...existing,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    slug:
      input.slug !== undefined
        ? resolveUniqueSlug(input.slug, all, id)
        : existing.slug || resolveUniqueSlug(existing.name, all, id),
    version: input.version !== undefined ? input.version.trim() : existing.version,
    description: input.description !== undefined ? input.description.trim() : existing.description,
    boardType: nextBoard,
    enabled: input.enabled !== undefined ? input.enabled : existing.enabled,
    fileName,
    fileFormat,
    fileSize,
    storedFileName,
    espConfig:
      nextBoard === "esp32"
        ? { ...DEFAULT_ESP_CONFIG, ...existing.espConfig, ...input.espConfig }
        : undefined,
    unoConfig:
      nextBoard === "arduino-uno"
        ? { ...DEFAULT_UNO_CONFIG, ...existing.unoConfig, ...input.unoConfig }
        : undefined,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  await writeFirmwares(all);
  return updated;
}

/** Delete a firmware profile and its stored binary file. */
export async function deleteFirmware(id: string): Promise<boolean> {
  const all = await listFirmwares();
  const target = all.find((item) => item.id === id);
  if (!target) return false;

  const remaining = all.filter((item) => item.id !== id);
  await writeFirmwares(remaining);

  const filesToDelete = new Set<string>([target.storedFileName]);
  if (target.variants) {
    for (const v of target.variants) {
      filesToDelete.add(v.storedFileName);
    }
  }

  if (getStorageMode() === "vercel-blob") {
    await Promise.all(
      Array.from(filesToDelete).map((name) =>
        del(`${BLOB_UPLOADS_PREFIX}${name}`).catch(() => {})
      )
    );
  } else {
    await Promise.all(
      Array.from(filesToDelete).map((name) =>
        fs.rm(path.join(getUploadsDir(), name), { force: true })
      )
    );
  }
  return true;
}

export interface AddVariantInput {
  label: string;
  boardType: BoardType;
  fileName: string;
  fileBuffer?: Buffer;
  blobPathname?: string;
  espConfig?: Partial<EspConfig>;
  unoConfig?: Partial<UnoConfig>;
}

/** Add an additional firmware file (variant) to an existing firmware profile. */
export async function addFirmwareVariant(
  firmwareId: string,
  input: AddVariantInput
): Promise<FirmwareProfile | null> {
  const label = input.label.trim();
  if (!label) {
    throw new Error("Variant name / label is required.");
  }

  const all = await listFirmwares();
  const idx = all.findIndex((item) => item.id === firmwareId);
  if (idx === -1) return null;

  const existing = all[idx];
  const mode = getStorageMode();
  let variantId: string = crypto.randomUUID();
  let storedFileName: string;
  let fileFormat: "bin" | "hex";
  let fileSize: number;

  if (input.blobPathname) {
    if (mode !== "vercel-blob") {
      throw new Error("Direct blob upload is only supported when Vercel Blob is enabled.");
    }
    storedFileName = validateBlobUploadPathname(input.blobPathname);
    const meta = await head(input.blobPathname);
    fileSize = meta.size;
    fileFormat = validateFirmwareFile(input.boardType, input.fileName, fileSize);
    const parsedId = path.basename(storedFileName, path.extname(storedFileName));
    if (parsedId) variantId = parsedId;
  } else if (input.fileBuffer) {
    fileSize = input.fileBuffer.length;
    fileFormat = validateFirmwareFile(input.boardType, input.fileName, fileSize);
    storedFileName = `${variantId}.${fileFormat}`;

    if (mode === "vercel-blob") {
      const buffer = input.fileBuffer;
      await withBlobAccess((access) =>
        put(`${BLOB_UPLOADS_PREFIX}${storedFileName}`, buffer, {
          access,
          allowOverwrite: true,
          addRandomSuffix: false,
          contentType: "application/octet-stream",
        })
      );
    } else {
      await ensureDirs();
      await fs.writeFile(path.join(getUploadsDir(), storedFileName), input.fileBuffer);
    }
  } else {
    throw new Error("Firmware file is required.");
  }

  const newVariant: FirmwareVariant = {
    id: variantId,
    label,
    boardType: input.boardType,
    fileName: path.basename(input.fileName),
    fileFormat,
    fileSize,
    storedFileName,
    ...(input.boardType === "esp32"
      ? { espConfig: { ...DEFAULT_ESP_CONFIG, ...input.espConfig } }
      : { unoConfig: { ...DEFAULT_UNO_CONFIG, ...input.unoConfig } }),
  };

  // Promote original single file into variants[0] when adding the first extra file
  const currentVariants: FirmwareVariant[] =
    existing.variants && existing.variants.length > 0
      ? [...existing.variants]
      : [
          {
            id: `${existing.id}-primary`,
            label: existing.fileName.replace(/\.(bin|hex)$/i, "") || "Primary Firmware",
            boardType: existing.boardType,
            fileName: existing.fileName,
            fileFormat: existing.fileFormat,
            fileSize: existing.fileSize,
            storedFileName: existing.storedFileName,
            ...(existing.espConfig ? { espConfig: existing.espConfig } : {}),
            ...(existing.unoConfig ? { unoConfig: existing.unoConfig } : {}),
          },
        ];

  currentVariants.push(newVariant);

  const updated: FirmwareProfile = {
    ...existing,
    variants: currentVariants,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  await writeFirmwares(all);
  return updated;
}

/** Rename a variant inside a firmware profile. */
export async function renameFirmwareVariant(
  firmwareId: string,
  variantId: string,
  label: string
): Promise<FirmwareProfile | null> {
  const cleanLabel = label.trim();
  if (!cleanLabel) {
    throw new Error("Variant name / label is required.");
  }

  const all = await listFirmwares();
  const idx = all.findIndex((item) => item.id === firmwareId);
  if (idx === -1) return null;

  const existing = all[idx];
  if (!existing.variants || existing.variants.length === 0) return null;

  const vIdx = existing.variants.findIndex((v) => v.id === variantId);
  if (vIdx === -1) return null;

  const nextVariants = [...existing.variants];
  nextVariants[vIdx] = { ...nextVariants[vIdx], label: cleanLabel };

  const updated: FirmwareProfile = {
    ...existing,
    variants: nextVariants,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  await writeFirmwares(all);
  return updated;
}

/** Delete a variant from a firmware profile (cannot remove the last remaining file). */
export async function deleteFirmwareVariant(
  firmwareId: string,
  variantId: string
): Promise<FirmwareProfile | null> {
  const all = await listFirmwares();
  const idx = all.findIndex((item) => item.id === firmwareId);
  if (idx === -1) return null;

  const existing = all[idx];
  if (!existing.variants || existing.variants.length === 0) {
    throw new Error("Cannot delete the only firmware file.");
  }
  const target = existing.variants.find((v) => v.id === variantId);
  if (!target) return null;

  if (existing.variants.length <= 1) {
    throw new Error("Cannot delete the last remaining firmware file.");
  }

  const nextVariants = existing.variants.filter((v) => v.id !== variantId);
  const first = nextVariants[0];

  const updated: FirmwareProfile = {
    ...existing,
    boardType: first.boardType,
    fileName: first.fileName,
    fileFormat: first.fileFormat,
    fileSize: first.fileSize,
    storedFileName: first.storedFileName,
    espConfig: first.espConfig,
    unoConfig: first.unoConfig,
    variants: nextVariants,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = updated;
  await writeFirmwares(all);

  // Only delete the underlying file if nothing else references it
  if (target.storedFileName !== first.storedFileName) {
    if (getStorageMode() === "vercel-blob") {
      await del(`${BLOB_UPLOADS_PREFIX}${target.storedFileName}`).catch(() => {});
    } else {
      await fs.rm(path.join(getUploadsDir(), target.storedFileName), { force: true });
    }
  }
  return updated;
}

/** Stream the raw bytes of a stored firmware file without buffering the whole file in JSON. */
export async function readFirmwareStream(
  profile: FirmwareProfile,
  variant?: FirmwareVariant | null
): Promise<ReadableStream<Uint8Array>> {
  const storedName = variant?.storedFileName ?? profile.storedFileName;
  if (getStorageMode() === "vercel-blob") {
    const result = await withBlobAccess((access) =>
      get(`${BLOB_UPLOADS_PREFIX}${storedName}`, { access, useCache: false })
    );
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new Error("Firmware blob not found.");
    }
    return result.stream;
  }

  const filePath = path.join(getUploadsDir(), storedName);
  await fs.access(filePath);
  return Readable.toWeb(fsSync.createReadStream(filePath)) as ReadableStream<Uint8Array>;
}

/** Read the raw bytes of a stored firmware file. */
export async function readFirmwareBytes(
  profile: FirmwareProfile,
  variant?: FirmwareVariant | null
): Promise<Buffer> {
  const storedName = variant?.storedFileName ?? profile.storedFileName;
  if (getStorageMode() === "vercel-blob") {
    const stream = await readFirmwareStream(profile, variant);
    return Buffer.from(await new Response(stream).arrayBuffer());
  }

  const filePath = path.join(getUploadsDir(), storedName);
  return fs.readFile(filePath);
}
