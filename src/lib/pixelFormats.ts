import { ValidationError, requireInteger, requirePositive } from './units';

/**
 * Pixel format catalogue.
 *
 * Names follow the GenICam Pixel Format Naming Convention (PFNC) where one
 * exists; the common aliases used in the industry (RGB24, RGB48, Depth Z16,
 * "unpacked RAW12") are given as `aliases`.
 *
 *  - validBits:     bits of real information per pixel (all channels)
 *  - allocatedBits: bits of storage per pixel in the buffer (all channels)
 *  - packed:        true when samples are packed back-to-back with no padding bits
 */
export interface PixelFormat {
  id: string;
  label: string;
  aliases: string[];
  channels: number;
  bitsPerChannel: number;
  validBits: number;
  allocatedBits: number;
  packed: boolean;
  family: 'Mono' | 'Bayer' | 'RGB' | 'YCbCr' | 'Depth';
  note: string;
}

const f = (p: PixelFormat) => p;

export const PIXEL_FORMATS: PixelFormat[] = [
  f({ id: 'Mono8', label: 'Mono8', aliases: ['RAW8 (mono)', 'Y8', 'GRAY8'], channels: 1, bitsPerChannel: 8, validBits: 8, allocatedBits: 8, packed: false, family: 'Mono', note: '1 byte per pixel.' }),
  f({ id: 'Mono10', label: 'Mono10', aliases: ['Unpacked RAW10'], channels: 1, bitsPerChannel: 10, validBits: 10, allocatedBits: 16, packed: false, family: 'Mono', note: '10 valid bits, LSB-aligned in a 16-bit little-endian container.' }),
  f({ id: 'Mono10p', label: 'Mono10p', aliases: ['Packed RAW10'], channels: 1, bitsPerChannel: 10, validBits: 10, allocatedBits: 10, packed: true, family: 'Mono', note: 'PFNC LSB-first bit-packing: 4 pixels in 5 bytes.' }),
  f({ id: 'Mono12', label: 'Mono12', aliases: ['Unpacked RAW12'], channels: 1, bitsPerChannel: 12, validBits: 12, allocatedBits: 16, packed: false, family: 'Mono', note: '12 valid bits in a 16-bit container.' }),
  f({ id: 'Mono12p', label: 'Mono12p', aliases: ['Packed RAW12'], channels: 1, bitsPerChannel: 12, validBits: 12, allocatedBits: 12, packed: true, family: 'Mono', note: 'PFNC LSB-first packing: 2 pixels in 3 bytes.' }),
  f({ id: 'Mono16', label: 'Mono16', aliases: ['RAW16', 'GRAY16'], channels: 1, bitsPerChannel: 16, validBits: 16, allocatedBits: 16, packed: false, family: 'Mono', note: '2 bytes per pixel, little-endian.' }),
  f({ id: 'BayerRG8', label: 'BayerRG8', aliases: ['RAW8 (Bayer RGGB)'], channels: 1, bitsPerChannel: 8, validBits: 8, allocatedBits: 8, packed: false, family: 'Bayer', note: 'One colour-filtered sample per photosite.' }),
  f({ id: 'BayerRG10', label: 'BayerRG10', aliases: [], channels: 1, bitsPerChannel: 10, validBits: 10, allocatedBits: 16, packed: false, family: 'Bayer', note: '10 valid bits in a 16-bit container.' }),
  f({ id: 'BayerRG10p', label: 'BayerRG10p', aliases: ['Packed RAW10 Bayer'], channels: 1, bitsPerChannel: 10, validBits: 10, allocatedBits: 10, packed: true, family: 'Bayer', note: '4 photosites in 5 bytes (PFNC LSB-first).' }),
  f({ id: 'BayerRG12', label: 'BayerRG12', aliases: ['Unpacked RAW12 Bayer'], channels: 1, bitsPerChannel: 12, validBits: 12, allocatedBits: 16, packed: false, family: 'Bayer', note: '12 valid bits in a 16-bit container.' }),
  f({ id: 'BayerRG12p', label: 'BayerRG12p', aliases: ['Packed RAW12 Bayer'], channels: 1, bitsPerChannel: 12, validBits: 12, allocatedBits: 12, packed: true, family: 'Bayer', note: '2 photosites in 3 bytes (PFNC LSB-first).' }),
  f({ id: 'BayerRG16', label: 'BayerRG16', aliases: [], channels: 1, bitsPerChannel: 16, validBits: 16, allocatedBits: 16, packed: false, family: 'Bayer', note: '2 bytes per photosite.' }),
  f({ id: 'RGB8', label: 'RGB8 (RGB24)', aliases: ['RGB24'], channels: 3, bitsPerChannel: 8, validBits: 24, allocatedBits: 24, packed: false, family: 'RGB', note: '3 bytes per pixel, R,G,B order.' }),
  f({ id: 'BGR8', label: 'BGR8 (BGR24)', aliases: ['BGR24'], channels: 3, bitsPerChannel: 8, validBits: 24, allocatedBits: 24, packed: false, family: 'RGB', note: '3 bytes per pixel, B,G,R order (OpenCV default).' }),
  f({ id: 'RGBa8', label: 'RGBa8 (RGBA32)', aliases: ['RGBA32'], channels: 4, bitsPerChannel: 8, validBits: 32, allocatedBits: 32, packed: false, family: 'RGB', note: '4 bytes per pixel incl. alpha (browser canvas format).' }),
  f({ id: 'RGB16', label: 'RGB16 (RGB48)', aliases: ['RGB48'], channels: 3, bitsPerChannel: 16, validBits: 48, allocatedBits: 48, packed: false, family: 'RGB', note: '6 bytes per pixel.' }),
  f({ id: 'YCbCr422_8', label: 'YCbCr422_8', aliases: ['YUV422', 'YUYV'], channels: 3, bitsPerChannel: 8, validBits: 16, allocatedBits: 16, packed: false, family: 'YCbCr', note: 'Chroma shared by 2 horizontal pixels: average 2 bytes/pixel.' }),
  f({ id: 'YCbCr420_8', label: 'YCbCr 4:2:0 8-bit', aliases: ['NV12', 'I420'], channels: 3, bitsPerChannel: 8, validBits: 12, allocatedBits: 12, packed: false, family: 'YCbCr', note: 'Chroma shared by a 2×2 block: average 1.5 bytes/pixel.' }),
  f({ id: 'Coord3D_C16', label: 'Coord3D_C16 (Depth Z16)', aliases: ['Z16', 'Depth16'], channels: 1, bitsPerChannel: 16, validBits: 16, allocatedBits: 16, packed: false, family: 'Depth', note: '16-bit depth value per pixel; scale (e.g. mm/unit) is device-specific.' }),
];

