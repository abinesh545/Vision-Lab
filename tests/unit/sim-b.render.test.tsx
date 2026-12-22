import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
afterEach(() => cleanup());
import { render, screen, fireEvent } from '@testing-library/react';
import BayerSim from '../../src/sim/BayerSim';
import MemoryInspector from '../../src/sim/MemoryInspector';
import UsbSim from '../../src/sim/UsbSim';
import BandwidthPipeline from '../../src/sim/BandwidthPipeline';

beforeAll(() => {
  // jsdom lacks canvas & ResizeObserver
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});

describe('simulators B render', () => {
  it('Bayer: selecting a photosite explains it', () => {
    render(<BayerSim />);
    fireEvent.click(screen.getByLabelText(/^x 0, y 0,/));
    expect(screen.getByText('Photosite (0, 0)')).toBeInTheDocument();
    expect(screen.getAllByText(/measured directly/).length).toBe(1);
  });
  it('Memory inspector round-trips every format', () => {
    render(<MemoryInspector />);
    const sel = screen.getByLabelText('Pixel format') as HTMLSelectElement;
    for (const opt of Array.from(sel.options)) {
      fireEvent.change(sel, { target: { value: opt.value } });
      expect(screen.getByText(/identical ✓/)).toBeInTheDocument();
      expect(screen.getByText(/consistent ✓/)).toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '3' } });
    fireEvent.change(sel, { target: { value: 'MIPI10' } });
    expect(screen.getByText(/identical ✓/)).toBeInTheDocument();
  });
  it('USB 2.0 recovers bytes with stuffing and DPLL; fails without both', () => {
    render(<UsbSim />);
    expect(screen.getByText(/✓ match/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Payload bytes/), { target: { value: 'FF FF FF FF' } });
    expect(screen.getByText(/✓ match/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Bit stuffing'));
    expect(screen.queryByText(/✓ match/)).toBeNull();
  });
  it('8b/10b tab decodes and detects a flipped bit', () => {
    render(<UsbSim />);
    fireEvent.click(screen.getByRole('tab', { name: /8b\/10b/ }));
    expect(screen.getAllByText(/K\.28\.5/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/✗/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Flip received bit/), { target: { value: '12' } });
    expect(screen.getAllByText(/✗/).length).toBeGreaterThan(0);
  });
  it('Pipeline steps and shows bottleneck presets', () => {
    render(<BandwidthPipeline />);
    fireEvent.click(screen.getByText('Link bottleneck'));
    fireEvent.click(screen.getByText('Step 100 ms'));
    expect(screen.getByText(/Link limited/)).toBeInTheDocument();
  });
});
