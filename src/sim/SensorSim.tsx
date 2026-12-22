import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Slider, Stat, ModelNote } from '../components/ui';
import { adcConvert, sensorModel } from '../lib/engineering';
import { meanStd, simulatePixel } from '../lib/sim/random';
import { sig } from '../lib/units';

const CYCLE_MS = 3200;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const h = () => setReduced(mq.matches);
    mq.addEventListener?.('change', h);
    return () => mq.removeEventListener?.('change', h);
  }, []);
  return reduced;
}

const STAGES = ['Photons', 'Photodiode', 'Charge', 'Voltage', 'Analog gain', 'ADC', 'Digital code'];

export default function SensorSim() {
  const [flux, setFlux] = useState(2000); // photons / pixel / ms
  const [expMs, setExpMs] = useState(5);
  const [qe, setQe] = useState(0.6);
  const [fwc, setFwc] = useState(10000);
  const [readNoise, setReadNoise] = useState(2.5);
  const [dark, setDark] = useState(10);
  const [gain, setGain] = useState(1);
  const [bits, setBits] = useState(12);
  const [cg, setCg] = useState(80); // µV/e-

  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(!reduced);
  const [phase, setPhase] = useState(reduced ? 0.999 : 0);
  const raf = useRef<number | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    const tick = (ts: number) => {
      if (last.current !== null) setPhase((p) => (p + (ts - last.current!) / CYCLE_MS) % 1);
      last.current = ts;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      last.current = null;
    };
  }, [playing]);

  const photons = flux * expMs;
  const m = useMemo(
    () => sensorModel({ photonsPerPixel: photons, qe, fullWellE: fwc, readNoiseE: readNoise, darkCurrentEps: dark, exposureS: expMs / 1000, analogGain: gain, adcBits: bits, conversionGainUvPerE: cg }),
    [photons, qe, fwc, readNoise, dark, expMs, gain, bits, cg],
  );
  // Full scale: full-well voltage at unity gain maps to the ADC reference.
  const vref = fwc * cg * 1e-6;
  const pixelVolts = m.electrons * cg * 1e-6;
  const ampVolts = pixelVolts * gain;
  const adc = adcConvert(ampVolts, vref, bits);
  const gainDnPerE = ((2 ** bits) / fwc) * gain;

  const samples = useMemo(
    () => simulatePixel({ meanSignalE: qe * photons + (dark * expMs) / 1000, readNoiseE: readNoise, fullWellE: fwc, maxDn: 2 ** bits - 1, gainDnPerE }, 2000, 12345),
    [qe, photons, dark, expMs, readNoise, fwc, bits, gainDnPerE],
  );
  const stats = meanStd(samples);
  const clippedFrac = samples.filter((s) => s >= 2 ** bits - 1).length / samples.length;

  const hist = useMemo(() => {
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    const nb = 40;
    const width = Math.max(1, (max - min + 1) / nb);
    const counts = new Array(nb).fill(0);
    for (const s of samples) counts[Math.min(nb - 1, Math.floor((s - min) / width))]++;
    return { min, max, counts, width };
  }, [samples]);
  const hMax = Math.max(...hist.counts);

  // animation state: 0..0.55 integration, 0.55..1 readout through stages
  const integ = Math.min(1, phase / 0.55);
  const readout = phase < 0.55 ? -1 : (phase - 0.55) / 0.45;
  const activeStage = phase < 0.55 ? (phase < 0.3 ? 0 : 1) : 2 + Math.min(4, Math.floor(readout * 5));
  const wellFill = (m.electrons / fwc) * (phase < 0.55 ? integ : 1);
  const nDots = Math.min(60, Math.max(3, Math.round(Math.log10(photons + 1) * 12)));

  const show = (label: string, value: string, active: boolean) => (
    <div className={`rounded-md border p-2 text-center transition-colors ${active ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50' : 'border-slate-200 dark:border-slate-800'}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mono text-sm">{value}</div>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card title="Controls">
        <div className="space-y-3">
          <Slider label="Photon flux" unit="ph/px/ms" min={1} max={1e6} log step={1} value={flux} onChange={setFlux} format={(v) => sig(v, 3)} />
          <Slider label="Exposure time" unit="ms" min={0.01} max={100} log step={0.01} value={expMs} onChange={setExpMs} format={(v) => sig(v, 3)} />
          <Slider label="Quantum efficiency" min={0.05} max={0.95} step={0.01} value={qe} onChange={setQe} format={(v) => `${Math.round(v * 100)} %`} />
          <Slider label="Full-well capacity" unit="e⁻" min={1000} max={100000} log step={100} value={fwc} onChange={setFwc} format={(v) => sig(v, 3)} />
          <Slider label="Read noise" unit="e⁻ rms" min={0} max={30} step={0.1} value={readNoise} onChange={setReadNoise} format={(v) => v.toFixed(1)} />
          <Slider label="Dark current" unit="e⁻/s" min={0} max={2000} step={1} value={dark} onChange={setDark} />
          <Slider label="Conversion gain" unit="µV/e⁻" min={5} max={200} step={1} value={cg} onChange={setCg} />
          <Slider label="Analog gain" unit="×" min={1} max={16} step={0.1} value={gain} onChange={setGain} format={(v) => v.toFixed(1)} />
          <Slider label="ADC resolution" unit="bit" min={8} max={16} step={1} value={bits} onChange={setBits} />
          <div className="flex gap-2">
            <button className="btn" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <button className="btn" onClick={() => setPhase(0)}>Restart cycle</button>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        <Card title="Signal chain (one pixel, one exposure)">
          <svg viewBox="0 0 700 170" className="mb-3 w-full text-slate-700 dark:text-slate-300" role="img" aria-label="Photons hitting a photodiode and filling the charge well">
            {/* light source */}
            <text x={20} y={20} className="svg-text" fontSize={12}>incoming photons ({sig(photons, 3)} per exposure)</text>
            {Array.from({ length: nDots }, (_, i) => {
              const offset = (i * 0.618034) % 1;
              const p = (integ * 3 + offset) % 1;
              const visible = phase < 0.55;
              const x = 40 + ((i * 97) % 220);
              const y = 30 + p * 90;
              const absorbed = (i * 0.37) % 1 < qe;
              return visible ? <circle key={i} cx={x} cy={y} r={3} className={absorbed ? 'fill-amber-400' : 'fill-slate-400/60'} /> : null;
            })}
            {/* microlens + photodiode */}
            <path d="M30 125 Q150 105 270 125" className="fill-sky-200/50 stroke-sky-500" />
            <rect x={30} y={125} width={240} height={30} rx={3} className="fill-slate-300 stroke-slate-500 dark:fill-slate-700" />
            <text x={150} y={145} textAnchor="middle" className="svg-text" fontSize={12}>photodiode (QE {Math.round(qe * 100)} %)</text>
            {/* well */}
            <text x={330} y={20} className="svg-text" fontSize={12}>charge well</text>
            <rect x={330} y={30} width={60} height={125} className="fill-none stroke-slate-500" />
            <rect x={331} y={30 + 125 * (1 - Math.min(1, wellFill))} width={58} height={125 * Math.min(1, wellFill)} className={m.saturated ? 'fill-red-500/70' : 'fill-sky-500/70'} />
            <text x={400} y={40} className="svg-text" fontSize={11}>FWC {sig(fwc, 3)} e⁻</text>
            <text x={400} y={150} className="svg-text" fontSize={11}>{sig(m.electrons * (phase < 0.55 ? integ : 1), 4)} e⁻</text>
            {/* readout arrow */}
            <path d="M480 95 L650 95" className="stroke-slate-400" strokeWidth={2} markerEnd="url(#arr)" />
            <defs>
              <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M0 0 L10 5 L0 10 z" className="fill-slate-400" />
              </marker>
            </defs>
            {readout >= 0 && <circle cx={480 + readout * 170} cy={95} r={6} className="fill-sky-500" />}
            <text x={565} y={85} textAnchor="middle" className="svg-text" fontSize={11}>{phase < 0.55 ? `integrating ${Math.round(integ * 100)} %` : 'readout → ADC'}</text>
          </svg>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
            {show(STAGES[0], `${sig(photons, 4)} ph`, activeStage === 0)}
            {show(STAGES[1], `${sig(qe * photons, 4)} e⁻ gen.`, activeStage === 1)}
            {show(STAGES[2], `${sig(m.electrons, 4)} e⁻`, activeStage === 2)}
            {show(STAGES[3], `${sig(pixelVolts * 1000, 4)} mV`, activeStage === 3)}
            {show(STAGES[4], `${sig(ampVolts * 1000, 4)} mV`, activeStage === 4)}
            {show(STAGES[5], `LSB ${sig((adc.lsbVolts * 1e6), 3)} µV`, activeStage === 5)}
            {show(STAGES[6], `${adc.code} DN`, activeStage === 6)}
          </div>
          <div className="mono mt-3 grid gap-1 text-xs sm:grid-cols-3">
            <div>dec: {adc.code}</div>
            <div className="break-all">bin: {adc.code.toString(2).padStart(bits, '0')}</div>
            <div>hex: 0x{adc.code.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0')}</div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="Signal electrons" value={`${sig(m.electrons, 4)} e⁻`} tone={m.saturated ? 'bad' : 'default'} hint={m.saturated ? 'saturated (full well)' : `${sig((m.electrons / fwc) * 100, 3)} % of FWC`} />
          <Stat label="Shot noise" value={`${sig(m.shotNoiseE, 3)} e⁻`} hint="√signal" />
          <Stat label="Total noise" value={`${sig(m.totalNoiseE, 3)} e⁻`} hint="√(shot² + read²)" />
          <Stat label="SNR (model)" value={`${sig(m.snr, 3)} (${sig(m.snrDb, 3)} dB)`} />
          <Stat label="Dynamic range" value={`${sig(m.dynamicRangeDb, 3)} dB`} hint="20·log₁₀(FWC/read noise)" />
          <Stat label="System gain K" value={`${sig(gainDnPerE, 3)} DN/e⁻`} />
          <Stat label="ADC clipping" value={adc.clipped === 'high' ? 'YES' : 'no'} tone={adc.clipped === 'high' ? 'bad' : 'good'} hint={`${sig(clippedFrac * 100, 3)} % of frames at max code`} />
          <Stat label="Monte-Carlo SNR" value={stats.std > 0 ? sig(stats.mean / stats.std, 3) : '∞'} hint="mean/std of 2000 frames" />
        </div>

        <Card title={`Monte-Carlo: DN of this pixel over 2000 frames (mean ${sig(stats.mean, 4)}, σ ${sig(stats.std, 3)} DN)`}>
          <svg viewBox="0 0 400 140" className="w-full text-slate-600 dark:text-slate-400" role="img" aria-label="Histogram of digital numbers">
            {hist.counts.map((c, i) => (
              <rect key={i} x={10 + i * 9.5} y={120 - (c / hMax) * 105} width={8.5} height={(c / hMax) * 105} className="fill-sky-500" />
            ))}
            <line x1={10} x2={390} y1={120} y2={120} className="stroke-slate-400" />
            <text x={10} y={135} className="svg-text" fontSize={10}>{hist.min} DN</text>
            <text x={390} y={135} textAnchor="end" className="svg-text" fontSize={10}>{hist.max} DN</text>
          </svg>
          <p className="mt-1 text-xs text-slate-500">Shot noise is a Poisson draw (Knuth for small means, normal approximation for large), read noise is Gaussian, and the result is clipped to the full well and the ADC range. A spike at the right edge means saturation.</p>
        </Card>

        <ModelNote>
          <p>This is the linear camera model of EMVA 1288 with one global system gain. It leaves out offset/black level, PRNU and DSNU (fixed-pattern noise), nonlinearity near saturation, dark-current temperature dependence (roughly doubling every 6–8 °C), ADC DNL/INL and column noise.</p>
          <p>Full scale is chosen so that the full well at unity gain maps to the ADC reference. Real cameras choose this mapping per mode, so check the datasheet's EMVA 1288 report.</p>
        </ModelNote>
      </div>
    </div>
  );
}
