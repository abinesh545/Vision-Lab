import { describe, it, expect } from 'vitest';
import * as P from '../../src/lib/pixelFormats';

describe('frame sizes — spec example 1 (1000 × 1000)', () => {
  const cases: [string, number][] = [
    ['Mono8', 1e6], ['BayerRG8', 1e6], ['BayerRG10p', 1.25e6], ['BayerRG12p', 1.5e6], ['BayerRG12', 2e6], ['RGB8', 3e6], ['RGB16', 6e6],
  ];
  for (const [id, bytes] of cases) it(id, () => expect(P.frameSizeForFormat(1000, 1000, id).frameBytes).toBe(bytes));
});

describe('frame sizes — spec example 2 (1600 × 720)', () => {
  it('Mono8 = 1,152,000 B', () => expect(P.frameSizeForFormat(1600, 720, 'Mono8').frameBytes).toBe(1152000));
  it('RGB24 = 3,456,000 B', () => expect(P.frameSizeForFormat(1600, 720, 'RGB8').frameBytes).toBe(3456000));
});

describe('stride / padding', () => {
  it('aligns rows to 4 bytes', () => {
    const r = P.frameSizeForFormat(3, 2, 'RGB8', 4);
    expect(r.bytesPerLine).toBe(9);
    expect(r.stride).toBe(12);
    expect(r.paddingPerLine).toBe(3);
    expect(r.frameBytes).toBe(24);
  });
  it('packed line rounding', () => {
    expect(P.frameSizeForFormat(3, 1, 'Mono10p').bytesPerLine).toBe(4); // 30 bits → 4 bytes
  });
  it('efficiency of unpacked 12-bit is 75%', () => {
    expect(P.frameSizeForFormat(100, 100, 'Mono12').efficiency).toBeCloseTo(0.75);
  });
});

describe('packing', () => {
  it('PFNC Mono12p: 2 pixels in 3 bytes, LSB first', () => {
    const b = P.packLsbFirst([0xabc, 0x123], 12);
    expect(Array.from(b)).toEqual([0xbc, 0x3a, 0x12]);
    expect(P.unpackLsbFirst(b, 12, 2)).toEqual([0xabc, 0x123]);
  });
  it('PFNC Mono10p round trip', () => {
    const s = [0, 1023, 512, 77];
    const b = P.packLsbFirst(s, 10);
    expect(b.length).toBe(5);
    expect(P.unpackLsbFirst(b, 10, 4)).toEqual(s);
  });
  it('MIPI RAW10 layout', () => {
    const b = P.packMipiRaw10([0x3ff, 0x000, 0x201, 0x0fe]);
    expect(Array.from(b)).toEqual([0xff, 0x00, 0x80, 0x3f, 0b10_01_00_11]);
    expect(P.unpackMipiRaw10(b)).toEqual([0x3ff, 0x000, 0x201, 0x0fe]);
  });
  it('MIPI RAW12 layout', () => {
    const b = P.packMipiRaw12([0xabc, 0x123]);
    expect(Array.from(b)).toEqual([0xab, 0x12, 0x3c]);
    expect(P.unpackMipiRaw12(b)).toEqual([0xabc, 0x123]);
  });
  it('unpacked 16-bit little endian', () => {
    const b = P.packUnpacked16LE([0x0abc], 12);
    expect(Array.from(b)).toEqual([0xbc, 0x0a]);
    expect(P.unpackUnpacked16LE(b)).toEqual([0xabc]);
  });
  it('rejects out-of-range samples', () => {
    expect(() => P.packLsbFirst([4096], 12)).toThrow();
    expect(() => P.packMipiRaw10([1, 2, 3])).toThrow();
  });
});