export function getPixelFormat(id: string): PixelFormat {
  const pf = PIXEL_FORMATS.find((p) => p.id === id);
  if (!pf) throw new ValidationError(`Unknown pixel format "${id}".`);
  return pf;
}

export function alignUp(value: number, alignment: number): number {
  if (alignment <= 1) return value;
  return Math.ceil(value / alignment) * alignment;
}

export interface FrameSizeResult {
  pixels: number;
  bitsPerPixel: number;
  payloadBitsPerLine: number;
  bytesPerLine: number;
  stride: number;
  paddingPerLine: number;
  frameBytes: number;
  validBits: number;
  efficiency: number;
}

/**
 * Bytes for one frame.
 * Assumptions: packed formats pack continuously along a line; each line is
 * rounded up to a whole byte, then to `rowAlignment` bytes. No headers,
 * chunk data or metadata are included.
 */
export function frameSize(width: number, height: number, bitsPerPixel: number, rowAlignment = 1, validBitsPerPixel = bitsPerPixel): FrameSizeResult {
  requireInteger(width, 'Width');
  requireInteger(height, 'Height');
  requirePositive(bitsPerPixel, 'Bits per pixel');
  requireInteger(rowAlignment, 'Row alignment');
  const payloadBitsPerLine = width * bitsPerPixel;
  const bytesPerLine = Math.ceil(payloadBitsPerLine / 8);
  const stride = alignUp(bytesPerLine, rowAlignment);
  const frameBytes = stride * height;
  const validBits = width * height * validBitsPerPixel;
  return {
    pixels: width * height,
    bitsPerPixel,
    payloadBitsPerLine,
    bytesPerLine,
    stride,
    paddingPerLine: stride - bytesPerLine,
    frameBytes,
    validBits,
    efficiency: validBits / (frameBytes * 8),
  };
}

export function frameSizeForFormat(width: number, height: number, formatId: string, rowAlignment = 1): FrameSizeResult {
  const pf = getPixelFormat(formatId);
  return frameSize(width, height, pf.allocatedBits, rowAlignment, pf.validBits);
}

/* ------------------------------------------------------------------ */
/* Bit packing (PFNC "p" formats are LSB-first)                         */
/* ------------------------------------------------------------------ */

