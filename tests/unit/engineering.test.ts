import { describe, it, expect } from 'vitest';
import * as E from '../../src/lib/engineering';
import { ValidationError, formatBytes, formatBitRate, toBytes, fromBytes } from '../../src/lib/units';

describe('image size', () => {
  it('megapixels', () => {
    expect(E.megapixels(1000, 1000)).toBe(1);
    expect(E.megapixels(1600, 720)).toBeCloseTo(1.152);
    expect(E.megapixels(5472, 3648)).toBeCloseTo(19.961856);
  });
  it('MP → bytes and back', () => {
    expect(E.mpToBytes(1, 8)).toBe(1e6);
    expect(E.mpToBytes(1, 10)).toBe(1.25e6);
    expect(E.mpToBytes(1, 12)).toBe(1.5e6);
    expect(E.mpToBytes(1, 16)).toBe(2e6);
    expect(E.mpToBytes(1, 24)).toBe(3e6);
    expect(E.mpToBytes(1, 48)).toBe(6e6);
    expect(E.bytesToMp(3e6, 24)).toBe(1);
  });
  it('rejects invalid', () => {
    expect(() => E.megapixels(0, 10)).toThrow(ValidationError);
    expect(() => E.megapixels(-1, 10)).toThrow(ValidationError);
    expect(() => E.megapixels(10.5, 10)).toThrow(ValidationError);
    expect(() => E.mpToBytes(NaN, 8)).toThrow(ValidationError);
    expect(() => E.mpToBytes(Infinity, 8)).toThrow(ValidationError);
  });
  it('handles extremely large values', () => {
    expect(E.mpToBytes(1e6, 48)).toBe(6e12);
  });
});

describe('compression', () => {
  it('ratio and saving', () => {
    expect(E.compressionRatio(3e6, 3e5)).toBe(10);
    expect(E.compressionSavingPercent(3e6, 3e5)).toBeCloseTo(90);
  });
  it('JPEG KB/MP example 3 from the spec', () => {
    const r = E.estimateCompressedKB(64.1, 1000, 444, 20);
    expect(r.kbPerMp).toBeCloseTo(144.369, 2);
    expect(r.estimateKB).toBeCloseTo(2887.39, 1);
  });
});

describe('ADC', () => {
  it('1 V / 2 V / 12-bit gives 2048', () => {
    const r = E.adcConvert(1, 2, 12);
    expect(r.levels).toBe(4096);
    expect(r.maxCode).toBe(4095);
    expect(r.lsbVolts).toBeCloseTo(0.00048828125);
    expect(r.code).toBe(2048);
    expect(r.clipped).toBe('none');
  });
  it('full scale clips to max code', () => {
    expect(E.adcConvert(2, 2, 12).code).toBe(4095);
    expect(E.adcConvert(2, 2, 12).clipped).toBe('high');
    expect(E.adcConvert(-0.1, 2, 12).code).toBe(0);
    expect(E.adcConvert(-0.1, 2, 12).clipped).toBe('low');
  });
  it('8-bit and 16-bit', () => {
    expect(E.adcConvert(1, 2, 8).code).toBe(128);
    expect(E.adcConvert(1, 2, 16).code).toBe(32768);
  });
  it('quantization noise is LSB/sqrt(12)', () => {
    const r = E.adcConvert(0.3, 1, 10);
    expect(r.quantizationNoiseRmsVolts).toBeCloseTo(1 / 1024 / Math.sqrt(12));
  });
});

describe('timing', () => {
  it('fps ↔ interval', () => {
    expect(E.frameInterval(50)).toBe(0.02);
    expect(E.fpsFromInterval(0.02)).toBe(50);
  });
  it('max fps overlapped vs sequential', () => {
    expect(E.maxFps(0.005, 0.01, true)).toBeCloseTo(100);
    expect(E.maxFps(0.005, 0.01, false)).toBeCloseTo(66.667, 2);
  });
  it('motion blur', () => {
    expect(E.motionBlurPx(1000, 0.0001, 0.05)).toBeCloseTo(2);
    expect(E.maxExposureForBlur(1000, 0.05, 1)).toBeCloseTo(0.00005);
  });
});

