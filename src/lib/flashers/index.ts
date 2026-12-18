import { DEFAULT_ESP_CONFIG, DEFAULT_UNO_CONFIG, FlashPayloadResponse } from "../types";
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
  onProgress: ProgressCallback
): Promise<void> {
  onProgress({ stage: "preparing", percent: 1, message: "Loading firmware..." });

  const res = await fetch(`/api/firmwares/${encodeURIComponent(firmwareId)}/payload`, {
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Unable to load firmware from server.");
  }

  const payload = (await res.json()) as FlashPayloadResponse;
  const rawBytes = base64ToUint8Array(payload.dataBase64);

  if (payload.boardType === "esp32") {
    await flashEsp32(port, rawBytes, payload.espConfig ?? DEFAULT_ESP_CONFIG, onProgress);
  } else {
    await flashArduinoUno(
      port,
      rawBytes,
      payload.fileFormat,
      payload.unoConfig ?? DEFAULT_UNO_CONFIG,
      onProgress
    );
  }
}
