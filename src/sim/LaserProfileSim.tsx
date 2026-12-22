import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Slider, Select, Stat, ModelNote, Callout } from '../components/ui';
import { SHAPES, sampleProfiles, slotDetected, type ShapeId } from '../lib/sim/laser';
import { sig } from '../lib/units';

const SCAN_ANIM_MS = 4000;

function heightColor(z: number, zMax: number): string {
  const t = zMax > 0 ? Math.max(0, Math.min(1, z / zMax)) : 0;
  return `hsl(${Math.round(230 - 230 * t)} 85% 50%)`;
}

export default function LaserProfileSim() {
  const [shape, setShape] = useState<ShapeId>('slot');
  const [speed, setSpeed] = useState(2500);
  const [freq, setFreq] = useState(1000);
  const [scanLen, setScanLen] = useState(100);
  const [ppp, setPpp] = useState(81);
  const [progress, setProgress] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [yaw, setYaw] = useState(-0.7);
  const [pitch, setPitch] = useState(0.9);

  const profiles = useMemo(() => sampleProfiles(shape, speed, freq, scanLen, ppp), [shape, speed, freq, scanLen, ppp]);
  const pitchMm = speed / freq;
  const collected = Math.max(1, Math.round(profiles.length * progress));
  const current = profiles[Math.min(profiles.length - 1, collected - 1)];
  const zMax = useMemo(() => Math.max(1, ...profiles.map((p) => Math.max(...p.points.map((q) => q.z)))), [profiles]);
  const slotFound = shape === 'slot' ? slotDetected(profiles) : null;
  const truncated = Math.floor(scanLen / pitchMm) + 1 > profiles.length;

  // animation
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    let start: number | null = null;
    const startProgress = progress >= 1 ? 0 : progress;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const p = Math.min(1, startProgress + (ts - start) / SCAN_ANIM_MS);
      setProgress(p);
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // canvas point cloud
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setWidth(Math.max(260, Math.floor(e[0].contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const height = 360;

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const yc = scanLen / 2;
    const extent = Math.max(80, scanLen) * 0.75;
    const scale = Math.min(width, height) / (extent * 1.6);
    const project = (x: number, y: number, z: number) => {
      const xr = x * cy - (y - yc) * sy;
      const yr = x * sy + (y - yc) * cy;
      return [width / 2 + xr * scale, height / 2 + (yr * sp - z * cp) * scale] as const;
    };
    // conveyor outline
    ctx.strokeStyle = 'rgba(148,163,184,0.6)';
    ctx.beginPath();
    const corners = [[-40, 0], [40, 0], [40, scanLen], [-40, scanLen], [-40, 0]];
    corners.forEach(([x, y], i) => {
      const [px, py] = project(x, y, 0);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.stroke();
    // points
    const step = Math.max(1, Math.ceil((collected * ppp) / 120000));
    for (let i = 0; i < collected; i += step) {
      const p = profiles[i];
      for (const q of p.points) {
        const [px, py] = project(q.x, p.y, q.z);
        ctx.fillStyle = heightColor(q.z, zMax);
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
    // laser line at the current profile
    if (current) {
      ctx.strokeStyle = 'rgba(239,68,68,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      current.points.forEach((q, i) => {
        const [px, py] = project(q.x, current.y, q.z);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }, [profiles, collected, current, width, yaw, pitch, scanLen, ppp, zMax]);

  const drag = useRef<{ x: number; y: number } | null>(null);

  // X–Z profile SVG
  const PW = 400, PH = 160;
  const pxX = (x: number) => 20 + ((x + 40) / 80) * (PW - 40);
  const pxZ = (z: number) => PH - 20 - (z / (zMax * 1.15)) * (PH - 40);

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card title="Controls">
        <div className="space-y-3">
          <Select label="Object shape" value={shape} options={SHAPES} onChange={(v) => { setShape(v); setProgress(1); }} />
          <Slider label="Robot / conveyor speed" unit="mm/s" min={50} max={5000} step={50} value={speed} onChange={setSpeed} />
          <Slider label="Profile frequency" unit="Hz" min={100} max={50000} log step={10} value={freq} onChange={setFreq} format={(v) => sig(v, 3)} />
          <Slider label="Scan length" unit="mm" min={20} max={200} step={5} value={scanLen} onChange={setScanLen} />
          <Slider label="Points per profile (X resolution)" min={11} max={401} step={10} value={ppp} onChange={setPpp} />
          <Slider label="Scan progress" min={0} max={1} step={0.001} value={progress} onChange={(v) => { setPlaying(false); setProgress(v); }} format={(v) => `${Math.round(v * 100)} %`} />
          <div className="flex gap-2">
            <button className="btn" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>{playing ? 'Pause' : progress >= 1 ? 'Replay scan' : 'Play'}</button>
            <button className="btn" onClick={() => { setPlaying(false); setProgress(0); }}>Reset</button>
          </div>
          <Slider label="View yaw" min={-3.14} max={3.14} step={0.01} value={yaw} onChange={setYaw} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} />
          <Slider label="View tilt" min={0.05} max={1.5} step={0.01} value={pitch} onChange={setPitch} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} />
        </div>
      </Card>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="Profile pitch Δy = v/f" value={`${sig(pitchMm, 4)} mm`} hint={`${sig(pitchMm * 1000, 4)} µm`} />
          <Stat label="Profiles over scan" value={profiles.length.toLocaleString('en-US')} hint={truncated ? 'capped at 20 000 for display' : `${collected} collected`} tone={truncated ? 'warn' : 'default'} />
          <Stat label="Points" value={(collected * ppp).toLocaleString('en-US')} hint={`X spacing ${sig(80 / (ppp - 1), 3)} mm`} />
          <Stat label="Scan time" value={`${sig((scanLen / speed) * 1000, 4)} ms`} hint={`max exposure ${sig(1e6 / freq, 3)} µs/profile`} />
        </div>

        {shape === 'slot' && (
          <Callout kind={slotFound ? 'CALCULATED' : 'WARNING'}>
            <p>
              The object has a 1 mm wide slot. At a pitch of {sig(pitchMm, 3)} mm the slot is <strong>{slotFound ? 'captured by at least one profile' : 'missed entirely — no profile lands inside it'}</strong>.
              {!slotFound && ' Raise the profile frequency or lower the speed until the pitch is well below the feature width (≥ 2–3 samples across it).'}
            </p>
          </Callout>
        )}

        <Card title="3D point cloud (drag to orbit, coloured by height)">
          <div ref={wrapRef} className="w-full">
            <canvas
              ref={canvasRef}
              style={{ width: '100%', height }}
              className="cursor-grab touch-none rounded bg-slate-950"
              role="img"
              aria-label={`Point cloud of ${collected} laser profiles`}
              onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
                drag.current = { x: e.clientX, y: e.clientY };
                setYaw((y) => y + dx * 0.01);
                setPitch((p) => Math.max(0.05, Math.min(1.5, p + dy * 0.01)));
              }}
              onPointerUp={() => (drag.current = null)}
            />
          </div>
        </Card>

        <Card title={`Current X–Z profile at y = ${current ? sig(current.y, 4) : 0} mm`}>
          <svg viewBox={`0 0 ${PW} ${PH}`} className="w-full text-slate-700 dark:text-slate-300" role="img" aria-label="Current laser profile">
            <line x1={20} x2={PW - 20} y1={pxZ(0)} y2={pxZ(0)} className="stroke-slate-400" />
            {current && <polyline fill="none" className="stroke-red-500" strokeWidth={2} points={current.points.map((q) => `${pxX(q.x)},${pxZ(q.z)}`).join(' ')} />}
            {current?.points.map((q, i) => <circle key={i} cx={pxX(q.x)} cy={pxZ(q.z)} r={1.6} className="fill-red-600" />)}
            <text x={20} y={PH - 4} className="svg-text" fontSize={10}>X −40 mm</text>
            <text x={PW - 20} y={PH - 4} textAnchor="end" className="svg-text" fontSize={10}>X +40 mm</text>
            <text x={22} y={14} className="svg-text" fontSize={10}>Z max {sig(zMax, 3)} mm</text>
          </svg>
        </Card>

        <ModelNote>
          <p>Each profile is an ideal, noise-free sample of the surface at evenly spaced X positions. Real scanners add occlusion and shadowing (the camera can't see behind steps), speckle, problems on reflective or translucent surfaces, Z quantisation, and X spacing that varies with height.</p>
          <p><strong>Sampling pitch is not accuracy.</strong> Δy = v/f is only how far apart the profiles are. Measurement accuracy also depends on the sensor's Z repeatability and linearity, calibration, speed or encoder accuracy, vibration, and the robot's pose accuracy when the scanner is robot-mounted.</p>
        </ModelNote>
      </div>
    </div>
  );
}
