import { describe, expect, it } from "vitest";
import { padToPageSize, parseIntelHex } from "../intel-hex";

function makeHexRecord(byteCount: number, addr: number, type: number, data: number[]): string {
  const bytes = [byteCount, (addr >> 8) & 0xff, addr & 0xff, type, ...data];
  const sum = bytes.reduce((acc, b) => (acc + b) & 0xff, 0);
  const checksum = (-sum) & 0xff;
  return (
    ":" +
    [...bytes, checksum].map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join("")
  );
}

describe("intel-hex parser", () => {
  it("parses valid Intel HEX and pads to 128-byte page boundary with 0xFF", () => {
    const rec1 = makeHexRecord(4, 0x0000, 0x00, [0x0c, 0x94, 0x34, 0x00]);
    const eof = ":00000001FF";
    const image = parseIntelHex(`${rec1}\n${eof}`);

    expect(image.length).toBe(128);
    expect(Array.from(image.slice(0, 4))).toEqual([0x0c, 0x94, 0x34, 0x00]);
    expect(image[4]).toBe(0xff);
    expect(image[127]).toBe(0xff);
  });

  it("supports extended linear address (0x04) records", () => {
    const ext = makeHexRecord(2, 0x0000, 0x04, [0x00, 0x00]);
    const rec = makeHexRecord(2, 0x0080, 0x00, [0xaa, 0xbb]);
    const image = parseIntelHex(`${ext}\n${rec}\n:00000001FF`);

    expect(image.length).toBe(256);
    expect(image[0x80]).toBe(0xaa);
    expect(image[0x81]).toBe(0xbb);
    expect(image[0x00]).toBe(0xff);
  });

  it("throws on checksum mismatch", () => {
    expect(() => parseIntelHex(":02000000AABB00\n:00000001FF")).toThrow(/Checksum mismatch/);
  });

  it("throws when EOF record is missing", () => {
    const rec = makeHexRecord(2, 0x0000, 0x00, [0x01, 0x02]);
    expect(() => parseIntelHex(rec)).toThrow(/missing EOF/);
  });

  it("pads raw binary images with 0xFF", () => {
    const padded = padToPageSize(new Uint8Array([0x11, 0x22, 0x33]), 128);
    expect(padded.length).toBe(128);
    expect(padded[0]).toBe(0x11);
    expect(padded[3]).toBe(0xff);
  });
});
