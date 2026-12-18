import { ESPLoader, Transport } from "esptool-js";
import { EspConfig } from "../types";
import { ProgressCallback, WebSerialPort } from "./types";

function uint8ToBinaryString(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return parts.join("");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensurePortClosed(port: WebSerialPort): Promise<void> {
  if (port.readable || port.writable) {
    try {
      await port.close();
    } catch {
      // ignore if port is already closing/closed
    }
    await sleep(100);
  }
}

async function safeDisconnect(port: WebSerialPort, transport: Transport): Promise<void> {
  try {
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
  } catch {
    // ignore if port already closed
  }
  try {
    await transport.disconnect();
  } catch {
    // ignore if already disconnected
  }
  // Ensure Windows CP210x/CH340 driver finishes releasing the COM port handle
  await ensurePortClosed(port);
  await sleep(150);
}

/**
 * Connect and sync with ESP32 ROM/stub, retrying across reset modes so boards
 * with slow EN capacitors or already-in-bootloader states connect reliably.
 */
async function connectWithRetries(
  port: WebSerialPort,
  baudRate: number,
  onProgress: ProgressCallback
): Promise<{ transport: Transport; loader: ESPLoader }> {
  const noopTerminal = {
    clean: () => {},
    writeLine: () => {},
    write: () => {},
  };

  await ensurePortClosed(port);

  const modes: Array<"default_reset" | "no_reset"> = [
    "default_reset",
    "no_reset",
    "default_reset",
  ];

  let lastError: unknown;
  for (let i = 0; i < modes.length; i++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transport = new Transport(port as any, false);
    const loader = new ESPLoader({
      transport,
      baudrate: baudRate,
      romBaudrate: 115200,
      serialOptions: { bufferSize: 16384 },
      terminal: noopTerminal,
    });

    try {
      onProgress({
        stage: "connecting",
        percent: 8,
        message: i === 0 ? "Connecting to ESP32..." : "Retrying ESP32 connection...",
      });
      await loader.main(modes[i]);
      return { transport, loader };
    } catch (err) {
      lastError = err;
      await safeDisconnect(port, transport);
      await sleep(200);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Could not connect to ESP32. Hold BOOT, tap EN/RESET, and try again.");
}

/**
 * Flash a `.bin` firmware image onto an ESP32 board using `esptool-js` over Web Serial.
 * Technical details and raw bootloader logs are kept internal; only user-friendly progress is emitted.
 */
export async function flashEsp32(
  port: WebSerialPort,
  rawBytes: Uint8Array,
  config: EspConfig,
  onProgress: ProgressCallback
): Promise<void> {
  onProgress({ stage: "preparing", percent: 2, message: "Preparing firmware image..." });

  const { transport, loader } = await connectWithRetries(port, config.baudRate, onProgress);

  try {
    if (config.eraseAll) {
      onProgress({ stage: "erasing", percent: 15, message: "Erasing device flash..." });
    }

    const address = parseInt(config.flashOffset, 16) || 0;
    const binaryData = uint8ToBinaryString(rawBytes);
    const effectiveFlashSize =
      (config.flashSize as string) === "detect" ? "keep" : config.flashSize;

    await loader.writeFlash({
      fileArray: [{ data: binaryData, address }],
      flashSize: effectiveFlashSize,
      flashMode: config.flashMode,
      flashFreq: config.flashFreq,
      eraseAll: config.eraseAll,
      compress: true,
      reportProgress: (_fileIndex: number, written: number, total: number) => {
        if (total <= 0) return;
        const ratio = Math.min(1, Math.max(0, written / total));
        const pct = 15 + Math.round(ratio * 82);
        onProgress({
          stage: "flashing",
          percent: pct,
          message: `Uploading firmware... ${pct}%`,
        });
      },
    });

    await loader.after("hard_reset");
    onProgress({ stage: "done", percent: 100, message: "Firmware uploaded successfully!" });
  } finally {
    await safeDisconnect(port, transport);
  }
}
