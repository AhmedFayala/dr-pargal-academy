import { inflateSync } from "node:zlib";

/** Minimal 8-bit RGBA, non-interlaced PNG decoder for asset pixel assertions. */
export type PngImage = {
  width: number;
  height: number;
  data: Uint8Array;
};

export type Rgba = [number, number, number, number];

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function readPng(bytes: Uint8Array): PngImage {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) throw new Error("not a PNG");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(
      bytes[offset + 4] as number,
      bytes[offset + 5] as number,
      bytes[offset + 6] as number,
      bytes[offset + 7] as number,
    );
    const dataStart = offset + 8;
    if (type === "IHDR") {
      width = view.getUint32(dataStart);
      height = view.getUint32(dataStart + 4);
      bitDepth = bytes[dataStart + 8] as number;
      colorType = bytes[dataStart + 9] as number;
      interlace = bytes[dataStart + 12] as number;
    } else if (type === "IDAT") {
      idat.push(bytes.subarray(dataStart, dataStart + length));
    } else if (type === "IEND") {
      break;
    }
    offset = dataStart + length + 4;
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`unsupported PNG format: depth=${bitDepth} color=${colorType} interlace=${interlace}`);
  }
  const bpp = 4;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat.map((chunk) => Buffer.from(chunk))));
  if (raw.length !== (stride + 1) * height) {
    throw new Error(`unexpected PNG payload size: ${raw.length}`);
  }
  const out = new Uint8Array(stride * height);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos] as number;
    pos += 1;
    const row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[pos] as number;
      pos += 1;
      const a = x >= bpp ? (out[row + x - bpp] as number) : 0;
      const b = y > 0 ? (out[row - stride + x] as number) : 0;
      const c = x >= bpp && y > 0 ? (out[row - stride + x - bpp] as number) : 0;
      let decoded: number;
      switch (filter) {
        case 0:
          decoded = value;
          break;
        case 1:
          decoded = value + a;
          break;
        case 2:
          decoded = value + b;
          break;
        case 3:
          decoded = value + Math.floor((a + b) / 2);
          break;
        case 4:
          decoded = value + paeth(a, b, c);
          break;
        default:
          throw new Error(`unknown PNG filter ${filter}`);
      }
      out[row + x] = decoded & 0xff;
    }
  }
  return { width, height, data: out };
}

export function pixelAt(image: PngImage, x: number, y: number): Rgba {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    throw new Error(`pixel out of range: ${x},${y}`);
  }
  const i = (y * image.width + x) * 4;
  return [
    image.data[i] as number,
    image.data[i + 1] as number,
    image.data[i + 2] as number,
    image.data[i + 3] as number,
  ];
}

export function rgbToHex(rgb: readonly number[]): string {
  return `#${rgb
    .slice(0, 3)
    .map((channel) => (channel as number).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

export function colorDistance(a: readonly number[], b: readonly number[]): number {
  return Math.max(
    Math.abs((a[0] as number) - (b[0] as number)),
    Math.abs((a[1] as number) - (b[1] as number)),
    Math.abs((a[2] as number) - (b[2] as number)),
  );
}

export type AlphaBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  count: number;
};

export function alphaBounds(image: PngImage, threshold = 0): AlphaBounds {
  let minX = image.width;
  let minY = image.height;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const alpha = image.data[(y * image.width + x) * 4 + 3] as number;
      if (alpha > threshold) {
        count += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (count === 0) throw new Error("image has no pixels above alpha threshold");
  return { minX, minY, maxX, maxY, count };
}

export function countExactOpaque(image: PngImage, rgb: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if (
      image.data[i + 3] === 255 &&
      image.data[i] === rgb[0] &&
      image.data[i + 1] === rgb[1] &&
      image.data[i + 2] === rgb[2]
    ) {
      count += 1;
    }
  }
  return count;
}
