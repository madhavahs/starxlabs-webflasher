import { UnoConfig } from "../types";
import { padToPageSize, parseIntelHex } from "./intel-hex";
import { ProgressCallback, WebSerialPort } from "./types";

const STK_OK = 0x10;
const STK_INSYNC = 0x14;
const CRC_EOP = 0x20;

const STK_GET_SYNC = 0x30;
const STK_ENTER_PROGMODE = 0x50;
const STK_LEAVE_PROGMODE = 0x51;
const STK_LOAD_ADDRESS = 0x55;
const STK_PROG_PAGE = 0x64;
const STK_READ_PAGE = 0x74;

const PAGE_SIZE = 128; // ATmega328P flash page size
const UNO_MAX_FLASH = 32256; // 32KB - 512B Optiboot

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class SerialByteReader {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private buffer: number[] = [];
  private stopped = false;
  private onData: (() => void) | null = null;

  constructor(readable: ReadableStream<Uint8Array>) {
    this.reader = readable.getReader();
    void this.pump();
  }

  private async pump(): Promise<void> {
    try {
      while (!this.stopped) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value && value.length > 0) {
          for (let i = 0; i < value.length; i++) {
            this.buffer.push(value[i]);
          }
          if (this.onData) {
            const notify = this.onData;
            this.onData = null;
            notify();
          }
        }
      }
    } catch {
      // Stream closed or cancelled
    }
  }

  async drain(): Promise<void> {
    await sleep(30);
    this.buffer = [];
  }

  async readExact(count: number, timeoutMs = 1500): Promise<Uint8Array> {
    const deadline = Date.now() + timeoutMs;
    while (this.buffer.length < count) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error("Timed out waiting for Arduino Uno bootloader response.");
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          if (this.onData === wake) this.onData = null;
          resolve();
        }, remaining);
        const wake = () => {
          clearTimeout(timer);
          resolve();
        };
        this.onData = wake;
      });
    }
    const out = new Uint8Array(this.buffer.slice(0, count));
    this.buffer = this.buffer.slice(count);
    return out;
  }

  release(): void {
    this.stopped = true;
    try {
      void this.reader.cancel();
    } catch {
      // ignore
    }
    try {
      this.reader.releaseLock();
    } catch {
      // ignore if already released
    }
  }
}

async function sendAndExpectInSyncOk(
  writer: WritableStreamDefaultWriter<Uint8Array>,
  reader: SerialByteReader,
  packet: Uint8Array,
  timeoutMs = 1500
): Promise<void> {
  await writer.write(packet);
  const resp = await reader.readExact(2, timeoutMs);
  if (resp[0] !== STK_INSYNC || resp[1] !== STK_OK) {
    throw new Error(
      `Bootloader protocol error (expected 0x14 0x10, got 0x${resp[0].toString(16)} 0x${resp[1].toString(16)}).`
    );
  }
}

/**
 * Flash a `.bin` or `.hex` firmware image onto an Arduino Uno (ATmega328P / Optiboot)
 * using STK500v1 over Web Serial.
 */
