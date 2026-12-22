/**
 * Line-coding algorithms used by the USB communication simulator.
 *
 * USB 2.0 (USB 2.0 spec §7.1.8, §7.1.9):
 *  - Bit stuffing: after six consecutive 1s a 0 is inserted (before NRZI).
 *  - NRZI: a 0 bit is a level transition, a 1 bit keeps the current level.
 *
 * 8b/10b (Widmer & Franaszek, IBM 1983; used by USB 3.x Gen 1, PCIe 1/2, CXP):
 *  byte HGF EDCBA → 5b/6b(EDCBA) "abcdei" then 3b/4b(HGF) "fghj";
 *  transmitted order a b c d e i f g h j. Running disparity (RD) selects the
 *  code variant; a non-neutral sub-block flips RD.
 */
import { ValidationError } from './units';

export type Bit = 0 | 1;

export function bytesToBits(bytes: number[], lsbFirst = true): Bit[] {
  const bits: Bit[] = [];
  for (const b of bytes) {
    if (!Number.isInteger(b) || b < 0 || b > 255) throw new ValidationError(`Byte ${b} out of range 0–255.`);
    for (let i = 0; i < 8; i++) bits.push(((lsbFirst ? b >> i : b >> (7 - i)) & 1) as Bit);
  }
  return bits;
}

export function bitsToBytes(bits: Bit[], lsbFirst = true): number[] {
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) if (bits[i + j]) v |= lsbFirst ? 1 << j : 1 << (7 - j);
    out.push(v);
  }
  return out;
}

export interface StuffResult {
  bits: Bit[];
  /** indices in the output where a stuffed 0 was inserted */
  stuffedAt: number[];
}

export function bitStuff(bits: Bit[], runLength = 6): StuffResult {
  const out: Bit[] = [];
  const stuffedAt: number[] = [];
  let ones = 0;
  for (const b of bits) {
    out.push(b);
    if (b === 1) {
      ones++;
      if (ones === runLength) {
        stuffedAt.push(out.length);
        out.push(0);
        ones = 0;
      }
    } else ones = 0;
  }
  return { bits: out, stuffedAt };
}

export function bitUnstuff(bits: Bit[], runLength = 6): { bits: Bit[]; error: string | null } {
  const out: Bit[] = [];
  let ones = 0;
  for (let i = 0; i < bits.length; i++) {
    const b = bits[i];
    out.push(b);
    if (b === 1) {
      ones++;
      if (ones === runLength) {
        const next = bits[i + 1];
        if (next === 1) return { bits: out, error: `Bit-stuffing violation at bit ${i + 1}: seven consecutive 1s.` };
        i++; // drop stuffed 0
        ones = 0;
      }
    } else ones = 0;
  }
  return { bits: out, error: null };
}

/** NRZI encode: returns line levels (1 = J/high, 0 = K/low) starting from `initial`. */
export function nrziEncode(bits: Bit[], initial: Bit = 1): Bit[] {
  let level = initial;
  return bits.map((b) => {
    if (b === 0) level = (level ^ 1) as Bit;
    return level;
  });
}

export function nrziDecode(levels: Bit[], initial: Bit = 1): Bit[] {
  let prev = initial;
  return levels.map((l) => {
    const bit: Bit = l === prev ? 1 : 0;
    prev = l;
    return bit;
  });
}

/* ------------------------------- 8b/10b ------------------------------ */

// [RD−, RD+] for 5b/6b, indexed by EDCBA value. Strings are "abcdei".
const T6: [string, string][] = [
  ['100111', '011000'], ['011101', '100010'], ['101101', '010010'], ['110001', '110001'],
  ['110101', '001010'], ['101001', '101001'], ['011001', '011001'], ['111000', '000111'],
  ['111001', '000110'], ['100101', '100101'], ['010101', '010101'], ['110100', '110100'],
  ['001101', '001101'], ['101100', '101100'], ['011100', '011100'], ['010111', '101000'],
  ['011011', '100100'], ['100011', '100011'], ['010011', '010011'], ['110010', '110010'],
  ['001011', '001011'], ['101010', '101010'], ['011010', '011010'], ['111010', '000101'],
  ['110011', '001100'], ['100110', '100110'], ['010110', '010110'], ['110110', '001001'],
  ['001110', '001110'], ['101110', '010001'], ['011110', '100001'], ['101011', '010100'],
];
const K28_6: [string, string] = ['001111', '110000'];

