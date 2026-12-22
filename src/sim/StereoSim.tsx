import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, Slider, Stat, ModelNote } from '../components/ui';
import { stereoDepth, stereoDepthError } from '../lib/engineering';
import { sig } from '../lib/units';

const W = 640;
const H = 460;
const CAM_Y = H - 50; // camera row (pixels)
const TOP = 30;

export default function StereoSim() {
  const [B, setB] = useState(50); // mm
  const [fpx, setFpx] = useState(800);
  const [pitch, setPitch] = useState(3);
  const [sensorPx, setSensorPx] = useState(1280);
  const [X, setX] = useState(40);
  const [Z, setZ] = useState(600);
  const [dd, setDd] = useState(0.1);
  const [zMax, setZMax] = useState(1500);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const xL = (fpx * (X + B / 2)) / Z;
  const xR = (fpx * (X - B / 2)) / Z;
  const d = xL - xR;
  const zCalc = stereoDepth(fpx, B, d);
  const dz = stereoDepthError(fpx, B, Z, dd);
  const zNear = dd < d ? stereoDepth(fpx, B, d + dd) : NaN;
  const zFar = dd < d ? stereoDepth(fpx, B, d - dd) : Infinity;
  const half = sensorPx / 2;
  const visible = Math.abs(xL) <= half && Math.abs(xR) <= half;
  const fmm = (fpx * pitch) / 1000;
  const halfFovDeg = (Math.atan(half / fpx) * 180) / Math.PI;

  // drawing scales: lateral and depth scaled independently (lateral exaggerated)
  const xSpan = Math.max(B * 1.5, Math.abs(X) * 2.4 + B, 40);
  const sxs = (W - 40) / xSpan;
  const szs = (CAM_Y - TOP) / zMax;
  const px = (x: number) => W / 2 + x * sxs;
  const pz = (z: number) => CAM_Y - z * szs;
  const imgPlaneDrawZ = zMax * 0.06; // virtual image plane drawn in front of cameras

  const camL = -B / 2;
  const camR = B / 2;
  const onRay = (cx: number, t: number) => ({ x: cx + (X - cx) * t, z: Z * t });
  const tPlane = imgPlaneDrawZ / Z;

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = pt.matrixTransform(ctm.inverse());
    const nx = (p.x - W / 2) / sxs;
    const nz = (CAM_Y - p.y) / szs;
    setX(Math.round(Math.max(-1000, Math.min(1000, nx))));
    setZ(Math.round(Math.max(30, Math.min(zMax, nz))));
  };

  const chart = useMemo(() => {
    const n = 60;
    const z0 = Math.max(20, zMax / 40);
    return Array.from({ length: n }, (_, i) => {
      const z = z0 + ((zMax - z0) * i) / (n - 1);
      return { z: Math.round(z), dz: Number(stereoDepthError(fpx, B, z, dd).toPrecision(4)) };
    });
  }, [fpx, B, dd, zMax]);

  const bandTop = Number.isFinite(zFar) ? Math.min(zFar, zMax * 1.2) : zMax * 1.2;
  const bandBot = Number.isFinite(zNear) ? zNear : Z;

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card title="Controls">
        <div className="space-y-3">
          <Slider label="Baseline B" unit="mm" min={5} max={300} step={1} value={B} onChange={setB} />
          <Slider label="Focal length f" unit="px" min={200} max={3000} step={10} value={fpx} onChange={setFpx} />
          <Slider label="Pixel pitch" unit="µm" min={1} max={10} step={0.1} value={pitch} onChange={setPitch} format={(v) => v.toFixed(1)} />
          <Slider label="Sensor width" unit="px" min={320} max={4096} step={16} value={sensorPx} onChange={setSensorPx} />
          <Slider label="Object X (lateral)" unit="mm" min={-500} max={500} step={1} value={X} onChange={setX} />
          <Slider label="Object Z (depth)" unit="mm" min={30} max={zMax} step={1} value={Math.min(Z, zMax)} onChange={setZ} />
          <Slider label="Disparity uncertainty Δd" unit="px" min={0.01} max={2} step={0.01} value={dd} onChange={setDd} format={(v) => v.toFixed(2)} />
          <Slider label="Plot range Z max" unit="mm" min={200} max={5000} step={50} value={zMax} onChange={(v) => { setZMax(v); if (Z > v) setZ(v); }} />
          <p className="text-xs text-slate-500">Tip: drag inside the diagram to move the object point.</p>
        </div>
      </Card>

      <div className="space-y-4">
        <Card title="Top view (lateral axis exaggerated relative to depth)">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="w-full touch-none select-none text-slate-700 dark:text-slate-300"
            role="img"
            aria-label="Stereo triangulation geometry; drag to move the object"
            onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); setFromPointer(e); }}
            onPointerMove={(e) => dragging.current && setFromPointer(e)}
            onPointerUp={() => (dragging.current = false)}
          >
            {/* depth grid */}
            {Array.from({ length: 5 }, (_, i) => (zMax * (i + 1)) / 5).map((z) => (
              <g key={z}>
                <line x1={20} x2={W - 20} y1={pz(z)} y2={pz(z)} className="stroke-slate-200 dark:stroke-slate-800" />
                <text x={W - 22} y={pz(z) - 3} textAnchor="end" className="svg-text" fontSize={10}>Z = {sig(z, 3)} mm</text>
              </g>
            ))}
            {/* FOV boundaries */}
            {[camL, camR].map((c) => [-1, 1].map((s) => (
              <line key={`${c}${s}`} x1={px(c)} y1={pz(0)} x2={px(c + s * Math.tan((halfFovDeg * Math.PI) / 180) * zMax)} y2={pz(zMax)} className="stroke-slate-300 dark:stroke-slate-700" strokeDasharray="4 4" />
            )))}
            {/* uncertainty band along depth */}
            {dd < d && (
              <line x1={px(X)} x2={px(X)} y1={pz(bandBot)} y2={pz(bandTop)} className="stroke-amber-400/70" strokeWidth={10} strokeLinecap="round" />
            )}
            {/* rays */}
            <line x1={px(camL)} y1={pz(0)} x2={px(X)} y2={pz(Z)} className="stroke-rose-500" strokeWidth={1.5} />
            <line x1={px(camR)} y1={pz(0)} x2={px(X)} y2={pz(Z)} className="stroke-sky-500" strokeWidth={1.5} />
            {/* optical axes */}
            {[camL, camR].map((c) => <line key={c} x1={px(c)} x2={px(c)} y1={pz(0)} y2={pz(zMax)} className="stroke-slate-400/60" strokeDasharray="2 4" />)}
            {/* virtual image planes */}
            {[camL, camR].map((c, i) => {
              const p = onRay(c, tPlane);
              return (
                <g key={c}>
                  <line x1={px(c) - 30} x2={px(c) + 30} y1={pz(imgPlaneDrawZ)} y2={pz(imgPlaneDrawZ)} className="stroke-slate-500" strokeWidth={2} />
                  <circle cx={px(p.x)} cy={pz(p.z)} r={4} className={i ? 'fill-sky-500' : 'fill-rose-500'} />
                </g>
              );
            })}
            {/* cameras */}
            {[camL, camR].map((c, i) => (
              <g key={c}>
                <rect x={px(c) - 14} y={pz(0)} width={28} height={18} rx={3} className="fill-slate-700 dark:fill-slate-300" />
                <text x={px(c)} y={pz(0) + 32} textAnchor="middle" className="svg-text" fontSize={12}>{i ? 'Right' : 'Left'}</text>
              </g>
            ))}
            <line x1={px(camL)} x2={px(camR)} y1={pz(0) + 40} y2={pz(0) + 40} className="stroke-slate-500" markerStart="url(#bArr)" markerEnd="url(#bArr)" />
            <defs>
              <marker id="bArr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" className="fill-slate-500" />
              </marker>
            </defs>
            <text x={W / 2} y={pz(0) + 36} textAnchor="middle" className="svg-text" fontSize={11}>B = {B} mm</text>
            {/* object */}
            <circle cx={px(X)} cy={pz(Z)} r={7} className={visible ? 'fill-emerald-500' : 'fill-red-500'} />
            <text x={px(X) + 10} y={pz(Z) - 8} className="svg-text" fontSize={12}>P({X}, {Z}) mm</text>
          </svg>
        </Card>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="x_L (from centre)" value={`${sig(xL, 4)} px`} />
          <Stat label="x_R (from centre)" value={`${sig(xR, 4)} px`} />
          <Stat label="Disparity d = x_L − x_R" value={`${sig(d, 4)} px`} hint={visible ? 'point visible in both images' : 'outside a camera FOV!'} tone={visible ? 'good' : 'bad'} />
          <Stat label="Z = f·B/d" value={`${sig(zCalc, 5)} mm`} />
          <Stat label="ΔZ first-order" value={`± ${sig(dz, 3)} mm`} hint="Z²·Δd/(f·B)" />
          <Stat label="Z range for d ± Δd" value={Number.isFinite(zFar) ? `${sig(zNear, 4)} … ${sig(zFar, 4)} mm` : 'unbounded'} hint="exact, asymmetric" tone={Number.isFinite(zFar) ? 'default' : 'bad'} />
          <Stat label="Depth step per 1 px" value={d > 1 ? `${sig(stereoDepth(fpx, B, d - 1) - zCalc, 3)} mm` : '—'} hint="integer-disparity quantization" />
          <Stat label="Focal length" value={`${sig(fmm, 3)} mm`} hint={`HFOV ${sig(2 * halfFovDeg, 3)}°`} />
        </div>

        <Card title="Depth uncertainty versus distance (first-order)">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 5, right: 20, bottom: 20, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.15} />
                <XAxis dataKey="z" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 11 }} label={{ value: 'Z (mm)', position: 'insideBottom', offset: -10, fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} label={{ value: 'ΔZ (mm)', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                <Tooltip formatter={(v) => [`${v} mm`, 'ΔZ']} labelFormatter={(l) => `Z = ${l} mm`} />
                <Line type="monotone" dataKey="dz" stroke="#0284c7" dot={false} strokeWidth={2} isAnimationActive={false} />
                {Z <= zMax && <ReferenceDot x={Z} y={Number(dz.toPrecision(4))} r={5} fill="#f59e0b" stroke="none" />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <ModelNote>
          <p>This models an ideal rectified pinhole stereo pair: parallel optical axes, the same focal length, no distortion, and principal points at the image centres. Real systems first rectify images using calibrated intrinsics and extrinsics.</p>
          <p>Δd stands for the combined subpixel matching error, which depends on texture, illumination, the matching algorithm and noise. Calibration error in f and B adds systematic depth error on top. Doubling the distance quadruples the error; doubling the baseline halves it, but makes occlusion worse and raises the minimum distance.</p>
        </ModelNote>
      </div>
    </div>
  );
}
