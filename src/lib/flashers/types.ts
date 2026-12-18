export interface SerialPortSignals {
  dataTerminalReady?: boolean;
  requestToSend?: boolean;
}

export interface SerialOpenOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: "none" | "even" | "odd";
  bufferSize?: number;
  flowControl?: "none" | "hardware";
}

export interface WebSerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: SerialOpenOptions): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: SerialPortSignals): Promise<void>;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}

export type FlashStage =
  | "preparing"
  | "connecting"
  | "erasing"
  | "flashing"
  | "verifying"
  | "done"
  | "error";

export interface FlashProgress {
  stage: FlashStage;
  percent: number;
  message: string;
}

export type ProgressCallback = (progress: FlashProgress) => void;
