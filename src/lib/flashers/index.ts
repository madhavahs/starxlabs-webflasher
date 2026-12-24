import {
  BoardType,
  DEFAULT_ESP_CONFIG,
  DEFAULT_UNO_CONFIG,
  EspConfig,
  FlashPayloadResponse,
  UnoConfig,
} from "../types";
import { flashEsp32 } from "./esp32-flasher";
import { flashArduinoUno } from "./stk500v1";
import { ProgressCallback, WebSerialPort } from "./types";

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Fetch the firmware payload in memory and flash it to the connected Web Serial port.
 */
export async function flashFirmwareFromServer(
  firmwareId: string,
  port: WebSerialPort,
  onProgress: ProgressCallback,
  variantId?: string
): Promise<void> {
  onProgress({ stage: "preparing", percent: 1, message: "Loading firmware..." });

  const params = new URLSearchParams({ raw: "1" });
  if (variantId) {
    params.set("variant", variantId);
  }

  const res = await fetch(
    `/api/firmwares/${encodeURIComponent(firmwareId)}/payload?${params.toString()}`,
    {
      cache: "no-store",
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Unable to load firmware from server.");
  }

  let boardType: BoardType;
  let fileFormat: "bin" | "hex";
  let rawBytes: Uint8Array;
  let espConfig: EspConfig | undefined;
  let unoConfig: UnoConfig | undefined;

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const payload = (await res.json()) as FlashPayloadResponse;
    boardType = payload.boardType;
    fileFormat = payload.fileFormat;
    rawBytes = base64ToUint8Array(payload.dataBase64);
    espConfig = payload.espConfig;
    unoConfig = payload.unoConfig;
  } else {
    const headerBoard = res.headers.get("x-board-type");
    const headerFormat = res.headers.get("x-file-format");
    if (headerBoard !== "esp32" && headerBoard !== "arduino-uno") {
      throw new Error("Invalid firmware board metadata from server.");
    }
    boardType = headerBoard;
    fileFormat = headerFormat === "hex" ? "hex" : "bin";

    const espRaw = res.headers.get("x-esp-config");
    const unoRaw = res.headers.get("x-uno-config");
    espConfig = espRaw ? (JSON.parse(espRaw) as EspConfig) : undefined;
    unoConfig = unoRaw ? (JSON.parse(unoRaw) as UnoConfig) : undefined;
    rawBytes = new Uint8Array(await res.arrayBuffer());
  }

  if (boardType === "esp32") {
    await flashEsp32(port, rawBytes, espConfig ?? DEFAULT_ESP_CONFIG, onProgress);
  } else {
    await flashArduinoUno(
      port,
      rawBytes,
      fileFormat,
      unoConfig ?? DEFAULT_UNO_CONFIG,
      onProgress
    );
  }
}
