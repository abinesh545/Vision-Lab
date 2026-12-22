import { useMemo, useState } from 'react';
import { Card, Select, Stat, NumberField, Callout, ModelNote } from '../components/ui';
import { packLsbFirst, unpackLsbFirst, packMipiRaw10, unpackMipiRaw10, packMipiRaw12, unpackMipiRaw12, packUnpacked16LE, unpackUnpacked16LE, frameSize, alignUp, toBin, toHex } from '../lib/pixelFormats';

type Kind = 'byte' | 'u16le' | 'pfnc' | 'mipi10' | 'mipi12';
interface Fmt {
  id: string;
  label: string;
  channels: 1 | 3;
  bits: number;
  kind: Kind;
  order?: 'RGB' | 'BGR';
  note: string;
}

const FORMATS: Fmt[] = [
  { id: 'Mono8', label: 'Mono8 (RAW8)', channels: 1, bits: 8, kind: 'byte', note: 'One byte per pixel. Offset = y·stride + x.' },
  { id: 'Mono10', label: 'Mono10 — unpacked, 16-bit LE', channels: 1, bits: 10, kind: 'u16le', note: '10 valid bits LSB-aligned in a little-endian 16-bit word; the 6 upper bits are zero.' },
  { id: 'Mono10p', label: 'Mono10p — PFNC packed (LSB first)', channels: 1, bits: 10, kind: 'pfnc', note: 'Samples are concatenated bit-by-bit starting at bit 0 of byte 0: 4 pixels → 5 bytes.' },
  { id: 'MIPI10', label: 'MIPI CSI-2 RAW10', channels: 1, bits: 10, kind: 'mipi10', note: '4 pixels → 5 bytes: bytes 0–3 hold bits 9..2 of P0..P3, byte 4 holds the 2 LSBs of each. Different from Mono10p!' },
  { id: 'Mono12', label: 'Mono12 — unpacked, 16-bit LE', channels: 1, bits: 12, kind: 'u16le', note: '12 valid bits in a 16-bit little-endian container (4 unused bits).' },
  { id: 'Mono12p', label: 'Mono12p — PFNC packed (LSB first)', channels: 1, bits: 12, kind: 'pfnc', note: '2 pixels → 3 bytes; byte 1 holds P0 bits 11..8 in its low nibble and P1 bits 3..0 in its high nibble.' },
  { id: 'MIPI12', label: 'MIPI CSI-2 RAW12', channels: 1, bits: 12, kind: 'mipi12', note: '2 pixels → 3 bytes: bytes 0,1 = bits 11..4 of P0,P1; byte 2 = [P1 3..0 | P0 3..0].' },
  { id: 'Mono16', label: 'Mono16', channels: 1, bits: 16, kind: 'u16le', note: 'Two bytes per pixel, little-endian (low byte first).' },
  { id: 'RGB8', label: 'RGB8 (RGB24)', channels: 3, bits: 8, kind: 'byte', order: 'RGB', note: 'Interleaved R,G,B bytes per pixel.' },
  { id: 'BGR8', label: 'BGR8 (BGR24)', channels: 3, bits: 8, kind: 'byte', order: 'BGR', note: 'Interleaved B,G,R — OpenCV Mat and Windows DIB order.' },
  { id: 'RGB16', label: 'RGB16 (RGB48)', channels: 3, bits: 16, kind: 'u16le', order: 'RGB', note: 'Interleaved R,G,B 16-bit little-endian words: 6 bytes per pixel.' },
];

/** Owner of one bit in the buffer. pixel = -1 → padding. bit = -1 → unused container bit. */
interface BitInfo {
  pixel: number;
  ch: number;
  bit: number;
}

interface Sample {
  pixel: number;
  ch: number;
  value: number;
}

const PAD: BitInfo = { pixel: -1, ch: -1, bit: -1 };