describe('optics', () => {
  it('thin lens', () => {
    expect(E.thinLensImageDistance(50, 100)).toBeCloseTo(100);
    expect(() => E.thinLensImageDistance(50, 50)).toThrow(ValidationError);
  });
  it('focal length for magnification', () => {
    const m = E.magnification(8.8, 15);
    expect(m).toBeCloseTo(0.58667, 4);
    expect(E.focalLengthFor(100, m)).toBeCloseTo(36.97, 1);
    expect(E.objectDistanceFor(E.focalLengthFor(100, m), m)).toBeCloseTo(100);
  });
  it('fov thin lens round trip', () => {
    const fov = E.fovThinLens(8.8, 12, 100);
    expect(fov).toBeCloseTo(64.533, 2);
    expect(E.magnification(8.8, fov)).toBeCloseTo(12 / 88, 5);
  });
  it('nyquist and airy', () => {
    expect(E.nyquistLpPerMm(3.45)).toBeCloseTo(144.93, 1);
    expect(E.airyDiskUm(550, 2.8)).toBeCloseTo(3.7576, 3);
  });
});

describe('sampling', () => {
  it('mm per pixel', () => {
    const s = E.sampling(15, 2448);
    expect(s.umPerPixel).toBeCloseTo(6.1275, 3);
    expect(s.pixelsPerMm).toBeCloseTo(163.2, 1);
  });
});

describe('stereo', () => {
  it('depth and disparity are inverse', () => {
    const fpx = E.focalPx(1.88, 1.4);
    expect(fpx).toBeCloseTo(1342.857, 2);
    const z = E.stereoDepth(fpx, 18, 100);
    expect(z).toBeCloseTo(241.714, 2);
    expect(E.stereoDisparity(fpx, 18, z)).toBeCloseTo(100);
  });
  it('depth error grows with Z²', () => {
    const e1 = E.stereoDepthError(1000, 50, 500, 0.1);
    const e2 = E.stereoDepthError(1000, 50, 1000, 0.1);
    expect(e1).toBeCloseTo(0.5);
    expect(e2 / e1).toBeCloseTo(4);
  });
});

describe('laser', () => {
  it('2500 mm/s robot', () => {
    expect(E.profilePitch(2500, 5000)).toBe(0.5);
    expect(E.profilePitch(2500, 1000)).toBe(2.5);
    expect(E.requiredProfileFrequency(2500, 0.1)).toBe(25000);
    expect(E.maxSpeedForPitch(10000, 0.1)).toBe(1000);
  });
});

describe('uncertainty', () => {
  it('RSS combination with divisors', () => {
    const r = E.uncertaintyBudget([
      { name: 'a', value: 3, distribution: 'normal-k1' },
      { name: 'b', value: 4 * Math.sqrt(3), distribution: 'rectangular' },
    ]);
    expect(r.combined).toBeCloseTo(5);
    expect(r.expanded).toBeCloseTo(10);
    expect(r.dominant).toBe('b');
  });
  it('rejects empty', () => {
    expect(() => E.uncertaintyBudget([])).toThrow(ValidationError);
  });
});

describe('sensor model', () => {
  it('saturates at full well', () => {
    const r = E.sensorModel({ photonsPerPixel: 1e6, qe: 0.7, fullWellE: 10000, readNoiseE: 2, darkCurrentEps: 0, exposureS: 0.01, analogGain: 1, adcBits: 12, conversionGainUvPerE: 50 });
    expect(r.saturated).toBe(true);
    expect(r.dn).toBe(4095);
  });
  it('shot-noise-limited SNR ≈ sqrt(signal)', () => {
    const r = E.sensorModel({ photonsPerPixel: 10000, qe: 1, fullWellE: 1e6, readNoiseE: 0, darkCurrentEps: 0, exposureS: 0.01, analogGain: 1, adcBits: 12, conversionGainUvPerE: 50 });
    expect(r.snr).toBeCloseTo(100);
  });
});

describe('units', () => {
  it('decimal vs binary', () => {
    expect(formatBytes(1e6)).toBe('1 MB');
    expect(formatBytes(1048576, 'binary')).toBe('1 MiB');
    expect(formatBytes(1e6, 'binary')).toBe('976.6 KiB');
    expect(toBytes(1, 'GiB')).toBe(1073741824);
    expect(fromBytes(1e9, 'GiB')).toBeCloseTo(0.931323, 5);
    expect(formatBitRate(5e9)).toBe('5 Gbps');
  });
});
