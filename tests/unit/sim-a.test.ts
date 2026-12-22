import { describe, it, expect } from 'vitest';
import { benchSolve, lineY } from '../../src/lib/sim/optics';
import { mulberry32, poisson, simulatePixel, meanStd } from '../../src/lib/sim/random';
import { heightAt, sampleProfiles, slotDetected } from '../../src/lib/sim/laser';

describe('optical bench', () => {
  it('2f-2f gives unit inverted magnification', () => {
    const r = benchSolve(100, 50, 100, 10, 10);
    expect(r.v).toBeCloseTo(100);
    expect(r.m).toBeCloseTo(-1);
    expect(r.imageHeight).toBeCloseTo(-10);
    expect(r.coc).toBeCloseTo(0);
  });
  it('defocus produces circle of confusion A·|Δ|/v', () => {
    const r = benchSolve(100, 50, 110, 10, 10);
    expect(r.defocus).toBeCloseTo(10);
    expect(r.coc).toBeCloseTo(1);
    expect(r.fNumber).toBe(5);
  });
  it('virtual image inside focal length', () => {
    const r = benchSolve(30, 50, 60, 10, 10);
    expect(r.real).toBe(false);
    expect(r.v).toBeLessThan(0);
  });
  it('lineY', () => expect(lineY(0, 0, 10, 10, 5)).toBe(5));
});

describe('noise sampling', () => {
  it('poisson mean and variance', () => {
    const rng = mulberry32(42);
    const xs = Array.from({ length: 20000 }, () => poisson(10, rng));
    const { mean, std } = meanStd(xs);
    expect(mean).toBeCloseTo(10, 0);
    expect(std * std).toBeCloseTo(10, 0);
  });
  it('pixel noise ≈ sqrt(signal + read²) in electrons', () => {
    const xs = simulatePixel({ meanSignalE: 1000, readNoiseE: 10, fullWellE: 1e6, maxDn: 1e9, gainDnPerE: 1 }, 5000, 7);
    const { mean, std } = meanStd(xs);
    expect(mean).toBeCloseTo(1000, -1);
    expect(std).toBeGreaterThan(30);
    expect(std).toBeLessThan(36);
  });
});

describe('laser sampling', () => {
  it('box height', () => {
    expect(heightAt('box', 0, 50)).toBe(20);
    expect(heightAt('box', 25, 50)).toBe(0);
    expect(heightAt('box', 0, 5)).toBe(0);
  });
  it('profile count and pitch', () => {
    const p = sampleProfiles('box', 2500, 5000, 100, 11);
    expect(p.length).toBe(201);
    expect(p[1].y).toBeCloseTo(0.5);
  });
  it('coarse pitch misses the 1 mm slot, fine pitch finds it', () => {
    expect(slotDetected(sampleProfiles('slot', 2500, 1000, 100, 41))).toBe(false);
    expect(slotDetected(sampleProfiles('slot', 2500, 10000, 100, 41))).toBe(true);
  });
});
