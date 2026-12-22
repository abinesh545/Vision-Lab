import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import OpticalBench from '../../src/sim/OpticalBench';
import SensorSim from '../../src/sim/SensorSim';
import StereoSim from '../../src/sim/StereoSim';
import LaserProfileSim from '../../src/sim/LaserProfileSim';

HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
if (!('ResizeObserver' in globalThis)) (globalThis as Record<string, unknown>).ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };

describe('simulator smoke tests', () => {
  it('optical bench reacts to sensor-to-focus button', () => {
    render(<OpticalBench />);
    const btn = screen.getByRole('button', { name: /Move sensor to focus/ });
    fireEvent.click(btn);
    expect(screen.getByText(/acceptably sharp/)).toBeInTheDocument();
  });
  it('sensor sim renders codes', () => {
    render(<SensorSim />);
    expect(screen.getAllByText(/DN/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Pause|Play/ }));
  });
  it('stereo sim renders depth', () => {
    render(<StereoSim />);
    expect(screen.getByText('Z = f·B/d')).toBeInTheDocument();
  });
  it('laser sim reports missed slot at 1 kHz', () => {
    render(<LaserProfileSim />);
    expect(screen.getByText(/missed entirely/)).toBeInTheDocument();
  });
});
