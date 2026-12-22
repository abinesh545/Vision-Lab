import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Card, Select, Stat, ModelNote, Callout } from '../components/ui';
import { mosaic, demosaicNearest, demosaicBilinear, bilinearExplain, rgbToGray, mae, cfaColor, type BayerPattern, type Channel } from '../lib/bayer';
import { toBin, toHex } from '../lib/pixelFormats';

type Scene = 'bars' | 'edge' | 'stripes' | 'gradient' | 'checker' | 'circle';

const SCENES: { value: Scene; label: string }[] = [
  { value: 'bars', label: 'Colour bars' },
  { value: 'edge', label: 'Vertical B/W edge' },
  { value: 'stripes', label: 'Diagonal stripes (aliasing)' },
  { value: 'gradient', label: 'Smooth colour gradient' },
  { value: 'checker', label: '1-pixel checkerboard (worst case)' },
  { value: 'circle', label: 'Red disc on blue' },
];

/** Scene colour in [0,1]³ at pixel centre. */
function sceneColor(scene: Scene, x: number, y: number, n: number): [number, number, number] {
  switch (scene) {
    case 'bars': {
      const bars: [number, number, number][] = [[1, 1, 1], [1, 1, 0], [0, 1, 1], [0, 1, 0], [1, 0, 1], [1, 0, 0], [0, 0, 1], [0.1, 0.1, 0.1]];
      return bars[Math.min(7, Math.floor((x / n) * 8))];
    }
    case 'edge':
      return x < n / 2 ? [0.08, 0.08, 0.08] : [0.92, 0.92, 0.92];
    case 'stripes': {
      const v = Math.floor((x + y) / 2) % 2 ? 0.9 : 0.1;
      return [v, v, v];
    }
    case 'gradient':
      return [x / (n - 1), y / (n - 1), 1 - x / (n - 1)];
    case 'checker': {
      const v = (x + y) % 2 ? 0.9 : 0.1;
      return [v, v, v];
    }
    case 'circle': {
      const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2);
      return d < n / 3 ? [0.9, 0.15, 0.1] : [0.1, 0.25, 0.8];
    }
  }
}

const FILTER_BG: Record<Channel, string> = { R: '220,38,38', G: '22,163,74', B: '37,99,235' };

function useCanvas(rgb: ArrayLike<number> | null, w: number, h: number, max: number, mode: 'rgb' | 'gray' | 'cfa', pattern: BayerPattern) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !rgb) return;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      let r: number, g: number, b: number;
      if (mode === 'rgb') {
        r = rgb[i * 3]; g = rgb[i * 3 + 1]; b = rgb[i * 3 + 2];
      } else if (mode === 'gray') {
        r = g = b = rgb[i];
      } else {
        const v = rgb[i];
        const ch = cfaColor(pattern, i % w, Math.floor(i / w));
        r = ch === 'R' ? v : 0; g = ch === 'G' ? v : 0; b = ch === 'B' ? v : 0;
      }
      img.data[i * 4] = (r / max) * 255;
      img.data[i * 4 + 1] = (g / max) * 255;
      img.data[i * 4 + 2] = (b / max) * 255;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [rgb, w, h, max, mode, pattern]);
  return ref;
}

function ImageTile({ title, data, w, h, max, mode, pattern, metric }: { title: string; data: ArrayLike<number>; w: number; h: number; max: number; mode: 'rgb' | 'gray' | 'cfa'; pattern: BayerPattern; metric?: string }) {
  const ref = useCanvas(data, w, h, max, mode, pattern);
  return (
    <figure className="flex flex-col items-center">
      <canvas ref={ref} role="img" aria-label={title} className="w-full max-w-[160px] rounded border border-slate-300 dark:border-slate-700" style={{ imageRendering: 'pixelated', aspectRatio: `${w}/${h}` }} />
      <figcaption className="mt-1 text-center text-[11px] text-slate-600 dark:text-slate-400">
        {title}
        {metric && <div className="mono">{metric}</div>}
      </figcaption>
    </figure>
  );
}