// [RD−, RD+] for 3b/4b, indexed by HGF. Strings are "fghj". Index 7 = primary P7.
const T4: [string, string][] = [
  ['1011', '0100'], ['1001', '1001'], ['0101', '0101'], ['1100', '0011'],
  ['1101', '0010'], ['1010', '1010'], ['0110', '0110'], ['1110', '0001'],
];
const A7: [string, string] = ['0111', '1000'];
// K.28.y 4b codes (fghj) — differ from data codes for y = 1, 2, 5, 6.
const K4: [string, string][] = [
  ['1011', '0100'], ['0110', '1001'], ['1010', '0101'], ['1100', '0011'],
  ['1101', '0010'], ['0101', '1010'], ['1001', '0110'], ['0111', '1000'],
];

export type RD = -1 | 1;

function disparity(code: string): number {
  let d = 0;
  for (const c of code) d += c === '1' ? 1 : -1;
  return d;
}

export interface Encoded8b10b {
  name: string;
  input: number;
  rdIn: RD;
  six: string;
  four: string;
  code: string;
  rdOut: RD;
  rdMid: RD;
}

/** Encode a data byte (D.x.y) or, with `control`, K.28.y (only K.28.y is supported). */
export function encode8b10b(byte: number, rd: RD, control = false): Encoded8b10b {
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new ValidationError('Byte must be 0–255.');
  const x = byte & 0x1f;
  const y = byte >> 5;
  if (control && x !== 28) throw new ValidationError('Only K.28.y control symbols are supported in this demonstrator.');
  const idx = rd === -1 ? 0 : 1;
  const six = control ? K28_6[idx] : T6[x][idx];
  const rdMid: RD = disparity(six) === 0 ? rd : ((-rd) as RD);
  const midIdx = rdMid === -1 ? 0 : 1;
  let four: string;
  if (control) four = K4[y][midIdx];
  else if (y === 7) {
    const useA7 = (rdMid === -1 && (x === 17 || x === 18 || x === 20)) || (rdMid === 1 && (x === 11 || x === 13 || x === 14));
    four = useA7 ? A7[midIdx] : T4[7][midIdx];
  } else four = T4[y][midIdx];
  const rdOut: RD = disparity(four) === 0 ? rdMid : ((-rdMid) as RD);
  return { name: `${control ? 'K' : 'D'}.${x}.${y}`, input: byte, rdIn: rd, six, four, code: six + four, rdOut, rdMid };
}

export function encodeStream(bytes: number[], startRd: RD = -1, controlMask: boolean[] = []): Encoded8b10b[] {
  let rd = startRd;
  return bytes.map((b, i) => {
    const e = encode8b10b(b, rd, controlMask[i] ?? false);
    rd = e.rdOut;
    return e;
  });
}

/** Decode a 10-bit symbol by reverse lookup in both RD columns. Returns null when invalid. */
export function decode8b10b(code: string): { byte: number; control: boolean; name: string } | null {
  for (let b = 0; b < 256; b++) {
    for (const rd of [-1, 1] as RD[]) {
      if (encode8b10b(b, rd).code === code) return { byte: b, control: false, name: encode8b10b(b, rd).name };
    }
  }
  for (let y = 0; y < 8; y++) {
    for (const rd of [-1, 1] as RD[]) {
      const e = encode8b10b((y << 5) | 28, rd, true);
      if (e.code === code) return { byte: e.input, control: true, name: e.name };
    }
  }
  return null;
}

/** Longest run of identical bits — 8b/10b guarantees ≤ 5. */
export function maxRunLength(bits: string): number {
  let max = 0;
  let run = 0;
  let prev = '';
  for (const c of bits) {
    run = c === prev ? run + 1 : 1;
    prev = c;
    max = Math.max(max, run);
  }
  return max;
}
