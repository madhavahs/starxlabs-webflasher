export type BoardType = "esp32" | "arduino-uno";

export type FlashMode = "keep" | "dio" | "qio" | "dout" | "qout";
export type FlashFreq = "keep" | "40m" | "80m";
export type FlashSize = "keep" | "2MB" | "4MB" | "8MB" | "16MB";

export interface EspConfig {
  baudRate: number;
  flashOffset: string;
  flashMode: FlashMode;
  flashFreq: FlashFreq;
  flashSize: FlashSize;
  eraseAll: boolean;
}

export interface UnoConfig {
  baudRate: number;
  verifyAfterFlash: boolean;
}

export interface FirmwareVariant {
  id: string;
  label: string;
  boardType: BoardType;
  fileName: string;
  fileFormat: "bin" | "hex";
  fileSize: number;
  storedFileName: string;
  espConfig?: EspConfig;
  unoConfig?: UnoConfig;
}

export interface PublicFirmwareVariant {
  id: string;
  label: string;
  boardType: BoardType;
  fileFormat: "bin" | "hex";
  fileSize: number;
}

export interface FirmwareProfile {
  id: string;
  slug: string;
  name: string;
  version: string;
  description: string;
  boardType: BoardType;
  enabled: boolean;
  fileName: string;
  fileFormat: "bin" | "hex";
  fileSize: number;
  storedFileName: string;
  espConfig?: EspConfig;
  unoConfig?: UnoConfig;
  variants?: FirmwareVariant[];
  createdAt: string;
  updatedAt: string;
}

/** Public view of a firmware profile shown to end-users (no internal config or storage path). */
export interface PublicFirmwareProfile {
  id: string;
  slug: string;
  name: string;
  version: string;
  description: string;
  boardType: BoardType;
  fileFormat: "bin" | "hex";
  fileSize: number;
  variants?: PublicFirmwareVariant[];
  updatedAt: string;
}

/** Internal payload returned at flash time so the browser flasher can program the device. */
export interface FlashPayloadResponse {
  id: string;
  boardType: BoardType;
  fileFormat: "bin" | "hex";
  dataBase64: string;
  espConfig?: EspConfig;
  unoConfig?: UnoConfig;
}

export const DEFAULT_ESP_CONFIG: EspConfig = {
  baudRate: 921600,
  flashOffset: "0x0",
  flashMode: "keep",
  flashFreq: "keep",
  flashSize: "keep",
  eraseAll: false,
};

export const DEFAULT_UNO_CONFIG: UnoConfig = {
  baudRate: 115200,
  verifyAfterFlash: true,
};

export interface AdminUser {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAdminUser {
  id: string;
  username: string;
  createdAt: string;
  updatedAt: string;
}
