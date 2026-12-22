import { describe, it, expect } from 'vitest';
import { runPipeline, analyzePipeline, validateParams, type PipelineParams } from '../../src/lib/sim/pipeline';

const base: PipelineParams = { cameras: 1, frameMB: 5, fps: 30, linkMBps: 380, cameraBufferFrames: 4, hostBufferFrames: 8, processMs: 20, diskMBps: 500, record: true, writeQueueFrames: 16 };

const conserved = (s: ReturnType<typeof runPipeline>) => {
  const q = s.camQueue.reduce((a, b) => a + b, 0);
  expect(s.c.generated).toBe(s.c.camDropped + q + s.c.linkCompleted);
  expect(s.c.linkCompleted).toBe(s.c.transmitted + s.c.hostDropped);
};

describe('pipeline simulation', () => {
  it('balanced system drops nothing', () => {
    const s = runPipeline(base, 5000);
    expect(s.c.generated).toBe(150);
    expect(s.c.camDropped + s.c.hostDropped + s.c.writeDropped).toBe(0);
    expect(s.c.written).toBeGreaterThan(140);
    expect(analyzePipeline(base).bottleneck).toBeNull();
    conserved(s);
  });
  it('link bottleneck drops at the camera', () => {
    const p = { ...base, fps: 100, processMs: 5 };
    const s = runPipeline(p, 5000);
    expect(analyzePipeline(p).bottleneck?.stage).toBe('Link');
    expect(s.c.camDropped).toBeGreaterThan(0);
    expect(s.c.hostDropped).toBe(0);
    // link delivers ≈ 380/5 = 76 fps
    expect(s.c.linkCompleted / 5).toBeGreaterThan(70);
    expect(s.c.linkCompleted / 5).toBeLessThan(77);
    conserved(s);
  });
  it('processing bottleneck drops at the host buffer', () => {
    const p = { ...base, processMs: 50 };
    const s = runPipeline(p, 5000);
    expect(analyzePipeline(p).bottleneck?.stage).toBe('Processing');
    expect(s.c.hostDropped).toBeGreaterThan(0);
    expect(s.c.camDropped).toBe(0);
    conserved(s);
  });
  it('disk bottleneck drops at the write queue', () => {
    const p = { ...base, diskMBps: 100 };
    const s = runPipeline(p, 5000);
    expect(analyzePipeline(p).bottleneck?.stage).toBe('Disk');
    expect(s.c.writeDropped).toBeGreaterThan(0);
  });
  it('record off ignores disk', () => {
    const p = { ...base, diskMBps: 1, record: false };
    expect(analyzePipeline(p).bottleneck).toBeNull();
    expect(runPipeline(p, 2000).c.written).toBe(0);
  });
  it('multiple cameras share the link fairly', () => {
    const p = { ...base, cameras: 4, fps: 25, processMs: 1 };
    const s = runPipeline(p, 4000);
    expect(analyzePipeline(p).bottleneck?.stage).toBe('Link');
    expect(s.c.camDropped).toBeGreaterThan(0);
    conserved(s);
  });
  it('zero processing time is instantaneous', () => {
    const s = runPipeline({ ...base, processMs: 0 }, 1000);
    expect(s.c.hostDropped).toBe(0);
    expect(s.hostQueue).toBe(0);
  });
  it('validates', () => {
    expect(() => validateParams({ ...base, cameras: 0 })).toThrow();
    expect(() => validateParams({ ...base, linkMBps: -1 })).toThrow();
    expect(() => validateParams({ ...base, hostBufferFrames: 1.5 })).toThrow();
  });
});
