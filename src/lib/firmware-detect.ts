import {
  BoardType,
  DEFAULT_ESP_CONFIG,
  DEFAULT_UNO_CONFIG,
  EspConfig,
  FlashFreq,
  FlashMode,
  FlashSize,
  UnoConfig,
} from "./types";

export interface DetectedFirmwareConfig {
  boardType: BoardType;
  fileFormat: "bin" | "hex";
  espConfig?: EspConfig;
  unoConfig?: UnoConfig;
  summary: string;
}

const ESP_MAGIC = 0xe9;
const ESP_MODES: Record<number, FlashMode> = {
  0: "qio",
  1: "qout",
  2: "dio",
  3: "dout",
};
const ESP_FREQS: Record<number, FlashFreq> = {
  0: "40m",
  0xf: "80m",
};
const ESP_SIZES: Record<number, FlashSize> = {
  1: "2MB",
  2: "4MB",
  3: "8MB",
  4: "16MB",
};

function parseEspHeaderAt(bytes: Uint8Array, offset: number): {
  flashMode: FlashMode;
  flashFreq: FlashFreq;
  flashSize: FlashSize;
} {
  const modeByte = bytes[offset + 2];
  const sizeFreqByte = bytes[offset + 3];
  const flashMode = ESP_MODES[modeByte] ?? "keep";
  const flashFreq = ESP_FREQS[sizeFreqByte & 0x0f] ?? "keep";
  const flashSize = ESP_SIZES[(sizeFreqByte >> 4) & 0x0f] ?? "keep";
  return { flashMode, flashFreq, flashSize };
}

function isEspAppBinary(bytes: Uint8Array): boolean {
  // ESP-IDF app_desc magic word 0xABCD5432 (little-endian: 32 54 CD AB) at offset 0x20
  if (bytes.length < 0x24) return false;
  return (
    bytes[0x20] === 0x32 &&
    bytes[0x21] === 0x54 &&
    bytes[0x22] === 0xcd &&
    bytes[0x23] === 0xab
  );
}

/**
 * Automatically detect board type and flash configuration from a `.bin` or `.hex` file.
 */
export function detectFirmwareConfig(
  fileName: string,
  bytes: Uint8Array
): DetectedFirmwareConfig {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".hex")) {
    return {
      boardType: "arduino-uno",
      fileFormat: "hex",
      unoConfig: { ...DEFAULT_UNO_CONFIG },
      summary: "Arduino Uno (.hex • 115200 baud • Verify ON)",
    };
  }

  // Check for ESP32 image magic at 0x0 (app-only or ESP32-S3/C3 merged)
  if (bytes.length >= 4 && bytes[0] === ESP_MAGIC) {
    const header = parseEspHeaderAt(bytes, 0);
    const isApp = isEspAppBinary(bytes);
    const flashOffset = isApp ? "0x10000" : "0x0";
    return {
      boardType: "esp32",
      fileFormat: "bin",
      espConfig: {
        ...DEFAULT_ESP_CONFIG,
        ...header,
        flashOffset,
      },
      summary: `ESP32 ${isApp ? "App" : "Merged"} (.bin • Offset ${flashOffset} • ${header.flashMode.toUpperCase()} • ${header.flashFreq} • ${header.flashSize})`,
    };
  }

  // Check for classic ESP32 merged image (0xFF padding at 0x0..0xFFF, bootloader 0xE9 at 0x1000)
  if (bytes.length > 0x1004 && bytes[0] === 0xff && bytes[0x1000] === ESP_MAGIC) {
    const header = parseEspHeaderAt(bytes, 0x1000);
    return {
      boardType: "esp32",
      fileFormat: "bin",
      espConfig: {
        ...DEFAULT_ESP_CONFIG,
        ...header,
        flashOffset: "0x0",
      },
      summary: `ESP32 Merged (.bin • Offset 0x0 • ${header.flashMode.toUpperCase()} • ${header.flashFreq} • ${header.flashSize})`,
    };
  }

  // Small raw .bin (<= 32KB) without ESP32 magic is treated as Arduino Uno raw binary
  if (bytes.length <= 32256) {
    return {
      boardType: "arduino-uno",
      fileFormat: "bin",
      unoConfig: { ...DEFAULT_UNO_CONFIG },
      summary: "Arduino Uno (.bin • 115200 baud • Verify ON)",
    };
  }

  // Fallback for larger unknown .bin files -> ESP32 with safe defaults
  return {
    boardType: "esp32",
    fileFormat: "bin",
    espConfig: { ...DEFAULT_ESP_CONFIG },
    summary: "ESP32 (.bin • Offset 0x0 • Auto)",
  };
}
