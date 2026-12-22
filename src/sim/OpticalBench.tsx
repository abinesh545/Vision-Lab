import { useMemo, useState, type ReactElement } from 'react';
import { Card, Slider, Stat, ModelNote, Toggle } from '../components/ui';
import { benchSolve, lineY } from '../lib/sim/optics';
import { sig } from '../lib/units';

const W = 1000;
const H = 420;
const PAD = 30;

export default function OpticalBench() {
  const [u, setU] = useState(100);
  const [f, setF] = useState(25);
  const [sensorX, setSensorX] = useState(34);
  const [sensorH, setSensorH] = useState(8.8);
  const [aperture, setAperture] = useState(10);
  const [objH, setObjH] = useState(10);
  const [pitch, setPitch] = useState(3.45);
  const [showPrincipal, setShowPrincipal] = useState(true);
  const [showMarginal, setShowMarginal] = useState(true);

  const r = useMemo(() => benchSolve(u, f, sensorX, aperture, objH), [u, f, sensorX, aperture, objH]);

  // world extents
  const vDraw = r.real && Number.isFinite(r.v) ? Math.min(r.v, 3 * Math.max(u, sensorX)) : 0;
  const xMin = -Math.max(u, f, r.real ? 0 : Math.min(-r.v, 3 * u)) * 1.08 - 5;
  const xMax = Math.max(sensorX, vDraw, f) * 1.1 + 5;
  const imgHClamped = Number.isFinite(r.imageHeight) ? Math.min(Math.abs(r.imageHeight), 4 * Math.max(objH, sensorH)) : 0;
  const yMax = Math.max(objH, aperture / 2, sensorH / 2, imgHClamped) * 1.25;
  const sx = (W - 2 * PAD) / (xMax - xMin);
  const sy = (H / 2 - 20) / yMax;
  const X = (x: number) => PAD + (x - xMin) * sx;
  const Y = (y: number) => H / 2 - y * sy;
  const clampX = (x: number) => Math.max(xMin, Math.min(xMax, x));

  const hi = r.imageHeight;
  const A2 = aperture / 2;
  const seg = (x1: number, y1: number, x2: number, y2: number, cls: string, dashed = false, key?: string) => (
    <line key={key} x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} className={cls} strokeWidth={1.5} strokeDasharray={dashed ? '5 4' : undefined} />
  );

  const rays: ReactElement[] = [];
  const end = xMax;
  if (showPrincipal) {
    // 1: parallel to axis, refracts through F'
    rays.push(seg(-u, objH, 0, objH, 'stroke-rose-500', false, 'r1a'));
    rays.push(seg(0, objH, end, lineY(0, objH, f, 0, end), 'stroke-rose-500', false, 'r1b'));
    // 2: through optical centre, undeviated
    rays.push(seg(-u, objH, end, lineY(-u, objH, 0, 0, end), 'stroke-emerald-500', false, 'r2'));
    // 3: through front focal point F, exits parallel
    if (Math.abs(u - f) > 1e-6) {
      const yl = lineY(-u, objH, -f, 0, 0);
      if (Math.abs(yl) < yMax * 3) {
        rays.push(seg(-u, objH, 0, yl, 'stroke-sky-500', false, 'r3a'));
        rays.push(seg(0, yl, end, yl, 'stroke-sky-500', false, 'r3b'));
      }
    }
    if (!r.real && Number.isFinite(r.v)) {
      // virtual image: back-extend refracted rays (dashed)
      rays.push(seg(0, objH, clampX(r.v), lineY(0, objH, f, 0, clampX(r.v)), 'stroke-rose-400', true, 'v1'));
      rays.push(seg(-u, objH, clampX(r.v), lineY(-u, objH, 0, 0, clampX(r.v)), 'stroke-emerald-400', true, 'v2'));
    }
  }
  if (showMarginal && r.real && Number.isFinite(r.v)) {
    // cone from the axial object point through the aperture edges to the axial image point
    for (const s of [1, -1]) {
      rays.push(seg(-u, 0, 0, s * A2, 'stroke-amber-500', false, `m${s}a`));
      rays.push(seg(0, s * A2, end, lineY(0, s * A2, r.v, 0, end), 'stroke-amber-500', false, `m${s}b`));
      // cone from object tip through edges to image tip
      rays.push(seg(-u, objH, 0, s * A2, 'stroke-violet-400', true, `t${s}a`));
      rays.push(seg(0, s * A2, end, lineY(0, s * A2, r.v, hi, end), 'stroke-violet-400', true, `t${s}b`));
    }
  }

  const blurHalf = r.real && Number.isFinite(r.coc) ? r.coc / 2 : 0;
  const cocPx = (r.coc * 1000) / pitch;
  const fits = r.real && Math.abs(hi) <= sensorH / 2;
  const inFocus = r.real && cocPx <= 1;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card title="Controls">
        <div className="space-y-3">
          <Slider label="Object distance u" unit="mm" min={5} max={500} step={1} value={u} onChange={setU} />
          <Slider label="Focal length f" unit="mm" min={4} max={100} step={0.5} value={f} onChange={setF} />
          <Slider label="Sensor position (from lens)" unit="mm" min={1} max={400} step={0.001} value={sensorX} onChange={setSensorX} format={(v) => v.toFixed(2)} />
          <Slider label="Sensor height" unit="mm" min={2} max={30} step={0.1} value={sensorH} onChange={setSensorH} format={(v) => v.toFixed(1)} />
          <Slider label="Aperture diameter A" unit="mm" min={0.5} max={40} step={0.5} value={aperture} onChange={setAperture} />
          <Slider label="Object height h" unit="mm" min={1} max={60} step={0.5} value={objH} onChange={setObjH} />
          <Slider label="Pixel pitch (for CoC in px)" unit="µm" min={1} max={10} step={0.05} value={pitch} onChange={setPitch} format={(v) => v.toFixed(2)} />
          <div className="flex flex-col gap-1">
            <Toggle label="Principal rays" checked={showPrincipal} onChange={setShowPrincipal} />
            <Toggle label="Marginal rays (aperture cone)" checked={showMarginal} onChange={setShowMarginal} />
          </div>
          <button className="btn w-full justify-center" disabled={!r.real || !Number.isFinite(r.v) || r.v > 400} onClick={() => setSensorX(Math.round(r.v * 1000) / 1000)}>
            Move sensor to focus (v = {Number.isFinite(r.v) ? sig(r.v, 4) : '∞'} mm)
          </button>
        </div>
      </Card>

      <div className="space-y-4">
        <Card title="Ray diagram (side view, vertical scale exaggerated)">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-slate-700 dark:text-slate-300" role="img" aria-label="Thin lens ray diagram">
            {/* axis */}
            <line x1={PAD} x2={W - PAD} y1={Y(0)} y2={Y(0)} className="stroke-slate-400" strokeDasharray="8 4" />
            <text x={W - PAD} y={Y(0) - 6} textAnchor="end" className="svg-text" fontSize={12}>optical axis</text>
            {/* lens + principal plane */}
            <ellipse cx={X(0)} cy={Y(0)} rx={8} ry={A2 * sy} className="fill-sky-200/60 stroke-sky-600 dark:fill-sky-900/50" />
            <line x1={X(0)} x2={X(0)} y1={Y(yMax)} y2={Y(-yMax)} className="stroke-sky-600/40" strokeDasharray="2 3" />
            <text x={X(0) + 4} y={18} className="svg-text" fontSize={11}>H = H′ (thin lens)</text>
            {/* focal points */}
            {[-f, f].map((x, i) => (
              <g key={x}>
                <circle cx={X(x)} cy={Y(0)} r={4} className="fill-slate-700 dark:fill-slate-200" />
                <text x={X(x)} y={Y(0) + 18} textAnchor="middle" className="svg-text" fontSize={12}>{i ? 'F′' : 'F'}</text>
              </g>
            ))}
            {rays}
            {/* object */}
            <line x1={X(-u)} x2={X(-u)} y1={Y(0)} y2={Y(objH)} className="stroke-slate-900 dark:stroke-white" strokeWidth={3} />
            <polygon points={`${X(-u) - 6},${Y(objH) + 8} ${X(-u) + 6},${Y(objH) + 8} ${X(-u)},${Y(objH)}`} className="fill-slate-900 dark:fill-white" />
            <text x={X(-u)} y={Y(0) + 18} textAnchor="middle" className="svg-text" fontSize={12}>object</text>
            {/* image (conjugate plane) */}
            {Number.isFinite(r.v) && Math.abs(r.v) < 3 * Math.max(u, sensorX) && (
              <g>
                <line x1={X(r.v)} x2={X(r.v)} y1={Y(yMax)} y2={Y(-yMax)} className="stroke-fuchsia-500/50" strokeDasharray="3 3" />
                <line x1={X(r.v)} x2={X(r.v)} y1={Y(0)} y2={Y(Math.max(-yMax * 2, Math.min(yMax * 2, hi)))} className={r.real ? 'stroke-fuchsia-600' : 'stroke-fuchsia-400'} strokeWidth={3} strokeDasharray={r.real ? undefined : '4 3'} />
                <text x={X(r.v)} y={Y(-yMax) + 14} textAnchor="middle" className="svg-text" fontSize={11}>{r.real ? 'image plane' : 'virtual image'}</text>
              </g>
            )}
            {/* sensor */}
            <rect x={X(sensorX) - 3} width={6} y={Y(sensorH / 2)} height={sensorH * sy} className={fits && inFocus ? 'fill-emerald-500' : 'fill-slate-500'} />
            <text x={X(sensorX)} y={Y(sensorH / 2) - 6} textAnchor="middle" className="svg-text" fontSize={11}>sensor</text>
            {/* blur spot */}
            {blurHalf > 0 && <line x1={X(sensorX) + 7} x2={X(sensorX) + 7} y1={Y(blurHalf)} y2={Y(-blurHalf)} className="stroke-red-600" strokeWidth={4} />}
          </svg>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span><span className="text-rose-500">━</span> parallel → F′</span>
            <span><span className="text-emerald-500">━</span> through centre</span>
            <span><span className="text-sky-500">━</span> through F → parallel</span>
            <span><span className="text-amber-500">━</span> axial aperture cone</span>
            <span><span className="text-red-600">▌</span> blur spot on sensor</span>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="Image distance v" value={Number.isFinite(r.v) ? `${sig(r.v, 4)} mm` : '∞'} hint={r.real ? 'real, inverted' : 'virtual, upright (u ≤ f)'} tone={r.real ? 'default' : 'warn'} />
          <Stat label="Magnification m" value={Number.isFinite(r.m) ? sig(r.m, 4) : '∞'} hint="m = −v/u" />
          <Stat label="Image height" value={Number.isFinite(hi) ? `${sig(hi, 4)} mm` : '—'} hint={fits ? 'fits on sensor' : 'exceeds sensor half-height'} tone={fits ? 'good' : 'bad'} />
          <Stat label="f-number N = f/A" value={`f/${sig(r.fNumber, 3)}`} />
          <Stat label="Defocus Δ = sensor − v" value={Number.isFinite(r.defocus) ? `${sig(r.defocus, 4)} mm` : '—'} />
          <Stat label="Circle of confusion" value={r.real ? `${sig(r.coc * 1000, 4)} µm` : '—'} hint="c = A·|Δ|/v" />
          <Stat label="CoC in pixels" value={r.real ? sig(cocPx, 3) : '—'} tone={inFocus ? 'good' : 'warn'} hint={inFocus ? '≤ 1 px: acceptably sharp' : '> 1 px: visible blur'} />
          <Stat label="Object FOV at u" value={r.real ? `${sig(sensorH / Math.abs(r.m), 4)} mm` : '—'} hint="sensor height / |m|" />
        </div>

        <ModelNote>
          <p>Paraxial thin-lens model: all refraction happens in a single plane, so the principal planes H and H′ coincide. Real multi-element lenses have separated principal planes, so the mechanical working distance is not u.</p>
          <p>No aberrations (spherical, chromatic, field curvature, distortion), vignetting or diffraction. The real blur spot is never smaller than about 2.44·λ·N. The circle of confusion uses similar triangles for an on-axis point.</p>
        </ModelNote>
      </div>
    </div>
  );
}
