import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import type { RGBA, Blob as BlobInfo } from '../lib/imageProcessing';
import { diffImage, histogram } from '../lib/imageProcessing';
import type { Step } from '../workers/pipeline';
import { Card, PageHeader, Tabs, Callout } from '../components/ui';
import { formatBytes, sig } from '../lib/units';
import { unpackLsbFirst, unpackMipiRaw12, unpackUnpacked16LE, toHex } from '../lib/pixelFormats';
import { demosaicBilinear, type BayerPattern } from '../lib/bayer';

/* ------------------------------ helpers ------------------------------ */

function drawTo(canvas: HTMLCanvasElement | null, img: RGBA | null) {
  if (!canvas || !img) return;
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
}

function makeSample(): RGBA {
  const w = 640, h = 480;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#30363d'); g.addColorStop(1, '#5b6570');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // machined parts
  ctx.fillStyle = '#d8dde3'; ctx.fillRect(60, 60, 200, 120);
  ctx.fillStyle = '#30363d'; ctx.beginPath(); ctx.arc(120, 120, 28, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(205, 120, 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8b04a'; ctx.beginPath(); ctx.arc(420, 140, 80, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#30363d'; ctx.beginPath(); ctx.arc(420, 140, 30, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(180, 350); ctx.rotate(0.35); ctx.fillStyle = '#c0392b'; ctx.fillRect(-90, -35, 180, 70); ctx.restore();
  ctx.fillStyle = '#2e86de'; ctx.beginPath(); ctx.moveTo(400, 300); ctx.lineTo(560, 300); ctx.lineTo(480, 430); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('LOT 4711-B', 70, 230);
  for (let i = 0; i < 10; i++) { ctx.fillStyle = i % 2 ? '#111' : '#eee'; ctx.fillRect(330 + i * 12, 40, 12, 40); }
  const id = ctx.getImageData(0, 0, w, h);
  // sensor-like noise (deterministic LCG)
  let s = 12345;
  for (let i = 0; i < id.data.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = ((s / 0x7fffffff) - 0.5) * 16;
    for (let k = 0; k < 3; k++) id.data[i + k] = Math.max(0, Math.min(255, id.data[i + k] + n));
  }
  return { width: w, height: h, data: id.data };
}

const OPS: { op: Step['op']; label: string; make: () => Step }[] = [
  { op: 'gray', label: 'Grayscale (BT.601)', make: () => ({ op: 'gray' }) },
  { op: 'channel', label: 'Extract channel', make: () => ({ op: 'channel', ch: 0 }) },
  { op: 'gaussian', label: 'Gaussian blur', make: () => ({ op: 'gaussian', sigma: 1.5 }) },
  { op: 'median', label: 'Median blur', make: () => ({ op: 'median', size: 3 }) },
  { op: 'threshold', label: 'Threshold (fixed)', make: () => ({ op: 'threshold', t: 128, invert: false }) },
  { op: 'otsu', label: 'Threshold (Otsu)', make: () => ({ op: 'otsu', invert: false }) },
  { op: 'adaptive', label: 'Adaptive threshold (mean)', make: () => ({ op: 'adaptive', block: 31, C: 5, invert: false }) },
  { op: 'sobel', label: 'Sobel gradient magnitude', make: () => ({ op: 'sobel' }) },
  { op: 'canny', label: 'Canny edges', make: () => ({ op: 'canny', low: 30, high: 80, sigma: 1.4 }) },
  { op: 'morph', label: 'Morphology', make: () => ({ op: 'morph', kind: 'open', size: 3, iterations: 1 }) },
  { op: 'contours', label: 'Contours / blobs (on binary)', make: () => ({ op: 'contours', minArea: 50 }) },
  { op: 'resize', label: 'Resize (bilinear)', make: () => ({ op: 'resize', scale: 0.5 }) },
];

function StepEditor({ step, onChange }: { step: Step; onChange: (s: Step) => void }) {
  const num = (label: string, key: string, min: number, max: number, stepv = 1) => (
    <label className="flex items-center gap-1 text-xs">
      {label}
      <input type="number" className="input w-20 py-0.5" min={min} max={max} step={stepv} value={(step as unknown as Record<string, number>)[key]} onChange={(e) => onChange({ ...step, [key]: Number(e.target.value) } as Step)} />
    </label>
  );
  const inv = 'invert' in step && (
    <label className="flex items-center gap-1 text-xs">
      <input type="checkbox" checked={step.invert} onChange={(e) => onChange({ ...step, invert: e.target.checked } as Step)} /> invert
    </label>
  );
  switch (step.op) {
    case 'channel':
      return (
        <select className="input w-24 py-0.5 text-xs" aria-label="Channel" value={step.ch} onChange={(e) => onChange({ ...step, ch: Number(e.target.value) as 0 | 1 | 2 })}>
          <option value={0}>Red</option><option value={1}>Green</option><option value={2}>Blue</option>
        </select>
      );
    case 'gaussian': return num('σ', 'sigma', 0.1, 20, 0.1);
    case 'median': return num('size', 'size', 3, 15, 2);
    case 'threshold': return <>{num('t', 't', 0, 255)}{inv}</>;
    case 'otsu': return <>{inv}</>;
    case 'adaptive': return <>{num('block', 'block', 3, 255, 2)}{num('C', 'C', -50, 50)}{inv}</>;
    case 'canny': return <>{num('low', 'low', 0, 1000)}{num('high', 'high', 0, 1000)}{num('σ', 'sigma', 0, 5, 0.1)}</>;
    case 'morph':
      return (
        <>
          <select className="input w-24 py-0.5 text-xs" aria-label="Morphology" value={step.kind} onChange={(e) => onChange({ ...step, kind: e.target.value as typeof step.kind })}>
            <option value="erode">erode</option><option value="dilate">dilate</option><option value="open">open</option><option value="close">close</option>
          </select>
          {num('size', 'size', 1, 31, 2)}{num('iter', 'iterations', 1, 10)}
        </>
      );
    case 'contours': return num('min area', 'minArea', 1, 1e7);
    case 'resize': return num('scale', 'scale', 0.05, 4, 0.05);
    case 'crop': return <span className="text-xs text-slate-500">x={Math.round(step.x)} y={Math.round(step.y)} {Math.round(step.w)}×{Math.round(step.h)}</span>;
    default: return null;
  }
}

/* ------------------------------ RAW decoder ------------------------------ */

const RAW_FORMATS = [
  { id: 'Mono8', label: 'Mono8' },
  { id: 'Mono12', label: 'Mono12 (16-bit LE container)' },
  { id: 'Mono12p', label: 'Mono12p (PFNC LSB-first packed)' },
  { id: 'MIPI12', label: 'MIPI CSI-2 RAW12' },
  { id: 'BayerRG8', label: 'BayerRG8 → bilinear RGB' },
] as const;
type RawFmt = (typeof RAW_FORMATS)[number]['id'];

function sampleRaw(fmt: RawFmt, w: number, h: number): string {
  const vals: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (fmt === 'BayerRG8') {
      const r = x < w / 2 ? 220 : 40, g = y < h / 2 ? 200 : 60, b = (x + y) % 2 ? 180 : 50;
      vals.push([r, g, g, b][(y & 1) * 2 + (x & 1)]);
    } else vals.push(fmt === 'Mono8' ? Math.round((x / (w - 1)) * 255) : Math.round(((x + y * w) / (w * h - 1)) * 4095));
  }
  let bytes: number[];
  if (fmt === 'Mono8' || fmt === 'BayerRG8') bytes = vals;
  else if (fmt === 'Mono12') bytes = vals.flatMap((v) => [v & 0xff, v >> 8]);
  else if (fmt === 'Mono12p') {
    bytes = [];
    for (let i = 0; i < vals.length; i += 2) { const a = vals[i], b = vals[i + 1] ?? 0; bytes.push(a & 0xff, ((a >> 8) & 0xf) | ((b & 0xf) << 4), b >> 4); }
  } else {
    bytes = [];
    for (let i = 0; i < vals.length; i += 2) { const a = vals[i], b = vals[i + 1] ?? 0; bytes.push(a >> 4, b >> 4, (a & 0xf) | ((b & 0xf) << 4)); }
  }
  return bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

function RawDecoder() {
  const [fmt, setFmt] = useState<RawFmt>('Mono12p');
  const [w, setW] = useState(8);
  const [h, setH] = useState(4);
  const [hex, setHex] = useState(() => sampleRaw('Mono12p', 8, 4));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const decoded = useMemo(() => {
    const tokens = hex.trim().split(/[\s,]+/).filter(Boolean);
    const bad = tokens.find((t) => !/^(0x)?[0-9a-fA-F]{1,2}$/.test(t));
    if (bad) return { error: `Invalid byte "${bad}"` };
    const bytes = Uint8Array.from(tokens.map((t) => parseInt(t.replace(/^0x/, ''), 16)));
    const n = w * h;
    const need = fmt === 'Mono8' || fmt === 'BayerRG8' ? n : fmt === 'Mono12' ? n * 2 : Math.ceil((n * 12) / 8);
    if (bytes.length < need) return { error: `Need ${need} bytes for ${w}×${h} ${fmt}, got ${bytes.length}.` };
    let vals: number[];
    if (fmt === 'Mono8' || fmt === 'BayerRG8') vals = Array.from(bytes.slice(0, n));
    else if (fmt === 'Mono12') vals = unpackUnpacked16LE(bytes.slice(0, n * 2));
    else if (fmt === 'Mono12p') vals = unpackLsbFirst(bytes, 12, n);
    else vals = unpackMipiRaw12(bytes).slice(0, n);
    const max = fmt === 'Mono8' || fmt === 'BayerRG8' ? 255 : 4095;
    const rgba = new Uint8ClampedArray(n * 4);
    if (fmt === 'BayerRG8') {
      const rgb = demosaicBilinear(vals, w, h, 'RGGB' as BayerPattern);
      for (let i = 0; i < n; i++) { rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 255; }
    } else for (let i = 0; i < n; i++) { const v = Math.round((vals[i] / max) * 255); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255; }
    return { vals, img: { width: w, height: h, data: rgba }, used: need, total: bytes.length, max };
  }, [hex, fmt, w, h]);
  useEffect(() => { if ('img' in decoded && decoded.img) drawTo(canvasRef.current, decoded.img); }, [decoded]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Raw pixel buffer (editable hex)">
        <div className="mb-2 grid grid-cols-3 gap-2">
          <label className="text-xs">Format<select className="input" value={fmt} onChange={(e) => { const f = e.target.value as RawFmt; setFmt(f); setHex(sampleRaw(f, w, h)); }}>{RAW_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
          <label className="text-xs">Width<input type="number" min={1} max={64} className="input" value={w} onChange={(e) => setW(Math.max(1, Math.min(64, Number(e.target.value) || 1)))} /></label>
          <label className="text-xs">Height<input type="number" min={1} max={64} className="input" value={h} onChange={(e) => setH(Math.max(1, Math.min(64, Number(e.target.value) || 1)))} /></label>
        </div>
        <textarea className="input mono h-48 text-xs" aria-label="Hex bytes" value={hex} onChange={(e) => setHex(e.target.value)} spellCheck={false} />
        <button className="btn mt-2" onClick={() => setHex(sampleRaw(fmt, w, h))}>Generate sample buffer</button>
        <p className="mt-2 text-xs text-slate-500">Edit any byte and the decoded image updates. Packed layouts follow GenICam PFNC (LSB-first) and MIPI CSI-2 RAW12; vendor-specific RAW layouts can differ — check the camera's documentation.</p>
      </Card>
      <Card title="Decoded image">
        {'error' in decoded ? (
          <p role="alert" className="text-sm text-red-600">{decoded.error}</p>
        ) : (
          <>
            <canvas ref={canvasRef} className="w-full max-w-md border border-slate-300 dark:border-slate-700" style={{ imageRendering: 'pixelated' }} aria-label="Decoded raw image" />
            <p className="mt-2 text-xs text-slate-500">Used {decoded.used} of {decoded.total} bytes. Values 0…{decoded.max}.</p>
            <div className="mono mt-2 max-h-40 overflow-auto text-[11px]">
              {Array.from({ length: h }, (_, y) => (
                <div key={y}>{decoded.vals!.slice(y * w, y * w + w).map((v) => String(v).padStart(4, ' ')).join(' ')}</div>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">First pixel: {decoded.vals![0]} = {toHex(decoded.vals![0], 3)}</p>
          </>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------ main page ------------------------------ */

interface Source { img: RGBA; name: string; fileBytes: number | null; type: string }

export default function Playground() {
  const [tab, setTab] = useState<'process' | 'compress' | 'raw'>('process');
  const [src, setSrc] = useState<Source | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [out, setOut] = useState<{ img: RGBA; log: string[]; blobs?: BlobInfo[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<'side' | 'processed' | 'original'>('side');
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [roiMode, setRoiMode] = useState(false);
  const [roi, setRoi] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [addOp, setAddOp] = useState<Step['op']>('gaussian');
  const origRef = useRef<HTMLCanvasElement>(null);
  const procRef = useRef<HTMLCanvasElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    try {
      // Module workers cannot load from file:// — fall back to the main thread there.
      workerRef.current = import.meta.env.VITE_STANDALONE || location.protocol === 'file:' ? null : new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      workerRef.current = null;
    }
    return () => workerRef.current?.terminate();
  }, []);

  const load = useCallback(async (file: File) => {
    setErr(null);
    try {
      const bmp = await createImageBitmap(file);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const id = ctx.getImageData(0, 0, bmp.width, bmp.height);
      setSrc({ img: { width: id.width, height: id.height, data: id.data }, name: file.name, fileBytes: file.size, type: file.type || 'unknown' });
      setSteps([]);
    } catch (e) {
      setErr(`Could not decode "${file.name}": ${(e as Error).message}. Browsers decode PNG, JPEG, WebP, GIF, BMP (and AVIF in most). TIFF and camera RAW are not supported natively.`);
    }
  }, []);

  useEffect(() => {
    if (!src) return;
    const id = ++reqId.current;
    setBusy(true);
    const t = setTimeout(async () => {
      const w = workerRef.current;
      if (w) {
        w.onmessage = (e) => {
          if (e.data.id !== reqId.current) return;
          setBusy(false);
          if (e.data.ok) setOut({ img: { width: e.data.width, height: e.data.height, data: e.data.data }, log: e.data.log, blobs: e.data.blobs });
          else setErr(e.data.error);
        };
        w.postMessage({ id, width: src.img.width, height: src.img.height, data: new Uint8ClampedArray(src.img.data), steps });
      } else {
        const { runPipeline } = await import('../workers/pipeline');
        const r = runPipeline(src.img, steps);
        if (id === reqId.current) { setOut({ img: r.image, log: r.log, blobs: r.blobs }); setBusy(false); }
      }
    }, 150);
    return () => clearTimeout(t);
  }, [src, steps]);

  useEffect(() => drawTo(origRef.current, src?.img ?? null), [src, view, tab]);
  useEffect(() => {
    drawTo(procRef.current, out?.img ?? null);
    const c = procRef.current;
    if (c && out?.blobs && steps[steps.length - 1]?.op === 'contours') {
      const ctx = c.getContext('2d')!;
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = Math.max(1, out.img.width / 400); ctx.font = `${Math.max(10, out.img.width / 50)}px sans-serif`; ctx.fillStyle = '#38bdf8';
      out.blobs.slice(0, 50).forEach((b, i) => { ctx.strokeRect(b.bbox.x, b.bbox.y, b.bbox.w, b.bbox.h); ctx.fillText(String(i + 1), b.bbox.x + 2, b.bbox.y + 12); });
    }
  }, [out, view, tab, steps]);

  const hist = useMemo(() => {
    if (!out) return [];
    const h = histogram(out.img);
    return h.l.map((v, i) => ({ v: i, L: v, R: h.r[i], G: h.g[i], B: h.b[i] }));
  }, [out]);

  const pixelAt = (img: RGBA | undefined | null, x: number, y: number) => {
    if (!img || x < 0 || y < 0 || x >= img.width || y >= img.height) return null;
    const i = (y * img.width + x) * 4;
    return [img.data[i], img.data[i + 1], img.data[i + 2]];
  };

  const canvasCoords = (e: React.MouseEvent<HTMLCanvasElement>, img: RGBA) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.floor(((e.clientX - r.left) / r.width) * img.width), y: Math.floor(((e.clientY - r.top) / r.height) * img.height) };
  };

  const mp = src ? (src.img.width * src.img.height) / 1e6 : 0;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Image processing playground" subtitle="Load your own image — it never leaves this browser. Every operation runs real algorithms (TypeScript implementations in a Web Worker); nothing is simulated or faked." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'process', label: 'Processing pipeline' }, { value: 'compress', label: 'Compression lab' }, { value: 'raw', label: 'RAW buffer decoder' }]} />
      {tab === 'raw' ? (
        <RawDecoder />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label className="btn-primary cursor-pointer">
              <Upload size={15} /> Open image…
              <input type="file" accept="image/*" className="hidden" data-testid="file-input" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
            </label>
            <button className="btn" onClick={() => { setSrc({ img: makeSample(), name: 'synthetic-sample.png', fileBytes: null, type: 'generated' }); setSteps([]); }}>Use sample image</button>
            <span className="text-xs text-slate-500">…or drop a file anywhere on this panel.</span>
          </div>
          {err && <p role="alert" className="mb-3 rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{err}</p>}
          {!src ? (
            <div className="card flex h-64 items-center justify-center border-dashed text-slate-500" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); }}>
              Drop an image here, open a file, or use the sample image.
            </div>
          ) : tab === 'compress' ? (
            <CompressionLab src={src} processed={out?.img ?? src.img} />
          ) : (
            <div className="grid gap-4 xl:grid-cols-[320px_1fr]" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); }}>
              <div className="space-y-4">
                <Card title="Image information">
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm" data-testid="image-info">
                    <dt className="text-slate-500">File</dt><dd className="truncate">{src.name}</dd>
                    <dt className="text-slate-500">Type</dt><dd>{src.type}</dd>
                    <dt className="text-slate-500">Dimensions</dt><dd className="mono">{src.img.width} × {src.img.height}</dd>
                    <dt className="text-slate-500">Megapixels</dt><dd className="mono">{sig(mp, 4)} MP</dd>
                    <dt className="text-slate-500">File size</dt><dd className="mono">{src.fileBytes !== null ? `${formatBytes(src.fileBytes)} (${src.fileBytes.toLocaleString()} B)` : '—'}</dd>
                    <dt className="text-slate-500">File KB/MP</dt><dd className="mono">{src.fileBytes !== null ? sig(src.fileBytes / 1000 / mp, 4) : '—'}</dd>
                    <dt className="text-slate-500">Buffer Mono8</dt><dd className="mono">{formatBytes(src.img.width * src.img.height)}</dd>
                    <dt className="text-slate-500">Buffer RGB24</dt><dd className="mono">{formatBytes(src.img.width * src.img.height * 3)}</dd>
                    <dt className="text-slate-500">Canvas RGBA</dt><dd className="mono">{formatBytes(src.img.data.length)}</dd>
                    {src.fileBytes !== null && <><dt className="text-slate-500">Ratio vs RGB24</dt><dd className="mono">{sig((src.img.width * src.img.height * 3) / src.fileBytes, 4)} : 1</dd></>}
                  </dl>
                </Card>
                <Card title="Processing pipeline">
                  <div className="mb-2 flex gap-1">
                    <select className="input text-xs" aria-label="Operation to add" value={addOp} onChange={(e) => setAddOp(e.target.value as Step['op'])}>
                      {OPS.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
                    </select>
                    <button className="btn px-2" aria-label="Add operation" onClick={() => setSteps((s) => [...s, OPS.find((o) => o.op === addOp)!.make()])}><Plus size={15} /></button>
                  </div>
                  {steps.length === 0 && <p className="text-xs text-slate-500">No steps — the processed view equals the original. Typical chain: Grayscale → Gaussian → Otsu → Morphology open → Contours.</p>}
                  <ol className="space-y-2">
                    {steps.map((s, i) => (
                      <li key={i} className="rounded border border-slate-200 p-2 dark:border-slate-800">
                        <div className="mb-1 flex items-center justify-between text-xs font-medium">
                          <span>{i + 1}. {OPS.find((o) => o.op === s.op)?.label ?? s.op}</span>
                          <button aria-label={`Remove step ${i + 1}`} className="text-slate-400 hover:text-red-600" onClick={() => setSteps((st) => st.filter((_, j) => j !== i))}><Trash2 size={13} /></button>
                        </div>
                        <div className="flex flex-wrap gap-2"><StepEditor step={s} onChange={(n) => setSteps((st) => st.map((x, j) => (j === i ? n : x)))} /></div>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className={`btn px-2 py-1 text-xs ${roiMode ? 'border-sky-500 text-sky-700' : ''}`} aria-pressed={roiMode} onClick={() => setRoiMode((r) => !r)}>Crop ROI: drag on original</button>
                    {steps.length > 0 && <button className="btn px-2 py-1 text-xs" onClick={() => setSteps([])}>Clear</button>}
                  </div>
                  {busy && <p className="mt-2 text-xs text-sky-600" role="status">Processing…</p>}
                  {out && <pre className="mono mt-2 max-h-32 overflow-auto rounded bg-slate-50 p-2 text-[10px] dark:bg-slate-800">{out.log.join('\n') || 'identity'}</pre>}
                </Card>
              </div>
              <div className="min-w-0 space-y-4">
                <Card
                  title="Viewer"
                  actions={
                    <div className="flex gap-1">
                      {(['side', 'original', 'processed'] as const).map((v) => <button key={v} className={`btn px-2 py-1 text-xs ${view === v ? 'border-sky-500 text-sky-700 dark:text-sky-400' : ''}`} onClick={() => setView(v)}>{v === 'side' ? 'Compare' : v}</button>)}
                      {out && <button className="btn px-2 py-1 text-xs" onClick={() => procRef.current?.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'processed.png'; a.click(); }, 'image/png')}><Download size={13} /> PNG</button>}
                    </div>
                  }
                >
                  <div className={`grid gap-2 ${view === 'side' ? 'md:grid-cols-2' : ''}`}>
                    {view !== 'processed' && (
                      <figure className="relative">
                        <figcaption className="mb-1 text-xs text-slate-500">Original</figcaption>
                        <canvas
                          ref={origRef}
                          className={`w-full border border-slate-200 dark:border-slate-800 ${roiMode ? 'cursor-crosshair' : 'cursor-default'}`}
                          style={{ imageRendering: 'auto' }}
                          onMouseMove={(e) => { const p = canvasCoords(e, src.img); setHover(p); if (roiMode && roi && e.buttons === 1) setRoi({ ...roi, x1: p.x, y1: p.y }); }}
                          onMouseLeave={() => setHover(null)}
                          onMouseDown={(e) => { if (roiMode) { const p = canvasCoords(e, src.img); setRoi({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); } }}
                          onMouseUp={() => {
                            if (roiMode && roi) {
                              const x = Math.min(roi.x0, roi.x1), y = Math.min(roi.y0, roi.y1), w = Math.abs(roi.x1 - roi.x0), h = Math.abs(roi.y1 - roi.y0);
                              if (w > 2 && h > 2) setSteps((s) => [{ op: 'crop', x, y, w, h }, ...s.filter((st) => st.op !== 'crop')]);
                              setRoi(null); setRoiMode(false);
                            }
                          }}
                        />
                        {roi && (
                          <div className="pointer-events-none absolute border-2 border-sky-500 bg-sky-500/10" style={{ left: `${(Math.min(roi.x0, roi.x1) / src.img.width) * 100}%`, top: `calc(1.25rem + ${(Math.min(roi.y0, roi.y1) / src.img.height) * 100}%)`, width: `${(Math.abs(roi.x1 - roi.x0) / src.img.width) * 100}%`, height: `${(Math.abs(roi.y1 - roi.y0) / src.img.height) * 100}%` }} />
                        )}
                      </figure>
                    )}
                    {view !== 'original' && (
                      <figure>
                        <figcaption className="mb-1 text-xs text-slate-500">Processed {out && `(${out.img.width}×${out.img.height})`}</figcaption>
                        <canvas ref={procRef} className="w-full border border-slate-200 dark:border-slate-800" onMouseMove={(e) => out && setHover(canvasCoords(e, out.img))} onMouseLeave={() => setHover(null)} />
                      </figure>
                    )}
                  </div>
                  <div className="mono mt-2 min-h-[1.25rem] text-xs text-slate-600 dark:text-slate-400" aria-live="polite">
                    {hover ? `x=${hover.x} y=${hover.y}  original RGB=${pixelAt(src.img, hover.x, hover.y)?.join(',') ?? '—'}  processed RGB=${pixelAt(out?.img, hover.x, hover.y)?.join(',') ?? '—'}` : 'Hover over an image to inspect pixel values.'}
                  </div>
                </Card>
                <Card title="Histogram (processed image)">
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={hist} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" />
                        <XAxis dataKey="v" tick={{ fontSize: 10 }} ticks={[0, 64, 128, 192, 255]} />
                        <YAxis tick={{ fontSize: 10 }} width={48} />
                        <Tooltip contentStyle={{ fontSize: 11 }} />
                        <Area type="step" dataKey="R" stroke="#ef4444" fill="#ef444422" isAnimationActive={false} />
                        <Area type="step" dataKey="G" stroke="#22c55e" fill="#22c55e22" isAnimationActive={false} />
                        <Area type="step" dataKey="B" stroke="#3b82f6" fill="#3b82f622" isAnimationActive={false} />
                        <Area type="step" dataKey="L" stroke="#64748b" fill="none" isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                {out?.blobs && (
                  <Card title={`Blob analysis (${out.blobs.length})`}>
                    <div className="max-h-60 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead><tr className="text-slate-500"><th>#</th><th>Area px</th><th>Centroid</th><th>BBox</th><th>Perimeter px</th></tr></thead>
                        <tbody>{out.blobs.slice(0, 200).map((b, i) => <tr key={b.label} className="mono border-t border-slate-100 dark:border-slate-800"><td>{i + 1}</td><td>{b.area}</td><td>{b.centroid.x.toFixed(1)}, {b.centroid.y.toFixed(1)}</td><td>{b.bbox.x},{b.bbox.y} {b.bbox.w}×{b.bbox.h}</td><td>{b.perimeterPixels}</td></tr>)}</tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------ compression lab ------------------------------ */

function CompressionLab({ src, processed }: { src: Source; processed: RGBA }) {
  const [fmt, setFmt] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [q, setQ] = useState(0.75);
  const [gain, setGain] = useState(8);
  const [res, setRes] = useState<{ bytes: number; blob: Blob; decoded: RGBA; diff: ReturnType<typeof diffImage>; actualType: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const encRef = useRef<HTMLCanvasElement>(null);
  const diffRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    const c = document.createElement('canvas');
    drawTo(c, processed);
    c.toBlob(
      async (b) => {
        if (!b || cancelled) return;
        const bmp = await createImageBitmap(b);
        const d = document.createElement('canvas');
        d.width = bmp.width; d.height = bmp.height;
        const ctx = d.getContext('2d')!;
        ctx.drawImage(bmp, 0, 0);
        const id = ctx.getImageData(0, 0, bmp.width, bmp.height);
        const decoded = { width: id.width, height: id.height, data: id.data };
        if (cancelled) return;
        setRes({ bytes: b.size, blob: b, decoded, diff: diffImage(processed, decoded, gain), actualType: b.type });
        setBusy(false);
      },
      fmt,
      q,
    );
    return () => { cancelled = true; };
  }, [processed, fmt, q, gain]);
  useEffect(() => { drawTo(encRef.current, res?.decoded ?? null); drawTo(diffRef.current, res?.diff.image ?? null); }, [res]);
  const px = processed.width * processed.height;
  return (
    <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
      <Card title="Encoder settings">
        <div className="space-y-3">
          <label className="block text-xs">Format<select className="input" value={fmt} onChange={(e) => setFmt(e.target.value as typeof fmt)}><option value="image/jpeg">JPEG (lossy)</option><option value="image/png">PNG (lossless)</option><option value="image/webp">WebP (lossy)</option></select></label>
          {fmt !== 'image/png' && <label className="block text-xs">Quality: {q.toFixed(2)}<input type="range" min={0.05} max={1} step={0.01} value={q} onChange={(e) => setQ(Number(e.target.value))} className="w-full accent-sky-600" /></label>}
          <label className="block text-xs">Difference gain: ×{gain}<input type="range" min={1} max={50} value={gain} onChange={(e) => setGain(Number(e.target.value))} className="w-full accent-sky-600" /></label>
          {busy && <p className="text-xs text-sky-600" role="status">Encoding…</p>}
          {res && (
            <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm" data-testid="compression-results">
              <dt className="text-slate-500">Encoded as</dt><dd>{res.actualType}</dd>
              <dt className="text-slate-500">Size</dt><dd className="mono">{formatBytes(res.bytes)}</dd>
              <dt className="text-slate-500">Uncompressed RGB24</dt><dd className="mono">{formatBytes(px * 3)}</dd>
              <dt className="text-slate-500">Compression ratio</dt><dd className="mono">{sig((px * 3) / res.bytes, 4)} : 1</dd>
              <dt className="text-slate-500">Saving</dt><dd className="mono">{sig((1 - res.bytes / (px * 3)) * 100, 4)} %</dd>
              <dt className="text-slate-500">KB/MP (1000 B)</dt><dd className="mono">{sig(res.bytes / 1000 / (px / 1e6), 4)}</dd>
              <dt className="text-slate-500">Bits per pixel</dt><dd className="mono">{sig((res.bytes * 8) / px, 4)}</dd>
              <dt className="text-slate-500">PSNR</dt><dd className="mono">{Number.isFinite(res.diff.psnr) ? `${res.diff.psnr.toFixed(2)} dB` : '∞ (lossless)'}</dd>
              <dt className="text-slate-500">Mean abs. error</dt><dd className="mono">{res.diff.mae.toFixed(3)} DN</dd>
            </dl>
          )}
          {res && <button className="btn" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(res.blob); a.download = `converted.${fmt.split('/')[1]}`; a.click(); }}><Download size={14} /> Download {fmt.split('/')[1].toUpperCase()}</button>}
          {res && res.actualType !== fmt && <p className="text-xs text-amber-600">This browser could not encode {fmt}; it produced {res.actualType} instead.</p>}
        </div>
      </Card>
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Decoded result"><canvas ref={encRef} className="w-full border border-slate-200 dark:border-slate-800" /></Card>
          <Card title={`|difference| × ${gain} (compression artifacts)`}><canvas ref={diffRef} className="w-full border border-slate-200 bg-black dark:border-slate-800" /></Card>
        </div>
        <Callout kind="PRINCIPLE">
          <p>Sizes above are the actual bytes produced by this browser's encoder for this image ({src.name}); a different encoder (libjpeg-turbo, mozjpeg, camera hardware) will give different sizes at the same nominal "quality". JPEG artifacts concentrate at 8×8 block boundaries and around edges; lossy formats are generally unsuitable for metrology images.</p>
        </Callout>
      </div>
    </div>
  );
}
