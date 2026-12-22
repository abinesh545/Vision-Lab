import { describe, it, expect } from 'vitest';
import * as B from '../../src/lib/bandwidth';

describe('bandwidth', () => {
  it('5 MP Mono8 @ 60 fps', () => {
    const r = B.bandwidth({ frameBytes: 5e6, fps: 60, cameras: 1, compressionRatio: 1, protocolOverheadPct: 0, safetyMarginPct: 0 });
    expect(r.totalMBps).toBe(300);
  });
  it('overhead and margin compound', () => {
    const r = B.bandwidth({ frameBytes: 1e6, fps: 100, cameras: 4, compressionRatio: 2, protocolOverheadPct: 10, safetyMarginPct: 20 });
    expect(r.totalMBps).toBe(200);
    expect(r.requiredMBps).toBeCloseTo(264);
  });
  it('rejects compression < 1 and zero cameras', () => {
    expect(() => B.bandwidth({ frameBytes: 1, fps: 1, cameras: 0, compressionRatio: 1, protocolOverheadPct: 0, safetyMarginPct: 0 })).toThrow();
    expect(() => B.bandwidth({ frameBytes: 1, fps: 1, cameras: 1, compressionRatio: 0.5, protocolOverheadPct: 0, safetyMarginPct: 0 })).toThrow();
  });
  it('mipi lanes', () => {
    const r = B.mipiLanes({ width: 1920, height: 1080, bitsPerPixel: 10, fps: 60, lanes: 2, laneRateGbps: 1.5, blankingOverheadPct: 0, protocolOverheadPct: 0 });
    expect(r.payloadBps).toBe(1244160000);
    expect(r.minLanes).toBe(1);
  });
  it('interfaces have sensible defaults', () => {
    for (const i of B.INTERFACES) expect(i.defaultUsableMBps * 8e6).toBeLessThanOrEqual(i.lineRateGbps * 1e9);
  });
});

describe('storage', () => {
  const base: B.StorageInput = { imageBytes: 5e6, fps: 10, cameras: 2, compressionRatio: 1, metadataBytesPerImage: 0, dutyCyclePct: 100, hoursPerDay: 24, shiftHours: 8, retentionDays: 30, storageMarginPct: 0, availableBytes: 1e12, diskWriteBps: 500e6 };
  it('per second / day', () => {
    const r = B.storagePlan(base);
    expect(r.bytesPerSecond).toBe(100e6);
    expect(r.perDay).toBe(8.64e12);
    expect(r.recordingSecondsAvailable).toBe(10000);
    expect(r.diskOk).toBe(true);
  });
  it('duty cycle halves average but not peak write rate', () => {
    const r = B.storagePlan({ ...base, dutyCyclePct: 50 });
    expect(r.bytesPerSecond).toBe(50e6);
    expect(r.requiredWriteBps).toBe(100e6);
  });
  it('validates', () => {
    expect(() => B.storagePlan({ ...base, dutyCyclePct: 0 })).toThrow();
    expect(() => B.storagePlan({ ...base, hoursPerDay: 25 })).toThrow();
  });
});
