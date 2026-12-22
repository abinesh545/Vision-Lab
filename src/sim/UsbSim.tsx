import { useMemo, useState } from 'react';
import { Card, Slider, Toggle, Stat, Tabs, ModelNote, Callout, Select, NumberField } from '../components/ui';
import { bytesToBits, bitsToBytes, bitStuff, bitUnstuff, nrziEncode, nrziDecode, encodeStream, encode8b10b, decode8b10b, maxRunLength, type Bit, type RD } from '../lib/lineCoding';
import { toHex } from '../lib/pixelFormats';

function parseHex(text: string): { bytes: number[]; error: string | null } {
  const tokens = text.trim().split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) return { bytes: [], error: 'Enter at least one byte.' };
  if (tokens.length > 16) return { bytes: [], error: 'Maximum 16 bytes for readability.' };
  const bytes: number[] = [];
  for (const t of tokens) {
    const s = t.replace(/^0x/i, '');
    if (!/^[0-9a-f]{1,2}$/i.test(s)) return { bytes: [], error: `"${t}" is not a hex byte (00–FF).` };
    bytes.push(parseInt(s, 16));
  }
  return { bytes, error: null };
}

interface RecoveryResult {
  samples: { t: number; level: Bit; offset: number; resync: boolean }[];
  slips: number;
  maxOffset: number;
}

/**
 * Receiver clock recovery model. The receiver's local clock runs with a
 * relative frequency error `ppm`. Starting at the centre of bit 0 it samples
 * once per (local) bit period. With the DPLL enabled, every detected
 * transition re-aligns the sampling phase to edge + ½ bit. Without
 * transitions the phase error accumulates linearly.
 */
function recoverClock(levels: Bit[], ppm: number, dpll: boolean): RecoveryResult {
  const N = levels.length;
  const Tr = 1 / (1 + ppm * 1e-6);
  const samples: RecoveryResult['samples'] = [];
  let t = 0.5;
  let prevT = -1;
  let prevLevel: Bit = 1; // idle J
  let maxOffset = 0;
  let guard = 0;
  while (t < N && guard++ < 4 * N + 10) {
    const level = levels[Math.floor(t)];
    let resync = false;
    let next = t + Tr;
    if (dpll && level !== prevLevel) {
      // locate the most recent edge between prevT and t (edges occur at integer times)
      for (let k = Math.floor(t); k > Math.max(0, prevT); k--) {
        if (levels[k] !== levels[k - 1]) {
          next = k + 0.5 * Tr + Tr;
          resync = true;
          break;
        }
      }
      if (!resync && Math.floor(t) === 0 && prevLevel !== levels[0]) {
        next = 0.5 * Tr + Tr;
        resync = true;
      }
    }
    const offset = t - (Math.floor(t) + 0.5);
    maxOffset = Math.max(maxOffset, Math.abs(offset));
    samples.push({ t, level, offset, resync });
    prevT = t;
    prevLevel = level;
    t = next;
  }
  return { samples, slips: Math.abs(samples.length - N), maxOffset };
}

const BW = 22; // px per bit

