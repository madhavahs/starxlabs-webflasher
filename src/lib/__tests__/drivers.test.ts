import { describe, expect, it } from "vitest";
import { findDriverById, findDriverByVendorId } from "../drivers";

describe("USB driver registry", () => {
  it("matches known ESP32 and Arduino Uno USB vendor IDs", () => {
    expect(findDriverByVendorId(0x10c4)?.id).toBe("cp210x");
    expect(findDriverByVendorId(0x1a86)?.id).toBe("ch340");
    expect(findDriverByVendorId(0x0403)?.id).toBe("ftdi");
    expect(findDriverByVendorId(0x303a)?.id).toBe("espressif");
    expect(findDriverByVendorId(0x2341)?.id).toBe("arduino");
    expect(findDriverByVendorId(0x9999)).toBeNull();
  });

  it("finds driver metadata by ID", () => {
    const ch340 = findDriverById("ch340");
    expect(ch340?.requiresInstallOnWindows).toBe(true);
    expect(ch340?.localFileNames.length).toBeGreaterThan(0);
  });
});