function packRow(samples: Sample[], f: Fmt): { bytes: Uint8Array; bits: BitInfo[][] } {
  const vals = samples.map((s) => s.value);
  if (f.kind === 'byte') {
    return { bytes: Uint8Array.from(vals), bits: samples.map((s) => Array.from({ length: 8 }, (_, b) => ({ pixel: s.pixel, ch: s.ch, bit: b }))) };
  }
  if (f.kind === 'u16le') {
    const bits: BitInfo[][] = [];
    for (const s of samples) {
      bits.push(Array.from({ length: 8 }, (_, b) => ({ pixel: s.pixel, ch: s.ch, bit: b })));
      bits.push(Array.from({ length: 8 }, (_, b) => ({ pixel: s.pixel, ch: s.ch, bit: 8 + b < f.bits ? 8 + b : -1 })));
    }
    return { bytes: packUnpacked16LE(vals, f.bits), bits };
  }
  if (f.kind === 'pfnc') {
    const bytes = packLsbFirst(vals, f.bits);
    const bits: BitInfo[][] = Array.from({ length: bytes.length }, () => Array.from({ length: 8 }, () => PAD));
    samples.forEach((s, i) => {
      for (let b = 0; b < f.bits; b++) {
        const pos = i * f.bits + b;
        bits[pos >> 3][pos & 7] = { pixel: s.pixel, ch: s.ch, bit: b };
      }
    });
    return { bytes, bits };
  }
  const group = f.kind === 'mipi10' ? 4 : 2;
  const padded: Sample[] = [...samples];
  while (padded.length % group) padded.push({ pixel: -1, ch: 0, value: 0 });
  const pv = padded.map((s) => s.value);
  const bytes = f.kind === 'mipi10' ? packMipiRaw10(pv) : packMipiRaw12(pv);
  const bits: BitInfo[][] = [];
  const own = (s: Sample, bit: number): BitInfo => (s.pixel < 0 ? PAD : { pixel: s.pixel, ch: 0, bit });
  for (let g = 0; g < padded.length; g += group) {
    if (f.kind === 'mipi10') {
      for (let i = 0; i < 4; i++) bits.push(Array.from({ length: 8 }, (_, b) => own(padded[g + i], b + 2)));
      bits.push(Array.from({ length: 8 }, (_, b) => own(padded[g + (b >> 1)], b & 1)));
    } else {
      bits.push(Array.from({ length: 8 }, (_, b) => own(padded[g], b + 4)));
      bits.push(Array.from({ length: 8 }, (_, b) => own(padded[g + 1], b + 4)));
      bits.push(Array.from({ length: 8 }, (_, b) => (b < 4 ? own(padded[g], b) : own(padded[g + 1], b - 4))));
    }
  }
  return { bytes, bits };
}

function unpackRow(bytes: Uint8Array, f: Fmt, count: number): number[] {
  if (f.kind === 'byte') return Array.from(bytes.slice(0, count));
  if (f.kind === 'u16le') return unpackUnpacked16LE(bytes).slice(0, count);
  if (f.kind === 'pfnc') return unpackLsbFirst(bytes, f.bits, count);
  return (f.kind === 'mipi10' ? unpackMipiRaw10(bytes) : unpackMipiRaw12(bytes)).slice(0, count);
}

const PALETTE = ['#0ea5e9', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899'];
const CH_NAMES = ['R', 'G', 'B'];

type Img = number[][]; // [pixel][channel]

function makePreset(kind: string, w: number, h: number, ch: number, max: number): Img {
  return Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w);
    return Array.from({ length: ch }, (_, c) => {
      switch (kind) {
        case 'gradient':
          return Math.round(((x + y + c) / Math.max(1, w + h - 2 + (ch - 1))) * max);
        case 'random':
          return Math.floor(Math.random() * (max + 1));
        case 'max':
          return max;
        case 'zero':
          return 0;
        default:
          return Math.min(max, i * 0x111 + c * 0x55) & max;
      }
    });
  });
}

