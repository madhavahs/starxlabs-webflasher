import { describe, expect, it } from "vitest";
import { flashArduinoUno } from "../stk500v1";
import { WebSerialPort } from "../types";

function createMockUnoPort(flashMem: Uint8Array): {
  port: WebSerialPort;
  signals: Array<{ dtr?: boolean; rts?: boolean }>;
  closed: () => boolean;
} {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const readable = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });

  let currentWordAddr = 0;
  let pendingBytes: number[] = [];
  let isClosed = false;
  const signals: Array<{ dtr?: boolean; rts?: boolean }> = [];

  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      for (const b of chunk) pendingBytes.push(b);

      while (pendingBytes.length >= 2) {
        const cmd = pendingBytes[0];
        if (cmd === 0x30 || cmd === 0x50 || cmd === 0x51) {
          if (pendingBytes[1] !== 0x20) break;
          pendingBytes = pendingBytes.slice(2);
          controller.enqueue(new Uint8Array([0x14, 0x10]));
        } else if (cmd === 0x55) {
          if (pendingBytes.length < 4) break;
          currentWordAddr = pendingBytes[1] | (pendingBytes[2] << 8);
          pendingBytes = pendingBytes.slice(4);
          controller.enqueue(new Uint8Array([0x14, 0x10]));
        } else if (cmd === 0x64) {
          if (pendingBytes.length < 5) break;
          const len = (pendingBytes[1] << 8) | pendingBytes[2];
          if (pendingBytes.length < 5 + len) break;
          const pageData = pendingBytes.slice(4, 4 + len);
          flashMem.set(pageData, currentWordAddr * 2);
          pendingBytes = pendingBytes.slice(5 + len);
          controller.enqueue(new Uint8Array([0x14, 0x10]));
        } else if (cmd === 0x74) {
          if (pendingBytes.length < 5) break;
          const len = (pendingBytes[1] << 8) | pendingBytes[2];
          pendingBytes = pendingBytes.slice(5);
          const readBack = flashMem.slice(currentWordAddr * 2, currentWordAddr * 2 + len);
          const resp = new Uint8Array(2 + len);
          resp[0] = 0x14;
          resp.set(readBack, 1);
          resp[1 + len] = 0x10;
          controller.enqueue(resp);
        } else {
          break;
        }
      }
    },
  });

  const port: WebSerialPort = {
    readable,
    writable,
    async open() {},
    async close() {
      isClosed = true;
    },
    async setSignals(s) {
      signals.push({ dtr: s.dataTerminalReady, rts: s.requestToSend });
    },
    getInfo() {
      return { usbVendorId: 0x2341, usbProductId: 0x0043 };
    },
  };

  return { port, signals, closed: () => isClosed };
}

describe("STK500v1 Arduino Uno flasher", () => {
  it("flashes and verifies a .bin firmware image", async () => {
    const flashMem = new Uint8Array(1024).fill(0xff);
    const { port, signals, closed } = createMockUnoPort(flashMem);

    const firmware = new Uint8Array(200);
    for (let i = 0; i < firmware.length; i++) firmware[i] = i & 0xff;

    const stages: string[] = [];
    await flashArduinoUno(
      port,
      firmware,
      "bin",
      { baudRate: 115200, verifyAfterFlash: true },
      (p) => stages.push(p.stage)
    );

    expect(signals.length).toBe(2);
    expect(signals[0]).toEqual({ dtr: false, rts: false });
    expect(signals[1]).toEqual({ dtr: true, rts: true });
    expect(Array.from(flashMem.slice(0, 200))).toEqual(Array.from(firmware));
    expect(flashMem[200]).toBe(0xff);
    expect(stages).toContain("flashing");
    expect(stages).toContain("verifying");
    expect(stages[stages.length - 1]).toBe("done");
    expect(closed()).toBe(true);
  });
});
