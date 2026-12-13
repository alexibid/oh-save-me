export function buildRandomBytesBuffer(length: number, seed: number): ArrayBuffer {
  let state = seed;
  const bytes = Uint8Array.from({ length }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 24;
  });
  return bytes.buffer;
}

export function overwriteHeader(buffer: ArrayBuffer, length: number, value: number): ArrayBuffer {
  const damaged = new Uint8Array(buffer.slice(0));
  damaged.fill(value, 0, length);
  return damaged.buffer;
}

export function encodeSingleByte(text: string): ArrayBuffer {
  return Uint8Array.from(text, (character) => character.charCodeAt(0)).buffer;
}

export function encodeUtf16Le(text: string): ArrayBuffer {
  const units = Array.from(`\uFEFF${text}`, (character) => character.charCodeAt(0));
  return Uint8Array.from(units.flatMap((unit) => [unit & 0xff, unit >> 8])).buffer;
}

export function appendNullPadding(buffer: ArrayBuffer, length: number): ArrayBuffer {
  const padded = new Uint8Array(buffer.byteLength + length);
  padded.set(new Uint8Array(buffer));
  return padded.buffer;
}
