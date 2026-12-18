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

const FLASH_MODES: FlashMode[] = ["keep", "dio", "qio", "dout", "qout"];
const FLASH_FREQS: FlashFreq[] = ["keep", "40m", "80m"];
const FLASH_SIZES: FlashSize[] = ["keep", "2MB", "4MB", "8MB", "16MB"];

export function parseBoardType(raw: FormDataEntryValue | null): BoardType {
  if (raw === "esp32" || raw === "arduino-uno") return raw;
  throw new Error("Invalid board type. Expected 'esp32' or 'arduino-uno'.");
}

export function parseEspConfigFromForm(form: FormData): EspConfig {
  const baudRaw = Number(form.get("espBaudRate"));
  const baudRate = Number.isFinite(baudRaw) && baudRaw > 0 ? baudRaw : DEFAULT_ESP_CONFIG.baudRate;

  const offsetRaw = String(form.get("espFlashOffset") ?? DEFAULT_ESP_CONFIG.flashOffset).trim();
  const flashOffset = /^0x[0-9a-fA-F]+$/.test(offsetRaw)
    ? offsetRaw
    : DEFAULT_ESP_CONFIG.flashOffset;

  const modeRaw = String(form.get("espFlashMode") ?? "") as FlashMode;
  const flashMode = FLASH_MODES.includes(modeRaw) ? modeRaw : DEFAULT_ESP_CONFIG.flashMode;

  const freqRaw = String(form.get("espFlashFreq") ?? "") as FlashFreq;
  const flashFreq = FLASH_FREQS.includes(freqRaw) ? freqRaw : DEFAULT_ESP_CONFIG.flashFreq;

  const sizeRaw = String(form.get("espFlashSize") ?? "") as FlashSize;
  const flashSize = FLASH_SIZES.includes(sizeRaw) ? sizeRaw : DEFAULT_ESP_CONFIG.flashSize;

  const eraseAll = form.get("espEraseAll") === "true";

  return { baudRate, flashOffset, flashMode, flashFreq, flashSize, eraseAll };
}

export function parseUnoConfigFromForm(form: FormData): UnoConfig {
  const baudRaw = Number(form.get("unoBaudRate"));
  const baudRate = Number.isFinite(baudRaw) && baudRaw > 0 ? baudRaw : DEFAULT_UNO_CONFIG.baudRate;
  const verifyAfterFlash = form.get("unoVerifyAfterFlash") !== "false";
  return { baudRate, verifyAfterFlash };
}