export async function flashArduinoUno(
  port: WebSerialPort,
  rawBytes: Uint8Array,
  fileFormat: "bin" | "hex",
  config: UnoConfig,
  onProgress: ProgressCallback
): Promise<void> {
  onProgress({ stage: "preparing", percent: 2, message: "Preparing firmware image..." });

  const image =
    fileFormat === "hex"
      ? parseIntelHex(new TextDecoder().decode(rawBytes), PAGE_SIZE)
      : padToPageSize(rawBytes, PAGE_SIZE);

  if (image.length > UNO_MAX_FLASH) {
    throw new Error(
      `Firmware size (${image.length} bytes) exceeds Arduino Uno flash limit (${UNO_MAX_FLASH} bytes).`
    );
  }

  onProgress({ stage: "connecting", percent: 5, message: "Connecting to Arduino Uno..." });

  await port.open({ baudRate: config.baudRate });

  if (!port.readable || !port.writable) {
    await port.close();
    throw new Error("Serial port streams are unavailable.");
  }

  const writer = port.writable.getWriter();
  const reader = new SerialByteReader(port.readable);

  try {
    // Trigger ATmega328P auto-reset into Optiboot via DTR/RTS pulse
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
    await sleep(100);
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    await sleep(250);
    await reader.drain();

    // Sync with Optiboot
    let synced = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        await writer.write(new Uint8Array([STK_GET_SYNC, CRC_EOP]));
        const resp = await reader.readExact(2, 300);
        if (resp[0] === STK_INSYNC && resp[1] === STK_OK) {
          synced = true;
          break;
        }
      } catch {
        await sleep(120);
      }
    }
    if (!synced) {
      throw new Error("Could not sync with Arduino Uno bootloader. Check USB cable and board.");
    }

    await sendAndExpectInSyncOk(writer, reader, new Uint8Array([STK_ENTER_PROGMODE, CRC_EOP]));

    const totalPages = Math.ceil(image.length / PAGE_SIZE);
    const verify = config.verifyAfterFlash;

    for (let page = 0; page < totalPages; page++) {
      const byteAddr = page * PAGE_SIZE;
      const wordAddr = byteAddr >> 1;
      const pageBytes = image.slice(byteAddr, byteAddr + PAGE_SIZE);

      await sendAndExpectInSyncOk(
        writer,
        reader,
        new Uint8Array([STK_LOAD_ADDRESS, wordAddr & 0xff, (wordAddr >> 8) & 0xff, CRC_EOP])
      );

      const progPacket = new Uint8Array(5 + PAGE_SIZE);
      progPacket[0] = STK_PROG_PAGE;
      progPacket[1] = (PAGE_SIZE >> 8) & 0xff;
      progPacket[2] = PAGE_SIZE & 0xff;
      progPacket[3] = 0x46; // 'F' for Flash
      progPacket.set(pageBytes, 4);
      progPacket[4 + PAGE_SIZE] = CRC_EOP;

      await sendAndExpectInSyncOk(writer, reader, progPacket);

      const writeWeight = verify ? 60 : 88;
      const pct = 10 + Math.round(((page + 1) / totalPages) * writeWeight);
      onProgress({
        stage: "flashing",
        percent: pct,
        message: `Uploading firmware... ${pct}%`,
      });
    }

    if (verify) {
      for (let page = 0; page < totalPages; page++) {
        const byteAddr = page * PAGE_SIZE;
        const wordAddr = byteAddr >> 1;
        const expected = image.slice(byteAddr, byteAddr + PAGE_SIZE);

        await sendAndExpectInSyncOk(
          writer,
          reader,
          new Uint8Array([STK_LOAD_ADDRESS, wordAddr & 0xff, (wordAddr >> 8) & 0xff, CRC_EOP])
        );

        await writer.write(
          new Uint8Array([STK_READ_PAGE, (PAGE_SIZE >> 8) & 0xff, PAGE_SIZE & 0xff, 0x46, CRC_EOP])
        );

        const resp = await reader.readExact(PAGE_SIZE + 2, 2000);
        if (resp[0] !== STK_INSYNC || resp[PAGE_SIZE + 1] !== STK_OK) {
          throw new Error("Verification read error from Arduino Uno.");
        }

        for (let i = 0; i < PAGE_SIZE; i++) {
          if (resp[1 + i] !== expected[i]) {
            throw new Error(`Flash verification mismatch at address 0x${(byteAddr + i).toString(16)}.`);
          }
        }

        const pct = 70 + Math.round(((page + 1) / totalPages) * 28);
        onProgress({
          stage: "verifying",
          percent: pct,
          message: `Verifying firmware... ${pct}%`,
        });
      }
    }

    await sendAndExpectInSyncOk(writer, reader, new Uint8Array([STK_LEAVE_PROGMODE, CRC_EOP]));
    onProgress({ stage: "done", percent: 100, message: "Firmware uploaded successfully!" });
  } finally {
    reader.release();
    try {
      writer.releaseLock();
    } catch {
      // ignore
    }
    try {
      await port.close();
    } catch {
      // ignore
    }
  }
}