/** Pack samples of `bits` width into bytes, least-significant bit first (PFNC Mono10p/Mono12p). */
export function packLsbFirst(samples: number[], bits: number): Uint8Array {
  requireInteger(bits, 'Bit depth', 1);
  const max = 2 ** bits - 1;
  const out = new Uint8Array(Math.ceil((samples.length * bits) / 8));
  let bitPos = 0;
  for (const s of samples) {
    if (!Number.isInteger(s) || s < 0 || s > max) throw new ValidationError(`Sample ${s} does not fit in ${bits} bits.`);
    for (let b = 0; b < bits; b++) {
      if ((s >> b) & 1) out[bitPos >> 3] |= 1 << (bitPos & 7);
      bitPos++;
    }
  }
  return out;
}

export function unpackLsbFirst(bytes: Uint8Array, bits: number, count: number): number[] {
  const out: number[] = [];
  let bitPos = 0;
  for (let i = 0; i < count; i++) {
    let v = 0;
    for (let b = 0; b < bits; b++) {
      const byte = bytes[bitPos >> 3] ?? 0;
      if ((byte >> (bitPos & 7)) & 1) v |= 1 << b;
      bitPos++;
    }
    out.push(v);
  }
  return out;
}

/**
 * MIPI CSI-2 RAW10: 4 pixels → 5 bytes. Bytes 0..3 hold bits [9:2] of P0..P3,
 * byte 4 holds the two LSBs of each pixel: [P3[1:0] P2[1:0] P1[1:0] P0[1:0]].
 */
export function packMipiRaw10(samples: number[]): Uint8Array {
  if (samples.length % 4 !== 0) throw new ValidationError('MIPI RAW10 packs groups of 4 pixels.');
  const out = new Uint8Array((samples.length / 4) * 5);
  for (let g = 0; g < samples.length / 4; g++) {
    let lsb = 0;
    for (let i = 0; i < 4; i++) {
      const s = samples[g * 4 + i];
      if (!Number.isInteger(s) || s < 0 || s > 1023) throw new ValidationError(`Sample ${s} does not fit in 10 bits.`);
      out[g * 5 + i] = s >> 2;
      lsb |= (s & 3) << (2 * i);
    }
    out[g * 5 + 4] = lsb;
  }
  return out;
}

export function unpackMipiRaw10(bytes: Uint8Array): number[] {
  const out: number[] = [];
  for (let g = 0; g + 5 <= bytes.length; g += 5) {
    for (let i = 0; i < 4; i++) out.push((bytes[g + i] << 2) | ((bytes[g + 4] >> (2 * i)) & 3));
  }
  return out;
}

/**
 * MIPI CSI-2 RAW12: 2 pixels → 3 bytes. Bytes 0,1 hold bits [11:4] of P0,P1,
 * byte 2 holds [P1[3:0] P0[3:0]].
 */
export function packMipiRaw12(samples: number[]): Uint8Array {
  if (samples.length % 2 !== 0) throw new ValidationError('MIPI RAW12 packs groups of 2 pixels.');
  const out = new Uint8Array((samples.length / 2) * 3);
  for (let g = 0; g < samples.length / 2; g++) {
    const a = samples[2 * g];
    const b = samples[2 * g + 1];
    for (const s of [a, b]) if (!Number.isInteger(s) || s < 0 || s > 4095) throw new ValidationError(`Sample ${s} does not fit in 12 bits.`);
    out[3 * g] = a >> 4;
    out[3 * g + 1] = b >> 4;
    out[3 * g + 2] = (a & 0xf) | ((b & 0xf) << 4);
  }
  return out;
}

export function unpackMipiRaw12(bytes: Uint8Array): number[] {
  const out: number[] = [];
  for (let g = 0; g + 3 <= bytes.length; g += 3) {
    out.push((bytes[g] << 4) | (bytes[g + 2] & 0xf));
    out.push((bytes[g + 1] << 4) | (bytes[g + 2] >> 4));
  }
  return out;
}

/** Unpacked: each sample LSB-aligned in a 16-bit little-endian word. */
export function packUnpacked16LE(samples: number[], bits = 16): Uint8Array {
  const max = 2 ** bits - 1;
  const out = new Uint8Array(samples.length * 2);
  samples.forEach((s, i) => {
    if (!Number.isInteger(s) || s < 0 || s > max) throw new ValidationError(`Sample ${s} does not fit in ${bits} bits.`);
    out[2 * i] = s & 0xff;
    out[2 * i + 1] = s >> 8;
  });
  return out;
}

export function unpackUnpacked16LE(bytes: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < bytes.length; i += 2) out.push(bytes[i] | (bytes[i + 1] << 8));
  return out;
}

export function toBin(value: number, bits: number): string {
  return value.toString(2).padStart(bits, '0');
}

export function toHex(value: number, digits = 2): string {
  return '0x' + value.toString(16).toUpperCase().padStart(digits, '0');
}
