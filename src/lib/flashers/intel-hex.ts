const UNO_PAGE_SIZE = 128;

/** Pad a raw binary image to a multiple of `pageSize` bytes using `0xFF` (erased flash). */
export function padToPageSize(bytes: Uint8Array, pageSize = UNO_PAGE_SIZE): Uint8Array {
  if (bytes.length === 0) {
    throw new Error("Firmware image is empty.");
  }
  const remainder = bytes.length % pageSize;
  if (remainder === 0) return bytes;
  const padded = new Uint8Array(bytes.length + (pageSize - remainder));
  padded.fill(0xff);
  padded.set(bytes, 0);
  return padded;
}

/**
 * Parse an Intel HEX string into a contiguous flash image starting at 0x0000,
 * padded to 128-byte ATmega328P page boundaries with 0xFF.
 */
export function parseIntelHex(hexText: string, pageSize = UNO_PAGE_SIZE): Uint8Array {
  const lines = hexText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    throw new Error("Intel HEX file is empty.");
  }

  let baseAddress = 0;
  let maxAddress = 0;
  let sawEof = false;
  const segments: Array<{ address: number; data: Uint8Array }> = [];

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    if (!line.startsWith(":")) {
      throw new Error(`Invalid Intel HEX record on line ${lineIdx + 1}: missing ':'`);
    }

    const hexBody = line.slice(1);
    if (hexBody.length < 10 || hexBody.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hexBody)) {
      throw new Error(`Malformed Intel HEX record on line ${lineIdx + 1}`);
    }

    const byteCount = parseInt(hexBody.slice(0, 2), 16);
    const expectedHexLen = 10 + byteCount * 2;
    if (hexBody.length !== expectedHexLen) {
      throw new Error(`Length mismatch in Intel HEX record on line ${lineIdx + 1}`);
    }

    let checksum = 0;
    const recordBytes = new Uint8Array(hexBody.length / 2);
    for (let i = 0; i < recordBytes.length; i++) {
      const val = parseInt(hexBody.slice(i * 2, i * 2 + 2), 16);
      recordBytes[i] = val;
      checksum = (checksum + val) & 0xff;
    }

    if (checksum !== 0) {
      throw new Error(`Checksum mismatch in Intel HEX record on line ${lineIdx + 1}`);
    }

    const addrHi = recordBytes[1];
    const addrLo = recordBytes[2];
    const offset = (addrHi << 8) | addrLo;
    const recordType = recordBytes[3];
    const data = recordBytes.slice(4, 4 + byteCount);

    if (recordType === 0x00) {
      const fullAddr = baseAddress + offset;
      segments.push({ address: fullAddr, data });
      if (fullAddr + data.length > maxAddress) {
        maxAddress = fullAddr + data.length;
      }
    } else if (recordType === 0x01) {
      sawEof = true;
      break;
    } else if (recordType === 0x02) {
      if (byteCount !== 2) throw new Error(`Invalid extended segment record on line ${lineIdx + 1}`);
      baseAddress = ((data[0] << 8) | data[1]) << 4;
    } else if (recordType === 0x04) {
      if (byteCount !== 2) throw new Error(`Invalid extended linear record on line ${lineIdx + 1}`);
      baseAddress = ((data[0] << 8) | data[1]) << 16;
    }
    // Ignore 03 / 05 start address records
  }

  if (!sawEof) {
    throw new Error("Intel HEX file is missing EOF (:00000001FF) record.");
  }
  if (maxAddress === 0) {
    throw new Error("Intel HEX file contains no program data.");
  }

  const image = new Uint8Array(maxAddress);
  image.fill(0xff);
  for (const seg of segments) {
    image.set(seg.data, seg.address);
  }

  return padToPageSize(image, pageSize);
}
