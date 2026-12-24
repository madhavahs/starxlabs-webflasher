import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createSessionToken,
  parseSessionToken,
  verifyAdminPassword,
  verifySessionToken,
} from "../auth";
import {
  addFirmwareVariant,
  createFirmware,
  deleteFirmware,
  deleteFirmwareVariant,
  getDataDir,
  getFirmwareByIdOrSlug,
  getFirmwareVariant,
  getStorageMode,
  listFirmwares,
  readFirmwareBytes,
  readFirmwareStream,
  renameFirmwareVariant,
  toPublicProfile,
  updateFirmware,
} from "../storage";

describe("auth & storage", () => {
  let tempDir = "";

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "webflasher-test-"));
    process.env.WEBFLASHER_DATA_DIR = tempDir;
    process.env.ADMIN_PASSWORD = "test-secret-password";
    process.env.ADMIN_SESSION_SECRET = "unit-test-hmac-secret";
  });

  afterAll(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("verifies admin password and HMAC session tokens", () => {
    expect(verifyAdminPassword("test-secret-password")).toBe(true);
    expect(verifyAdminPassword("wrong-password")).toBe(false);

    const now = 1_700_000_000_000;
    const token = createSessionToken({ id: "u1", username: "admin" }, now);
    expect(verifySessionToken(token, now + 1000)).toBe(true);
    expect(parseSessionToken(token, now + 1000)).toMatchObject({
      uid: "u1",
      username: "admin",
    });
    expect(verifySessionToken(token, now + 1000 * 60 * 60 * 25)).toBe(false);
    expect(verifySessionToken(`${token}tampered`, now)).toBe(false);
  });

  it("creates, updates, strips public fields, and deletes firmware profiles", async () => {
    const created = await createFirmware({
      name: "ESP32 Sensor",
      version: "1.2.0",
      description: "Production sensor",
      boardType: "esp32",
      enabled: true,
      fileName: "sensor.bin",
      fileBuffer: Buffer.from([0xe9, 0x01, 0x02, 0x03]),
      espConfig: { baudRate: 921600, flashOffset: "0x10000" },
    });

    expect(created.fileFormat).toBe("bin");
    expect(created.slug).toBe("esp32-sensor");
    expect(created.espConfig?.flashOffset).toBe("0x10000");

    const bySlug = await getFirmwareByIdOrSlug("esp32-sensor");
    expect(bySlug?.id).toBe(created.id);

    const pub = toPublicProfile(created);
    expect("storedFileName" in pub).toBe(false);
    expect("espConfig" in pub).toBe(false);

    const bytes = await readFirmwareBytes(created);
    expect(Array.from(bytes)).toEqual([0xe9, 0x01, 0x02, 0x03]);

    const stream = await readFirmwareStream(created);
    const streamedBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    expect(Array.from(streamedBytes)).toEqual([0xe9, 0x01, 0x02, 0x03]);

    const updated = await updateFirmware(created.id, { enabled: false, version: "1.2.1" });
    expect(updated?.enabled).toBe(false);
    expect(updated?.version).toBe("1.2.1");

    const list = await listFirmwares();
    expect(list.length).toBe(1);

    const deleted = await deleteFirmware(created.id);
    expect(deleted).toBe(true);
    expect((await listFirmwares()).length).toBe(0);
  });

  it("supports multiple firmware file variants under a single profile", async () => {
    const created = await createFirmware({
      name: "Dual Code Kit",
      version: "1.0.0",
      description: "Two step firmware",
      boardType: "esp32",
      enabled: true,
      fileName: "main-code.bin",
      fileBuffer: Buffer.from([0xe9, 0x11, 0x22, 0x33]),
    });

    const withSecond = await addFirmwareVariant(created.id, {
      label: "Calibration Code",
      boardType: "esp32",
      fileName: "calib.bin",
      fileBuffer: Buffer.from([0xe9, 0xaa, 0xbb, 0xcc]),
    });

    expect(withSecond?.variants?.length).toBe(2);
    expect(withSecond?.variants?.[0].label).toBe("main-code");
    expect(withSecond?.variants?.[1].label).toBe("Calibration Code");

    const pub = toPublicProfile(withSecond!);
    expect(pub.variants?.length).toBe(2);
    expect("storedFileName" in pub.variants![0]).toBe(false);

    const secondVariant = getFirmwareVariant(withSecond!, withSecond!.variants![1].id);
    expect(secondVariant).not.toBeNull();
    const secondBytes = await readFirmwareBytes(withSecond!, secondVariant);
    expect(Array.from(secondBytes)).toEqual([0xe9, 0xaa, 0xbb, 0xcc]);

    const renamed = await renameFirmwareVariant(
      created.id,
      withSecond!.variants![0].id,
      "Main Code"
    );
    expect(renamed?.variants?.[0].label).toBe("Main Code");

    const afterRemove = await deleteFirmwareVariant(created.id, withSecond!.variants![1].id);
    expect(afterRemove?.variants?.length).toBe(1);
    await expect(
      deleteFirmwareVariant(created.id, afterRemove!.variants![0].id)
    ).rejects.toThrow(/last remaining/);

    await deleteFirmware(created.id);
    expect((await listFirmwares()).length).toBe(0);
  });

  it("rejects .hex files for ESP32", async () => {
    await expect(
      createFirmware({
        name: "Bad ESP",
        version: "1.0.0",
        description: "",
        boardType: "esp32",
        enabled: true,
        fileName: "blink.hex",
        fileBuffer: Buffer.from(":00000001FF"),
      })
    ).rejects.toThrow(/\.bin/);
  });

  it("selects storage mode and data dir from environment variables", () => {
    expect(getStorageMode()).toBe("filesystem");
    expect(getDataDir()).toBe(tempDir);

    const prevDataDir = process.env.WEBFLASHER_DATA_DIR;
    const prevVercel = process.env.VERCEL;
    const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
    const prevStoreId = process.env.BLOB_STORE_ID;
    try {
      delete process.env.WEBFLASHER_DATA_DIR;
      process.env.VERCEL = "1";
      delete process.env.BLOB_READ_WRITE_TOKEN;
      delete process.env.BLOB_STORE_ID;
      expect(getStorageMode()).toBe("ephemeral-tmp");
      expect(getDataDir()).toContain("webflasher-data");

      process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
      expect(getStorageMode()).toBe("vercel-blob");

      delete process.env.BLOB_READ_WRITE_TOKEN;
      process.env.BLOB_STORE_ID = "store_test_123";
      expect(getStorageMode()).toBe("vercel-blob");
    } finally {
      if (prevDataDir !== undefined) process.env.WEBFLASHER_DATA_DIR = prevDataDir;
      else delete process.env.WEBFLASHER_DATA_DIR;
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      else delete process.env.VERCEL;
      if (prevBlob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
      else delete process.env.BLOB_READ_WRITE_TOKEN;
      if (prevStoreId !== undefined) process.env.BLOB_STORE_ID = prevStoreId;
      else delete process.env.BLOB_STORE_ID;
    }
  });
});
