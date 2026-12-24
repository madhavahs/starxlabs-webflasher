import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authenticateAdmin,
  createAdmin,
  deleteAdmin,
  listAdmins,
  toPublicAdmin,
  updateAdminPassword,
} from "../admins";
import { hashPassword, verifyPasswordHash } from "../auth";

describe("multi-admin store", () => {
  let tempDir = "";

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "webflasher-admins-test-"));
    process.env.WEBFLASHER_DATA_DIR = tempDir;
    process.env.ADMIN_USERNAME = "Owner";
    process.env.ADMIN_PASSWORD = "bootstrap-password";
  });

  afterAll(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("my-strong-pass");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPasswordHash("my-strong-pass", hash)).toBe(true);
    expect(verifyPasswordHash("wrong-pass", hash)).toBe(false);
    expect(verifyPasswordHash("my-strong-pass", "invalid")).toBe(false);
  });

  it("bootstraps initial admin, supports create/update/delete and strips passwordHash", async () => {
    const initial = await listAdmins();
    expect(initial.length).toBe(1);
    expect(initial[0].username).toBe("owner");

    const ownerAuth = await authenticateAdmin("owner", "bootstrap-password");
    expect(ownerAuth?.id).toBe(initial[0].id);
    expect(await authenticateAdmin("owner", "wrong")).toBeNull();

    const pub = toPublicAdmin(initial[0]);
    expect("passwordHash" in pub).toBe(false);

    const added = await createAdmin("Alice", "secret123");
    expect(added.username).toBe("alice");
    await expect(createAdmin("alice", "otherpass")).rejects.toThrow(/already exists/);
    await expect(createAdmin("bob", "123")).rejects.toThrow(/at least 6/);

    expect((await authenticateAdmin("alice", "secret123"))?.id).toBe(added.id);

    await updateAdminPassword(added.id, "newsecret456");
    expect(await authenticateAdmin("alice", "secret123")).toBeNull();
    expect((await authenticateAdmin("alice", "newsecret456"))?.id).toBe(added.id);

    await expect(deleteAdmin(initial[0].id, initial[0].id)).rejects.toThrow(/own active/);
    expect(await deleteAdmin(added.id, initial[0].id)).toBe(true);
    expect((await listAdmins()).length).toBe(1);
  });
});