function toGrayPlane(rgb: Float32Array, n: number): Float32Array {
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = rgbToGray(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  return g;
}

export default function BayerSim() {
  const [scene, setScene] = useState<Scene>('bars');
  const [pattern, setPattern] = useState<BayerPattern>('RGGB');
  const [bits, setBits] = useState<'8' | '10' | '12'>('8');
  const [size, setSize] = useState<'8' | '12' | '16'>('16');
  const [sel, setSel] = useState({ x: 5, y: 5 });
  const gridRef = useRef<HTMLDivElement>(null);

  const n = Number(size);
  const max = 2 ** Number(bits) - 1;

  const sim = useMemo(() => {
    const truth = new Float32Array(n * n * 3);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const c = sceneColor(scene, x, y, n);
        for (let k = 0; k < 3; k++) truth[(y * n + x) * 3 + k] = Math.round(c[k] * max);
      }
    const raw = mosaic(truth, n, n, pattern);
    const nearest = demosaicNearest(raw, n, n, pattern);
    const bilinear = demosaicBilinear(raw, n, n, pattern);
    const gTruth = toGrayPlane(truth, n * n);
    const gNear = toGrayPlane(nearest, n * n);
    const gBil = toGrayPlane(bilinear, n * n);
    return { truth, raw, nearest, bilinear, gTruth, gNear, gBil, maeNear: mae(nearest, truth), maeBil: mae(bilinear, truth), maeGNear: mae(gNear, gTruth), maeGBil: mae(gBil, gTruth) };
  }, [scene, pattern, n, max]);

  const sx = Math.min(sel.x, n - 1);
  const sy = Math.min(sel.y, n - 1);
  const own = cfaColor(pattern, sx, sy);
  const measured = sim.raw[sy * n + sx];
  const others = (['R', 'G', 'B'] as Channel[]).filter((c) => c !== own);
  const idx = { R: 0, G: 1, B: 2 } as const;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    const nx = Math.max(0, Math.min(n - 1, sx + m[0]));
    const ny = Math.max(0, Math.min(n - 1, sy + m[1]));
    setSel({ x: nx, y: ny });
    requestAnimationFrame(() => (gridRef.current?.querySelector(`[data-xy="${nx},${ny}"]`) as HTMLElement | null)?.focus());
  };

  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const pct = (v: number) => `MAE ${v.toFixed(1)} DN (${((v / max) * 100).toFixed(2)} %)`;

  return (
    <div className="space-y-4">
      <Card title="Configuration">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select label="Scene" value={scene} options={SCENES} onChange={setScene} />
          <Select label="CFA pattern" value={pattern} options={(['RGGB', 'BGGR', 'GRBG', 'GBRG'] as BayerPattern[]).map((p) => ({ value: p, label: p }))} onChange={setPattern} />
          <Select label="ADC bit depth (BayerRG8/10/12)" value={bits} options={[{ value: '8', label: '8-bit (0–255)' }, { value: '10', label: '10-bit (0–1023)' }, { value: '12', label: '12-bit (0–4095)' }]} onChange={setBits} />
          <Select label="Image size" value={size} options={[{ value: '8', label: '8 × 8' }, { value: '12', label: '12 × 12' }, { value: '16', label: '16 × 16' }]} onChange={setSize} />
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card title={`RAW Bayer mosaic (${pattern}, ${bits}-bit) — one value per photosite`}>
          <p className="mb-2 text-xs text-slate-600 dark:text-slate-400">Click a photosite or focus the grid and use the arrow keys. Cell colour = the filter above that photodiode; number = the single digital value measured.</p>
          <div tabIndex={0} className="overflow-x-auto">
            <div ref={gridRef} role="group" aria-label="Bayer mosaic photosites (arrow keys move the selection)" onKeyDown={onKey} className="inline-grid gap-px bg-slate-300 p-px dark:bg-slate-700" style={{ gridTemplateColumns: `repeat(${n}, minmax(${bits === '8' ? 26 : 32}px, 1fr))` }}>
              {Array.from({ length: n * n }, (_, i) => {
                const x = i % n, y = Math.floor(i / n);
                const ch = cfaColor(pattern, x, y);
                const v = sim.raw[i];
                const alpha = 0.15 + 0.85 * (v / max);
                const isSel = x === sx && y === sy;
                return (
                  <button
                    key={i}
                    data-xy={`${x},${y}`}
                    aria-pressed={isSel}
                    aria-label={`x ${x}, y ${y}, ${ch} filter, value ${v}`}
                    tabIndex={isSel ? 0 : -1}
                    onClick={() => setSel({ x, y })}
                    className={`mono flex h-7 items-center justify-center text-[9px] leading-none ${isSel ? 'outline outline-2 outline-offset-[-2px] outline-amber-400' : ''}`}
                    style={{ background: `rgba(${FILTER_BG[ch]},${alpha})`, color: alpha > 0.55 ? 'white' : 'inherit' }}
                  >
                    {v}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-2 flex gap-3 text-[11px] text-slate-600 dark:text-slate-400">
            {(['R', 'G', 'B'] as Channel[]).map((c) => (
              <span key={c} className="inline-flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm" style={{ background: `rgb(${FILTER_BG[c]})` }} /> {c} filter ({c === 'G' ? '50 %' : '25 %'} of photosites)
              </span>
            ))}
          </div>
        </Card>

        <Card title={`Photosite (${sx}, ${sy})`}>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Filter" value={own} />
            <Stat label="Decimal" value={measured} />
            <Stat label="Hex" value={toHex(measured, bits === '8' ? 2 : 3)} />
            <Stat label="Bytes stored" value={bits === '8' ? '1 (BayerRG8)' : `2 unpacked / ${bits === '10' ? '1.25' : '1.5'} packed`} />
          </div>
          <div className="mt-2 text-xs">
            <span className="label">Binary ({bits} bits)</span>
            <code className="mono break-all">{toBin(measured, Number(bits))}</code>
          </div>
          <Callout kind="PRINCIPLE">
            This photodiode sits under a <b>{own}</b> filter, so it measured <b>only</b> the {own} channel. The {others.join(' and ')} values of this pixel do not exist in the RAW data — they are interpolated from neighbours by demosaicing.
          </Callout>
          <h3 className="mb-1 text-xs font-semibold">Bilinear reconstruction at this pixel</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500">
                <th>Ch</th>
                <th>Source photosites</th>
                <th className="text-right">Result</th>
                <th className="text-right">Truth</th>
              </tr>
            </thead>
            <tbody className="mono">
              {(['R', 'G', 'B'] as Channel[]).map((c) => {
                const e = bilinearExplain(sim.raw, n, n, pattern, sx, sy, c);
                return (
                  <tr key={c} className="border-t border-slate-200 align-top dark:border-slate-800">
                    <td className="py-1 font-semibold">{c}</td>
                    <td className="py-1">{e.measured ? 'measured directly' : `mean(${e.sources.map((s) => `(${s.x},${s.y})=${s.v}`).join(', ')})`}</td>
                    <td className="py-1 text-right">{fmt(e.value)}</td>
                    <td className="py-1 text-right text-slate-500">{sim.truth[(sy * n + sx) * 3 + idx[c]]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Nearest-neighbour (2×2 cell) gives RGB = ({Array.from(sim.nearest.slice((sy * n + sx) * 3, (sy * n + sx) * 3 + 3), fmt).join(', ')}). Grayscale (BT.601) of bilinear = {fmt(sim.gBil[sy * n + sx])}.
          </p>
        </Card>
      </div>

      <Card title="Reconstruction comparison">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <ImageTile title="Ground truth (scene)" data={sim.truth} w={n} h={n} max={max} mode="rgb" pattern={pattern} />
          <ImageTile title="RAW as stored (gray)" data={sim.raw} w={n} h={n} max={max} mode="gray" pattern={pattern} />
          <ImageTile title="RAW tinted by filter" data={sim.raw} w={n} h={n} max={max} mode="cfa" pattern={pattern} />
          <ImageTile title="Nearest-neighbour" data={sim.nearest} w={n} h={n} max={max} mode="rgb" pattern={pattern} metric={pct(sim.maeNear)} />
          <ImageTile title="Bilinear" data={sim.bilinear} w={n} h={n} max={max} mode="rgb" pattern={pattern} metric={pct(sim.maeBil)} />
          <ImageTile title="Gray: ground truth" data={sim.gTruth} w={n} h={n} max={max} mode="gray" pattern={pattern} />
          <ImageTile title="Gray from nearest" data={sim.gNear} w={n} h={n} max={max} mode="gray" pattern={pattern} metric={pct(sim.maeGNear)} />
          <ImageTile title="Gray from bilinear" data={sim.gBil} w={n} h={n} max={max} mode="gray" pattern={pattern} metric={pct(sim.maeGBil)} />
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
          Try the <b>edge</b>, <b>stripes</b> and <b>checkerboard</b> scenes: interpolation across edges produces coloured fringes (false colour) and alternating “zipper” artifacts even though the scene is neutral gray. A gray image converted from a demosaiced colour image is therefore not equivalent to a native monochrome sensor, which samples every photosite without a colour filter.
        </p>
      </Card>

      <ModelNote>
        Ideal sensor: no noise, no crosstalk, ideal filters (each photosite sees exactly one channel of the scene) and no lens blur. Nearest-neighbour here replicates each 2×2 CFA cell (R, mean of two G, B). Bilinear averages the same-colour samples in the 3×3 neighbourhood. Real ISPs use edge-aware (e.g. gradient-corrected or adaptive homogeneity) algorithms and apply white balance, colour correction and gamma afterwards.
      </ModelNote>
    </div>
  );
}