function Usb2() {
  const [hex, setHex] = useState('A5 FF FF 3C 00');
  const [stuffing, setStuffing] = useState(true);
  const [ppm, setPpm] = useState(30000);
  const [dpll, setDpll] = useState(true);
  const [errIdx, setErrIdx] = useState(-1);

  const { bytes, error } = parseHex(hex);

  const r = useMemo(() => {
    if (error) return null;
    const bits = bytesToBits(bytes);
    const st = stuffing ? bitStuff(bits) : { bits, stuffedAt: [] as number[] };
    const tx = nrziEncode(st.bits, 1);
    const line = tx.map((l, i) => (i === errIdx ? ((l ^ 1) as Bit) : l));
    const rec = recoverClock(line, ppm, dpll);
    const sampled = rec.samples.map((s) => s.level);
    const decodedBits = nrziDecode(sampled, 1);
    const unst = stuffing ? bitUnstuff(decodedBits) : { bits: decodedBits, error: null };
    const outBytes = bitsToBytes(unst.bits);
    const bitErrors = st.bits.reduce<number>((a, b, i) => a + (decodedBits[i] !== b ? 1 : 0), 0) + Math.abs(decodedBits.length - st.bits.length);
    const match = unst.bits.length === bits.length && outBytes.length === bytes.length && outBytes.every((b, i) => b === bytes[i]);
    let maxOnes = 0, run = 0;
    for (const b of st.bits) { run = b ? run + 1 : 0; maxOnes = Math.max(maxOnes, run); }
    let maxNoTrans = 0, rt = 0;
    for (let i = 0; i < line.length; i++) { rt = i > 0 && line[i] === line[i - 1] ? rt + 1 : 1; maxNoTrans = Math.max(maxNoTrans, rt); }
    return { bits, st, tx, line, rec, decodedBits, unst, outBytes, bitErrors, match, maxOnes, maxNoTrans };
  }, [bytes.join(','), error, stuffing, ppm, dpll, errIdx]); // eslint-disable-line

  return (
    <div className="space-y-4">
      <Card title="Transmitter input">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <label htmlFor="usb-hex" className="label">Payload bytes (hex)</label>
            <input id="usb-hex" className="input mono" value={hex} onChange={(e) => setHex(e.target.value)} aria-invalid={!!error} />
            {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : <p className="mt-1 text-[11px] text-slate-500">Bytes are serialised least-significant bit first, as USB does. Try FF FF to trigger bit stuffing.</p>}
          </div>
          <div className="space-y-2 pt-5">
            <Toggle label="Bit stuffing" checked={stuffing} onChange={setStuffing} />
            <Toggle label="Receiver DPLL resync on edges" checked={dpll} onChange={setDpll} />
          </div>
          <NumberField label="Inject line error at bit (−1 = none)" value={errIdx} min={-1} step={1} onChange={(v) => setErrIdx(Number.isFinite(v) ? Math.max(-1, Math.round(v)) : -1)} />
        </div>
        <div className="mt-3 max-w-xl">
          <Slider label="Clock frequency mismatch (exaggerated)" value={ppm} min={0} max={100000} step={500} unit="ppm" format={(v) => `${v.toLocaleString()} (${(v / 1e4).toFixed(1)} %)`} onChange={setPpm} />
          <p className="text-[11px] text-slate-500">USB 2.0 high-speed allows ±500 ppm; values here are exaggerated so drift becomes visible within a few bytes.</p>
        </div>
      </Card>

      {r && (
        <>
          <Card title="Signal chain">
            <div tabIndex={0} className="overflow-x-auto pb-2">
              <svg width={Math.max(r.st.bits.length, r.rec.samples.length) * BW + 90} height={230} className="text-slate-700 dark:text-slate-300" role="img" aria-label="USB 2.0 NRZI waveform with clock recovery samples">
                <g transform="translate(80,0)">
                  {r.st.bits.map((b, i) => {
                    const stuffed = r.st.stuffedAt.includes(i);
                    return (
                      <g key={i}>
                        <line x1={i * BW} x2={i * BW} y1={8} y2={222} stroke="currentColor" strokeOpacity={0.08} />
                        <rect x={i * BW + 1} y={8} width={BW - 2} height={18} rx={2} fill={stuffed ? '#f97316' : 'transparent'} fillOpacity={0.25} />
                        <text x={i * BW + BW / 2} y={21} textAnchor="middle" fontSize={11} className="svg-text mono" fill={stuffed ? '#c2410c' : 'currentColor'}>{b}</text>
                      </g>
                    );
                  })}
                  <WavePath levels={r.line} y0={40} h={30} color="#0284c7" />
                  <WavePath levels={r.line.map((l) => (l ^ 1) as Bit)} y0={85} h={30} color="#9333ea" />
                  {errIdx >= 0 && errIdx < r.line.length && <rect x={errIdx * BW} y={36} width={BW} height={84} fill="#ef4444" fillOpacity={0.15} />}
                  {r.rec.samples.map((s, i) => {
                    const bad = Math.abs(s.offset) > 0.35;
                    return (
                      <g key={i}>
                        <line x1={s.t * BW} x2={s.t * BW} y1={130} y2={150} stroke={bad ? '#dc2626' : s.resync ? '#16a34a' : '#64748b'} strokeWidth={2} />
                        <text x={s.t * BW} y={166} textAnchor="middle" fontSize={10} className="svg-text mono">{s.level ? 'J' : 'K'}</text>
                      </g>
                    );
                  })}
                  {r.decodedBits.map((b, i) => (
                    <text key={i} x={(r.rec.samples[i]?.t ?? i + 0.5) * BW} y={186} textAnchor="middle" fontSize={11} className="svg-text mono" fill={b !== r.st.bits[i] ? '#dc2626' : 'currentColor'}>{b}</text>
                  ))}
                </g>
                <g fontSize={10} className="svg-text">
                  <text x={4} y={21}>bits on wire</text>
                  <text x={4} y={58}>D+ (NRZI)</text>
                  <text x={4} y={103}>D−</text>
                  <text x={4} y={145}>RX samples</text>
                  <text x={4} y={166}>sampled</text>
                  <text x={4} y={186}>NRZI decoded</text>
                </g>
              </svg>
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-400">
              <span><span className="inline-block h-2 w-3 bg-orange-400/50" /> stuffed 0</span>
              <span><span className="inline-block h-2 w-1 bg-green-600" /> sample after DPLL resync</span>
              <span><span className="inline-block h-2 w-1 bg-red-600" /> sample &gt; 0.35 bit from centre (marginal)</span>
              <span>J = D+ high, K = D+ low. NRZI: 0 → transition, 1 → no transition.</span>
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Payload bits" value={r.bits.length} />
            <Stat label="Stuffed bits" value={r.st.stuffedAt.length} hint={`${((r.st.stuffedAt.length / r.bits.length) * 100).toFixed(1)} % overhead`} />
            <Stat label="Longest run w/o transition" value={`${r.maxNoTrans} bits`} tone={r.maxNoTrans > 7 ? 'warn' : 'default'} />
            <Stat label="Max sampling offset" value={`${r.rec.maxOffset.toFixed(2)} bit`} tone={r.rec.maxOffset > 0.5 ? 'bad' : r.rec.maxOffset > 0.35 ? 'warn' : 'good'} />
            <Stat label="Bit slips" value={r.rec.slips} tone={r.rec.slips ? 'bad' : 'good'} />
            <Stat label="Bit errors after NRZI" value={r.bitErrors} tone={r.bitErrors ? 'bad' : 'good'} />
          </div>

          <Card title="Receiver output">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="label">Sent</div>
                <div className="mono text-sm">{bytes.map((b) => toHex(b).slice(2)).join(' ')}</div>
              </div>
              <div>
                <div className="label">Recovered (after unstuffing)</div>
                <div className={`mono text-sm ${r.match ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>{r.outBytes.map((b) => toHex(b).slice(2)).join(' ') || '—'} {r.match ? '✓ match' : '✗ corrupted'}</div>
                {r.unst.error && <p className="mt-1 text-xs text-red-600">{r.unst.error} — a real receiver flags a bit-stuff error and discards the packet (the CRC would also fail).</p>}
              </div>
            </div>
          </Card>
        </>
      )}

      <Callout kind="PRINCIPLE">
        The receiver has no separate clock wire: it recovers timing from data transitions. NRZI turns every 0 into an edge, but a long run of 1s produces none. Bit stuffing caps that run at six 1s, guaranteeing an edge at least every 7 bit times so the DPLL can keep its sampling point near the bit centre. Turn stuffing off with FF FF FF FF and a large mismatch to watch the sample point drift until a bit is skipped or duplicated.
      </Callout>
      <ModelNote>
        Ideal square waveform with no noise, ISI or jitter; the DPLL is modelled as an instantaneous phase correction to the detected edge (real USB receivers oversample, e.g. 4–5× per bit, and correct in fractional steps). Packet framing (SYNC, PID, CRC, EOP) is not shown. In hardware all of this happens in the USB PHY/SIE; software only sees the recovered bytes via the host controller and DMA.
      </ModelNote>
    </div>
  );
}

function WavePath({ levels, y0, h, color }: { levels: Bit[]; y0: number; h: number; color: string }) {
  let d = '';
  levels.forEach((l, i) => {
    const y = l ? y0 : y0 + h;
    d += i === 0 ? `M0 ${y}` : ` L${i * BW} ${y}`;
    d += ` L${(i + 1) * BW} ${y}`;
  });
  return <path d={d} fill="none" stroke={color} strokeWidth={2} />;
}

function EightBTenB() {
  const [hex, setHex] = useState('00 4A B5 FF F1 3C');
  const [comma, setComma] = useState(true);
  const [startRd, setStartRd] = useState<'-1' | '1'>('-1');
  const [flip, setFlip] = useState(-1);
  const { bytes, error } = parseHex(hex);

  const r = useMemo(() => {
    if (error) return null;
    const all = comma ? [0xbc, ...bytes] : bytes;
    const mask = comma ? [true, ...bytes.map(() => false)] : [];
    const enc = encodeStream(all, Number(startRd) as RD, mask);
    const stream = enc.map((e) => e.code).join('');
    const rx = flip >= 0 && flip < stream.length ? stream.slice(0, flip) + (stream[flip] === '1' ? '0' : '1') + stream.slice(flip + 1) : stream;
    let rd = Number(startRd) as RD;
    const dec = [];
    for (let i = 0; i + 10 <= rx.length; i += 10) {
      const code = rx.slice(i, i + 10);
      const d = decode8b10b(code);
      let status: 'ok' | 'invalid' | 'disparity' = 'ok';
      if (!d) status = 'invalid';
      else {
        const expect = encode8b10b(d.byte, rd, d.control);
        if (expect.code !== code) status = 'disparity';
        rd = expect.code === code ? expect.rdOut : (([...code].reduce((a, c) => a + (c === '1' ? 1 : -1), 0) > 0 ? 1 : -1) as RD);
      }
      dec.push({ code, d, status });
    }
    let cum = 0;
    const rdPlot = [...stream].map((c) => (cum += c === '1' ? 1 : -1));
    return { enc, stream, rx, dec, rdPlot, run: maxRunLength(stream) };
  }, [bytes.join(','), error, comma, startRd, flip]); // eslint-disable-line

  return (
    <div className="space-y-4">
      <Card title="8b/10b encoder input">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label htmlFor="enc-hex" className="label">Data bytes (hex)</label>
            <input id="enc-hex" className="input mono" value={hex} onChange={(e) => setHex(e.target.value)} aria-invalid={!!error} />
            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          </div>
          <Select label="Starting running disparity" value={startRd} options={[{ value: '-1', label: 'RD−' }, { value: '1', label: 'RD+' }]} onChange={setStartRd} />
          <div className="space-y-2">
            <Toggle label="Prepend K28.5 comma" checked={comma} onChange={setComma} />
            <NumberField label="Flip received bit (−1 = none)" value={flip} min={-1} step={1} onChange={(v) => setFlip(Number.isFinite(v) ? Math.max(-1, Math.round(v)) : -1)} />
          </div>
        </div>
      </Card>

      {r && (
        <>
          <Card title="Symbol table (transmission order a b c d e i │ f g h j)">
            <div tabIndex={0} className="overflow-x-auto">
              <table className="mono w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-1">Byte</th><th>Symbol</th><th>HGF EDCBA</th><th>RD in</th><th>6b (abcdei)</th><th>RD mid</th><th>4b (fghj)</th><th>RD out</th><th>10-bit code</th><th>Received / decoded</th>
                  </tr>
                </thead>
                <tbody>
                  {r.enc.map((e, i) => {
                    const d = r.dec[i];
                    return (
                      <tr key={i} className="border-t border-slate-200 dark:border-slate-800">
                        <td className="py-1">{toHex(e.input)}</td>
                        <td className={e.name.startsWith('K') ? 'font-semibold text-violet-700 dark:text-violet-400' : ''}>{e.name}</td>
                        <td>{e.input.toString(2).padStart(8, '0').replace(/^(...)/, '$1 ')}</td>
                        <td>{e.rdIn < 0 ? '−' : '+'}</td>
                        <td>{e.six}</td>
                        <td>{e.rdMid < 0 ? '−' : '+'}</td>
                        <td>{e.four}</td>
                        <td>{e.rdOut < 0 ? '−' : '+'}</td>
                        <td>{e.code}</td>
                        <td className={d?.status === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                          {d ? (d.status === 'invalid' ? `${d.code} ✗ invalid code` : d.status === 'disparity' ? `${d.d!.name} ✗ disparity error` : `${d.d!.name} = ${toHex(d.d!.byte)} ✓`) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Serial stream and running disparity">
            <div tabIndex={0} className="overflow-x-auto">
              <svg width={r.stream.length * 9 + 20} height={150} role="img" aria-label="8b/10b serial waveform and running disparity" className="text-slate-700 dark:text-slate-300">
                {[...r.rx].map((_c, i) => (
                  <g key={i}>
                    {i % 10 === 0 && <line x1={i * 9 + 10} x2={i * 9 + 10} y1={0} y2={150} stroke="currentColor" strokeOpacity={0.25} />}
                    {i === flip && <rect x={i * 9 + 10} y={4} width={9} height={40} fill="#ef4444" fillOpacity={0.25} />}
                  </g>
                ))}
                <path d={[...r.rx].map((c, i) => `${i === 0 ? 'M' : 'L'}${i * 9 + 10} ${c === '1' ? 10 : 40} L${(i + 1) * 9 + 10} ${c === '1' ? 10 : 40}`).join(' ')} fill="none" stroke="#0284c7" strokeWidth={2} />
                <line x1={10} x2={r.stream.length * 9 + 10} y1={100} y2={100} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" />
                <path d={r.rdPlot.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i + 1) * 9 + 10} ${100 - v * 12}`).join(' ')} fill="none" stroke="#16a34a" strokeWidth={2} />
                <text x={12} y={60} fontSize={10} className="svg-text">line</text>
                <text x={12} y={140} fontSize={10} className="svg-text">cumulative (1s − 0s)</text>
              </svg>
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Stat label="Longest run of equal bits" value={r.run} tone={r.run <= 5 ? 'good' : 'bad'} hint="8b/10b guarantees ≤ 5" />
              <Stat label="Final disparity" value={r.rdPlot[r.rdPlot.length - 1] ?? 0} hint="bounded: DC balanced" />
              <Stat label="Efficiency" value="80 %" hint="8 data bits per 10 line bits" />
            </div>
          </Card>
        </>
      )}

      <Callout kind="PRINCIPLE">
        8b/10b maps each byte to a 10-bit symbol chosen from two variants so the running disparity (ones minus zeros) stays within ±1 symbol. This keeps the line DC-balanced (needed for AC-coupled differential links), guarantees frequent transitions for clock-data recovery, and leaves unused codes so many single-bit errors are detected immediately as invalid symbols or disparity violations. K28.5 contains the comma pattern 0011111 / 1100000 used for symbol alignment. Used by USB 3.x Gen 1 (5 Gbps), CoaXPress and PCIe 1/2.
      </Callout>
      <Callout kind="NOTE">
        USB 3.2 Gen 2 and USB4 instead use 128b/132b: a 4-bit block header plus 128 scrambled payload bits (≈97 % efficiency). DC balance and transition density then come from the scrambler statistically rather than from a code table, which is why it is not simulated bit-exactly here.
      </Callout>
    </div>
  );
}

export default function UsbSim() {
  const [tab, setTab] = useState<'usb2' | '8b10b'>('usb2');
  return (
    <div>
      <Tabs tabs={[{ value: 'usb2', label: 'USB 2.0: bit stuffing + NRZI + clock recovery' }, { value: '8b10b', label: 'USB 3.x Gen 1: 8b/10b' }]} value={tab} onChange={setTab} />
      {tab === 'usb2' ? <Usb2 /> : <EightBTenB />}
    </div>
  );
}