export default function MemoryInspector() {
  const [fmtId, setFmtId] = useState('Mono12p');
  const [w, setW] = useState(4);
  const [h, setH] = useState(4);
  const [align, setAlign] = useState('4');
  const [preset, setPreset] = useState('pattern');
  const [img, setImg] = useState<Img>(() => makePreset('pattern', 4, 4, 1, 4095));
  const [sel, setSel] = useState(0);

  const f = FORMATS.find((x) => x.id === fmtId)!;
  const max = 2 ** f.bits - 1;
  const A = Number(align);

  // keep image consistent with dims / channels / bit depth
  const image: Img = useMemo(() => {
    if (img.length === w * h && img[0]?.length === f.channels && img.every((p) => p.every((v) => v <= max))) return img;
    return makePreset(preset, w, h, f.channels, max);
  }, [img, w, h, f.channels, max, preset]);

  const apply = (kind: string, nw = w, nh = h, fm = f) => {
    setPreset(kind);
    setImg(makePreset(kind, nw, nh, fm.channels, 2 ** fm.bits - 1));
  };

  const enc = useMemo(() => {
    const rows = [];
    let rowBytes = 0;
    for (let y = 0; y < h; y++) {
      const samples: Sample[] = [];
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const order = f.channels === 3 ? (f.order === 'BGR' ? [2, 1, 0] : [0, 1, 2]) : [0];
        for (const c of order) samples.push({ pixel: p, ch: c, value: image[p][c] });
      }
      const r = packRow(samples, f);
      rowBytes = r.bytes.length;
      rows.push(r);
    }
    const stride = alignUp(rowBytes, A);
    const buffer = new Uint8Array(stride * h);
    const bitMap: BitInfo[][] = [];
    rows.forEach((r, y) => {
      buffer.set(r.bytes, y * stride);
      for (let i = 0; i < stride; i++) bitMap[y * stride + i] = i < r.bits.length ? r.bits[i] : Array(8).fill(PAD);
    });
    // decode back
    const decoded: Img = Array.from({ length: w * h }, () => Array(f.channels).fill(0));
    let ok = true;
    for (let y = 0; y < h; y++) {
      const vals = unpackRow(buffer.slice(y * stride, y * stride + rowBytes), f, w * f.channels);
      for (let x = 0; x < w; x++) {
        const order = f.channels === 3 ? (f.order === 'BGR' ? [2, 1, 0] : [0, 1, 2]) : [0];
        order.forEach((c, k) => {
          decoded[y * w + x][c] = vals[x * f.channels + k];
          if (vals[x * f.channels + k] !== image[y * w + x][c]) ok = false;
        });
      }
    }
    // consistency of bit map with bytes
    let mapOk = true;
    bitMap.forEach((bits, i) => {
      let v = 0;
      bits.forEach((b, k) => {
        if (b.pixel >= 0 && b.bit >= 0 && (image[b.pixel][b.ch] >> b.bit) & 1) v |= 1 << k;
      });
      if (v !== buffer[i]) mapOk = false;
    });
    return { buffer, stride, rowBytes, bitMap, decoded, ok, mapOk };
  }, [image, f, w, h, A]);

  const allocBits = f.kind === 'u16le' ? 16 * f.channels : f.kind === 'byte' ? 8 * f.channels : f.bits;
  const fsCheck = f.kind.startsWith('mipi') ? null : frameSize(w, h, allocBits, A);
  const sx = sel % w, sy = Math.floor(sel / w);
  const selPixel = image[Math.min(sel, image.length - 1)];

  const selLocations = useMemo(() => {
    const out: { ch: number; byte: number; bits: number[] }[] = [];
    enc.bitMap.forEach((bits, i) =>
      bits.forEach((b, k) => {
        if (b.pixel !== sel) return;
        let e = out.find((o) => o.ch === b.ch && o.byte === i);
        if (!e) out.push((e = { ch: b.ch, byte: i, bits: [] }));
        e.bits.push(b.bit >= 0 ? b.bit : -1 - k);
      }),
    );
    return out;
  }, [enc.bitMap, sel]);

  const setValue = (c: number, v: number) => {
    if (!Number.isFinite(v)) return;
    const nv = Math.max(0, Math.min(max, Math.round(v)));
    const next = image.map((p) => [...p]);
    next[sel][c] = nv;
    setImg(next);
  };

  return (
    <div className="space-y-4">
      <Card title="Configuration">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Select label="Pixel format" value={fmtId} options={FORMATS.map((x) => ({ value: x.id, label: x.label }))} onChange={(v) => { setFmtId(v); const nf = FORMATS.find((x) => x.id === v)!; apply(preset, w, h, nf); }} />
          <Select label="Width" value={String(w)} options={Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} px` }))} onChange={(v) => { setW(Number(v)); setSel(0); apply(preset, Number(v), h); }} />
          <Select label="Height" value={String(h)} options={Array.from({ length: 8 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} px` }))} onChange={(v) => { setH(Number(v)); setSel(0); apply(preset, w, Number(v)); }} />
          <Select label="Row alignment (stride)" value={align} options={['1', '2', '4', '8', '16'].map((x) => ({ value: x, label: `${x} byte${x === '1' ? ' (tight)' : 's'}` }))} onChange={setAlign} />
          <Select label="Pixel values" value={preset} options={[{ value: 'pattern', label: 'Test pattern' }, { value: 'gradient', label: 'Gradient' }, { value: 'random', label: 'Random' }, { value: 'max', label: 'All maximum' }, { value: 'zero', label: 'All zero' }]} onChange={(v) => apply(v)} />
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{f.note}</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)]">
        <Card title="Image (click a pixel)">
          <div role="group" aria-label="Image pixels" className="inline-grid gap-1" style={{ gridTemplateColumns: `auto repeat(${w}, minmax(44px, auto))` }}>
            <div />
            {Array.from({ length: w }, (_, x) => (
              <div key={x} className="mono text-center text-[10px] text-slate-500">x={x}</div>
            ))}
            {Array.from({ length: h }, (_, y) => [
              <div key={`l${y}`} className="mono pr-1 text-right text-[10px] leading-8 text-slate-500">y={y}</div>,
              ...Array.from({ length: w }, (_, x) => {
                const p = y * w + x;
                const v = image[p];
                const bg = f.channels === 3 ? `rgb(${v.map((c) => Math.round((c / max) * 255)).join(',')})` : `rgb(${Array(3).fill(Math.round((v[0] / max) * 255)).join(',')})`;
                const light = (f.channels === 3 ? (v[0] + v[1] + v[2]) / 3 : v[0]) / max > 0.5;
                return (
                  <button key={p} aria-pressed={sel === p} aria-label={`Pixel ${x},${y}: ${v.join(', ')}`} onClick={() => setSel(p)} className={`mono h-8 rounded text-[10px] ${sel === p ? 'ring-2 ring-amber-400' : ''}`} style={{ background: bg, color: light ? '#0f172a' : 'white', borderBottom: `3px solid ${PALETTE[p % PALETTE.length]}` }}>
                    {f.channels === 3 ? v.join('/') : v[0]}
                  </button>
                );
              }),
            ])}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Coloured underline = colour used for this pixel&apos;s bytes/bits in the buffer.</p>
        </Card>

        <Card title={`Pixel (${sx}, ${sy})`}>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              {selPixel.map((v, c) => (
                <div key={c} className="rounded border border-slate-200 p-2 dark:border-slate-800">
                  <NumberField label={f.channels === 3 ? `${CH_NAMES[c]} channel` : 'Intensity'} value={v} min={0} max={max} step={1} onChange={(nv) => setValue(c, nv)} help={`0 … ${max} (${f.bits}-bit)`} />
                  <div className="mono mt-1 text-[11px] leading-5">
                    <div>bin {toBin(v, f.bits)}</div>
                    <div>hex {toHex(v, Math.ceil(f.bits / 4))}</div>
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Row bytes" value={enc.rowBytes} />
                <Stat label="Stride" value={enc.stride} hint={enc.stride > enc.rowBytes ? `${enc.stride - enc.rowBytes} padding B/row` : 'no padding'} />
                <Stat label="Buffer" value={`${enc.buffer.length} B`} />
                <Stat label="Bits/pixel stored" value={f.kind.startsWith('mipi') || f.kind === 'pfnc' ? f.bits : allocBits} />
              </div>
              <h3 className="mb-1 mt-3 text-xs font-semibold">Where this pixel lives in memory</h3>
              <table className="mono w-full text-[11px]">
                <thead>
                  <tr className="text-left text-slate-500"><th>Ch</th><th>Byte offset</th><th>Sample bits in this byte</th></tr>
                </thead>
                <tbody>
                  {selLocations.map((l, i) => (
                    <tr key={i} className="border-t border-slate-200 dark:border-slate-800">
                      <td>{f.channels === 3 ? CH_NAMES[l.ch] : '—'}</td>
                      <td>{l.byte} ({toHex(l.byte, 2)})</td>
                      <td>{l.bits.filter((b) => b >= 0).length ? `bits ${Math.max(...l.bits.filter((b) => b >= 0))}..${Math.min(...l.bits.filter((b) => b >= 0))}` : ''}{l.bits.some((b) => b < 0) ? ' + unused' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-slate-500">Row start offset = y × stride = {sy} × {enc.stride} = {sy * enc.stride}.</p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Raw byte buffer (one row of the dump = one image row incl. padding)">
        <div tabIndex={0} className="overflow-x-auto">
          <table className="mono text-[11px]">
            <tbody>
              {Array.from({ length: h }, (_, y) => (
                <tr key={y}>
                  <th className="pr-2 text-right font-normal text-slate-500">{toHex(y * enc.stride, 4)}</th>
                  {Array.from({ length: enc.stride }, (_, i) => {
                    const off = y * enc.stride + i;
                    const bits = enc.bitMap[off];
                    const owners = [...new Set(bits.filter((b) => b.pixel >= 0).map((b) => b.pixel))];
                    const isPad = owners.length === 0;
                    const hasSel = owners.includes(sel);
                    return (
                      <td key={i} className="p-0.5">
                        <button
                          onClick={() => owners.length && setSel(owners[0])}
                          title={`offset ${off}: ${isPad ? 'padding' : 'pixels ' + owners.map((p) => `(${p % w},${Math.floor(p / w)})`).join(' ')} — ${toBin(enc.buffer[off], 8)}`}
                          aria-label={`Byte ${off} value ${toHex(enc.buffer[off])}${isPad ? ' padding' : ''}`}
                          className={`flex w-12 flex-col items-center rounded border px-0.5 py-0.5 ${hasSel ? 'border-amber-400 ring-2 ring-amber-400' : 'border-slate-200 dark:border-slate-700'} ${isPad ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : ''}`}
                        >
                          <span>{toHex(enc.buffer[off]).slice(2)}</span>
                          <span className="mt-0.5 flex h-1.5 w-full" aria-hidden>
                            {[7, 6, 5, 4, 3, 2, 1, 0].map((k) => {
                              const b = bits[k];
                              const color = b.pixel < 0 ? '#cbd5e1' : b.bit < 0 ? '#e2e8f0' : PALETTE[b.pixel % PALETTE.length];
                              return <span key={k} className="flex-1" style={{ background: color, opacity: b.pixel === sel || b.pixel < 0 ? 1 : 0.55 }} />;
                            })}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Bit strip under each byte shows bit 7 (left) to bit 0 (right) coloured by owning pixel; light gray = unused container bits or padding. Hover a byte for its binary value.</p>
      </Card>

      <Card title="Decode the buffer back">
        <div className="mb-2 flex flex-wrap gap-3">
          <Stat label="Round-trip" value={enc.ok ? 'identical ✓' : 'mismatch ✗'} tone={enc.ok ? 'good' : 'bad'} />
          <Stat label="Bit map vs bytes" value={enc.mapOk ? 'consistent ✓' : 'inconsistent ✗'} tone={enc.mapOk ? 'good' : 'bad'} />
          {fsCheck && <Stat label="frameSize() check" value={`${fsCheck.frameBytes} B ${fsCheck.frameBytes === enc.buffer.length ? '✓' : '✗'}`} hint={`stride ${fsCheck.stride}`} />}
        </div>
        <div tabIndex={0} className="overflow-x-auto">
          <table className="mono text-[11px]">
            <tbody>
              {Array.from({ length: h }, (_, y) => (
                <tr key={y}>
                  {Array.from({ length: w }, (_, x) => (
                    <td key={x} className="border border-slate-200 px-2 py-1 dark:border-slate-800">{enc.decoded[y * w + x].join('/')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Each row is decoded independently from offset y·stride, so padding bytes are skipped. Decoding with the wrong format (e.g. reading MIPI RAW10 data as Mono10p) produces plausible-looking but wrong values — always confirm the layout in the camera/SDK documentation.</p>
      </Card>

      <Callout kind="WARNING">
        Vendor RAW layouts differ: PFNC “p” formats (Mono10p, Mono12p) pack LSB-first; MIPI CSI-2 RAW10/RAW12 store MSBs first with LSBs gathered in a trailing byte; legacy GigE Vision “Mono12Packed” uses yet another arrangement, and some vendors use big-endian 16-bit containers or MSB-aligned samples. Never assume a layout from the bit depth alone.
      </Callout>
      <ModelNote>
        MIPI rows whose width is not a multiple of 4 (RAW10) or 2 (RAW12) are padded with zero samples here for illustration; real CSI-2 receivers require compatible widths. No headers, chunk data or line/frame packets are shown — only the pixel payload.
      </ModelNote>
    </div>
  );
}
