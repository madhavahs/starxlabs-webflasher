import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import {
  BoardType,
  DEFAULT_ESP_CONFIG,
  DEFAULT_UNO_CONFIG,
  EspConfig,
  FirmwareProfile,
  PublicFirmwareProfile,
  UnoConfig,
} from "./types";

const MAX_FILE_SIZE_BYTES = 16 * 1024 * 1024; // 16 MB

export function getDataDir(): string {
  return process.env.WEBFLASHER_DATA_DIR || path.join(process.cwd(), "data");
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

/** Read all firmware profiles from the JSON store. */
export async function listFirmwares(): Promise<FirmwareProfile[]> {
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
  await ensureDirs();
  const target = getMetadataPath();
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(items, null, 2), "utf8");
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
    updatedAt: p.updatedAt,
  };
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

export interface CreateFirmwareInput {
  name: string;
  slug?: string;
  version: string;
  description: string;
  boardType: BoardType;
  enabled: boolean;
  fileName: string;
  fileBuffer: Buffer;
  espConfig?: Partial<EspConfig>;
  unoConfig?: Partial<UnoConfig>;
}

/** Create a new firmware profile and persist its binary/hex payload outside public/. */
export async function createFirmware(input: CreateFirmwareInput): Promise<FirmwareProfile> {
  const fileFormat = validateFirmwareFile(input.boardType, input.fileName, input.fileBuffer.length);
  const id = crypto.randomUUID();
  const storedFileName = `${id}.${fileFormat}`;
  const now = new Date().toISOString();

  await ensureDirs();
  await fs.writeFile(path.join(getUploadsDir(), storedFileName), input.fileBuffer);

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
    fileSize: input.fileBuffer.length,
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

  const existing = all[idx];
  const nextBoard = input.boardType ?? existing.boardType;

  let fileName = existing.fileName;
  let fileFormat = existing.fileFormat;
  let fileSize = existing.fileSize;
  let storedFileName = existing.storedFileName;

  if (input.fileBuffer && input.fileName) {
    fileFormat = validateFirmwareFile(nextBoard, input.fileName, input.fileBuffer.length);
    const nextStored = `${id}.${fileFormat}`;
    await ensureDirs();
    await fs.writeFile(path.join(getUploadsDir(), nextStored), input.fileBuffer);
    if (nextStored !== existing.storedFileName) {
      await fs.rm(path.join(getUploadsDir(), existing.storedFileName), { force: true });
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
  await fs.rm(path.join(getUploadsDir(), target.storedFileName), { force: true });
  return true;
}

/** Read the raw bytes of a stored firmware file. */
export async function readFirmwareBytes(profile: FirmwareProfile): Promise<Buffer> {
  const filePath = path.join(getUploadsDir(), profile.storedFileName);
  return fs.readFile(filePath);
}
