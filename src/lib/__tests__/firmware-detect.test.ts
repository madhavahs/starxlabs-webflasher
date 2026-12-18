import { describe, expect, it } from "vitest";
import { detectFirmwareConfig } from "../firmware-detect";

describe("firmware auto-detection", () => {
  it("detects Arduino Uno from .hex extension", () => {
    const res = detectFirmwareConfig("blink.hex", new TextEncoder().encode(":00000001FF"));
    expect(res.boardType).toBe("arduino-uno");
    expect(res.fileFormat).toBe("hex");
    expect(res.unoConfig?.baudRate).toBe(115200);
    expect(res.unoConfig?.verifyAfterFlash).toBe(true);
  });

  it("detects ESP32 App binary (magic 0xE9 at 0x0 + app_desc magic at 0x20)", () => {
    const bytes = new Uint8Array(0x40);
    bytes[0] = 0xe9;
    bytes[2] = 0x02; // DIO
    bytes[3] = 0x20; // 4MB (0x2 << 4) + 40MHz (0x0)
    // ESP_APP_DESC_MAGIC_WORD 0xABCD5432 little-endian at 0x20
    bytes[0x20] = 0x32;
    bytes[0x21] = 0x54;
    bytes[0x22] = 0xcd;
    bytes[0x23] = 0xab;

    const res = detectFirmwareConfig("app.bin", bytes);
    expect(res.boardType).toBe("esp32");
    expect(res.espConfig?.flashOffset).toBe("0x10000");
    expect(res.espConfig?.flashMode).toBe("dio");
    expect(res.espConfig?.flashFreq).toBe("40m");
    expect(res.espConfig?.flashSize).toBe("4MB");
  });

  it("detects classic ESP32 merged binary (0xFF at 0x0, 0xE9 at 0x1000)", () => {
    const bytes = new Uint8Array(0x1020).fill(0xff);
    bytes[0x1000] = 0xe9;
    bytes[0x1002] = 0x00; // QIO
    bytes[0x1003] = 0x3f; // 8MB (0x3 << 4) + 80MHz (0xf)

    const res = detectFirmwareConfig("merged.bin", bytes);
    expect(res.boardType).toBe("esp32");
    expect(res.espConfig?.flashOffset).toBe("0x0");
    expect(res.espConfig?.flashMode).toBe("qio");
    expect(res.espConfig?.flashFreq).toBe("80m");
    expect(res.espConfig?.flashSize).toBe("8MB");
  });

  it("detects Arduino Uno raw .bin when <= 32KB without ESP32 magic", () => {
    const bytes = new Uint8Array(512).fill(0x0c);
    const res = detectFirmwareConfig("uno_sketch.bin", bytes);
    expect(res.boardType).toBe("arduino-uno");
    expect(res.fileFormat).toBe("bin");
    expect(res.unoConfig?.baudRate).toBe(115200);
  });
});
