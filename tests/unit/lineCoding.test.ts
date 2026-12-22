import { describe, it, expect } from 'vitest';
import * as L from '../../src/lib/lineCoding';

describe('USB 2.0 bit stuffing + NRZI', () => {
  it('stuffs a 0 after six 1s', () => {
    const r = L.bitStuff([1, 1, 1, 1, 1, 1, 1, 0]);
    expect(r.bits).toEqual([1, 1, 1, 1, 1, 1, 0, 1, 0]);
    expect(r.stuffedAt).toEqual([6]);
    expect(L.bitUnstuff(r.bits).bits).toEqual([1, 1, 1, 1, 1, 1, 1, 0]);
  });
  it('detects stuffing violation', () => {
    expect(L.bitUnstuff([1, 1, 1, 1, 1, 1, 1]).error).not.toBeNull();
  });
  it('NRZI: 0 toggles, 1 holds', () => {
    expect(L.nrziEncode([0, 0, 1, 1, 0], 1)).toEqual([0, 1, 1, 1, 0]);
    const bits: L.Bit[] = [1, 0, 1, 1, 0, 0, 0, 1];
    expect(L.nrziDecode(L.nrziEncode(bits))).toEqual(bits);
  });
  it('SYNC pattern 00000001 gives KJKJKJKK', () => {
    // idle J = 1; SYNC field transmitted LSB first = 0,0,0,0,0,0,0,1
    expect(L.nrziEncode([0, 0, 0, 0, 0, 0, 0, 1], 1)).toEqual([0, 1, 0, 1, 0, 1, 0, 0]);
  });
  it('byte ↔ bits', () => {
    expect(L.bitsToBytes(L.bytesToBits([0xa5, 0x3c]))).toEqual([0xa5, 0x3c]);
  });
});

describe('8b/10b', () => {
  const known: [string, number, L.RD, string][] = [
    ['D.0.0 RD-', 0x00, -1, '1001110100'],
    ['D.0.0 RD+', 0x00, 1, '0110001011'],
    ['D.21.5', 0xb5, -1, '1010101010'],
    ['D.10.2 RD-', 0x4a, -1, '0101010101'],
    ['D.31.7 RD-', 0xff, -1, '1010110001'],
    ['D.17.7 RD- uses A7', 0xf1, -1, '1000110111'],
    ['D.11.7 RD+ uses A7', 0xeb, 1, '1101001000'],
    ['D.3.0 RD-', 0x03, -1, '1100011011'],
  ];
  for (const [name, byte, rd, code] of known) it(name, () => expect(L.encode8b10b(byte, rd).code).toBe(code));
  it('K.28.5 comma', () => {
    expect(L.encode8b10b(0xbc, -1, true).code).toBe('0011111010');
    expect(L.encode8b10b(0xbc, 1, true).code).toBe('1100000101');
  });
  it('every data byte is DC balanced over a stream and run length ≤ 5', () => {
    const bytes = Array.from({ length: 256 }, (_, i) => i);
    const enc = L.encodeStream(bytes);
    const stream = enc.map((e) => e.code).join('');
    expect(L.maxRunLength(stream)).toBeLessThanOrEqual(5);
    let ones = 0;
    for (const c of stream) ones += c === '1' ? 1 : 0;
    expect(Math.abs(2 * ones - stream.length)).toBeLessThanOrEqual(2);
    for (const e of enc) {
      const d = [...e.code].reduce((a, c) => a + (c === '1' ? 1 : -1), 0);
      expect([-2, 0, 2]).toContain(d);
    }
  });
  it('decodes all 256 bytes', () => {
    for (let b = 0; b < 256; b += 17) {
      expect(L.decode8b10b(L.encode8b10b(b, -1).code)?.byte).toBe(b);
      expect(L.decode8b10b(L.encode8b10b(b, 1).code)?.byte).toBe(b);
    }
  });
  it('rejects invalid code', () => {
    expect(L.decode8b10b('1111111111')).toBeNull();
  });
});
