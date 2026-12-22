import { useState } from 'react';
import { Link } from 'react-router-dom';
import { chapterById } from '../content';
import { Card, PageHeader } from '../components/ui';

type Cat = 'Physical' | 'Electrical signal' | 'Digital representation' | 'Hardware processing' | 'Firmware' | 'Communication protocol' | 'OS driver' | 'SDK' | 'Application';

const CAT_COLORS: Record<Cat, string> = {
  Physical: '#0ea5e9',
  'Electrical signal': '#f59e0b',
  'Digital representation': '#10b981',
  'Hardware processing': '#8b5cf6',
  Firmware: '#ec4899',
  'Communication protocol': '#6366f1',
  'OS driver': '#ef4444',
  SDK: '#14b8a6',
  Application: '#64748b',
};

interface Node {
  id: string;
  label: string;
  cat: Cat;
  where: 'Scene' | 'Camera' | 'Link' | 'Host';
  input: string;
  output: string;
  what: string;
  failure: string;
  chapter: string;
  section?: string;
}

const NODES: Node[] = [
  { id: 'object', label: 'Physical object', cat: 'Physical', where: 'Scene', input: 'Incident illumination (photons, spectrum, direction, polarisation)', output: 'Reflected / transmitted / scattered light', what: 'Surface material, geometry and finish decide how much light returns toward the lens and in which directions (specular vs diffuse).', failure: 'Glare, low contrast, transparent or black parts', chapter: 'm02' },
  { id: 'light', label: 'Reflected light', cat: 'Physical', where: 'Scene', input: 'Illumination interacting with the surface', output: 'Radiance field entering the lens aperture', what: 'Electromagnetic waves carrying spatial intensity and spectral information; only rays within the lens acceptance cone contribute.', failure: 'Ambient light, flicker, specular hotspots', chapter: 'm01', section: 'reflection' },
  { id: 'lens', label: 'Lens', cat: 'Physical', where: 'Camera', input: 'Light rays from the object', output: 'Focused optical image on the sensor plane', what: 'Refraction at glass surfaces forms a real, inverted image; aperture sets brightness and depth of field; aberrations and diffraction limit sharpness (MTF).', failure: 'Defocus, distortion, vignetting, insufficient resolving power', chapter: 'm03', section: 'image-formation' },
  { id: 'sensor', label: 'Image sensor', cat: 'Physical', where: 'Camera', input: 'Optical irradiance pattern', output: 'Array of photosite charges', what: 'CMOS/CCD die with microlenses, colour filters and a photodiode array; global or rolling shutter controls when integration starts and stops.', failure: 'Rolling-shutter skew, saturation, dead pixels', chapter: 'm06', section: 'cmos' },
  { id: 'photodiode', label: 'Photodiode', cat: 'Electrical signal', where: 'Camera', input: 'Photons (count × QE)', output: 'Accumulated electrons (charge)', what: 'Photoelectric effect in silicon generates electron–hole pairs; electrons collect in the potential well up to the full-well capacity.', failure: 'Shot noise at low light, full-well clipping, dark current at high temperature', chapter: 'm06', section: 'photodiode' },
  { id: 'analog', label: 'Analog signal', cat: 'Electrical signal', where: 'Camera', input: 'Charge on sense node', output: 'Voltage, amplified by analog gain', what: 'Charge-to-voltage conversion (µV/e⁻), source follower, correlated double sampling and programmable gain amplifier.', failure: 'Read noise, gain-amplified noise, fixed-pattern noise', chapter: 'm06', section: 'analog-chain' },
  { id: 'adc', label: 'ADC', cat: 'Hardware processing', where: 'Camera', input: 'Analog voltage (0…V_ref)', output: 'N-bit digital number (DN)', what: 'Column-parallel ADCs quantise each pixel voltage into 8–16-bit codes; LSB = V_ref/2^N.', failure: 'Clipping, quantisation, black-level offset', chapter: 'm07', section: 'adc-architecture' },
  { id: 'raw', label: 'RAW pixel data', cat: 'Digital representation', where: 'Camera', input: 'ADC codes in readout order', output: 'Mono or Bayer samples in a pixel format (Mono12p, BayerRG8…)', what: 'One value per photosite; for colour sensors each value is filtered by one CFA colour. Packing decides how bits map to bytes.', failure: 'Wrong Bayer phase, wrong packing assumption', chapter: 'm08', section: 'raw-bayer' },
  { id: 'isp', label: 'ISP', cat: 'Hardware processing', where: 'Camera', input: 'RAW samples', output: 'Corrected / demosaiced / colour-converted pixels', what: 'Black level, defect correction, white balance, demosaicing, CCM, gamma, LUTs — in camera FPGA/ISP or on the host.', failure: 'Colour casts, zipper artefacts, unintended gamma in measurement images', chapter: 'm09', section: 'isp-pipeline' },
  { id: 'framebuf', label: 'Frame buffer', cat: 'Hardware processing', where: 'Camera', input: 'Pixel stream', output: 'Buffered frames awaiting transmission', what: 'DRAM in the camera decouples sensor readout rate from link rate and absorbs bursts; enables packet resend.', failure: 'Overflow → dropped frames when link is slower than sensor', chapter: 'm17', section: 'frame-buffer' },
  { id: 'firmware', label: 'Camera firmware', cat: 'Firmware', where: 'Camera', input: 'GenICam register writes, triggers', output: 'Sensor configuration, streaming control, events', what: 'Microcontroller/soft-core firmware implements the GenICam feature map (XML), trigger logic, I/O and protocol state machines.', failure: 'Outdated firmware, feature limits, inconsistent states', chapter: 'm17' },
  { id: 'commctrl', label: 'Comm. controller', cat: 'Communication protocol', where: 'Camera', input: 'Frames + control responses', output: 'Packets (USB3 Vision bulk / GVSP UDP)', what: 'USB device controller or Ethernet MAC packetises payload with leaders/trailers, sequence IDs and CRC.', failure: 'Packet size/MTU mismatch, protocol errors', chapter: 'm17', section: 'interface-controllers' },
  { id: 'phy', label: 'PHY', cat: 'Electrical signal', where: 'Camera', input: 'Parallel bytes', output: 'Serialised, line-coded differential signals', what: 'SerDes, 8b/10b or 128b/132b encoding, scrambling, pre-emphasis; drives the cable.', failure: 'Signal integrity, EMI, link-speed fallback', chapter: 'm18', section: 'phy' },
  { id: 'cable', label: 'USB / Ethernet cable', cat: 'Physical', where: 'Link', input: 'Differential voltages', output: 'Attenuated, dispersed waveform at far end', what: 'Twisted/shielded differential pairs carry electromagnetic waves; electrons drift slowly — the signal propagates at ~0.6–0.8 c.', failure: 'Long/passive cables, poor shielding, connectors', chapter: 'm18', section: 'differential-signaling' },
  { id: 'hostphy', label: 'Host PHY', cat: 'Electrical signal', where: 'Host', input: 'Degraded analog waveform', output: 'Recovered bits', what: 'Equaliser (CTLE/DFE), clock-and-data recovery (PLL/CDR), deserialiser, decoder and descrambler recover the bitstream.', failure: 'Bit errors, CRC failures, link retraining', chapter: 'm18', section: 'phy' },
  { id: 'hostctrl', label: 'Host ctrl (xHCI/NIC)', cat: 'Communication protocol', where: 'Host', input: 'Decoded packets', output: 'Transfer completions / received frames', what: 'xHCI schedules USB transfers via TRB rings; a NIC filters Ethernet frames, offloads checksums and coalesces interrupts.', failure: 'Shared controller bandwidth, ring/receive-buffer exhaustion', chapter: 'm18', section: 'xhci' },
  { id: 'dma', label: 'DMA', cat: 'Hardware processing', where: 'Host', input: 'Packet payload', output: 'Bytes written into RAM buffers without CPU copy', what: 'Bus-master DMA over PCIe writes directly into pre-registered (pinned) host buffers.', failure: 'IOMMU/power settings, buffer not available', chapter: 'm18', section: 'dma' },
  { id: 'ram', label: 'RAM', cat: 'Digital representation', where: 'Host', input: 'DMA writes', output: 'Image buffer: base pointer, width, height, stride, pixel format', what: 'Contiguous (or scatter-gather) buffers holding the frame; stride may include padding.', failure: 'Stride/format misinterpretation, memory pressure', chapter: 'm11', section: 'pixel-buffers' },
  { id: 'driver', label: 'Device driver', cat: 'OS driver', where: 'Host', input: 'Hardware events, IRPs/URBs, socket packets', output: 'Kernel → user-space buffers & events', what: 'USB3 Vision kernel driver or GigE filter driver reassembles frames, handles resend and timeouts.', failure: 'Wrong/generic driver, filter driver missing, power saving', chapter: 'm23', section: 'drivers' },
  { id: 'sdk', label: 'SDK / GenTL', cat: 'SDK', where: 'Host', input: 'Completed buffers, GenICam XML', output: 'Buffer objects, feature API, callbacks', what: 'GenTL producer + GenApi expose devices, features and buffer queues; vendor SDK wraps them (C/C++/.NET/Python).', failure: 'Buffer starvation, version mismatch, thread misuse', chapter: 'm23', section: 'sdk' },
  { id: 'app', label: 'Application', cat: 'Application', where: 'Host', input: 'Image buffers + metadata (timestamp, frame ID)', output: 'Processed jobs, UI, logging', what: 'C#/Python code acquires via callbacks or grab loops, transfers buffer ownership and queues work.', failure: 'Holding buffers too long, GC copies, UI-thread processing', chapter: 'm23', section: 'csharp-path' },
  { id: 'proc', label: 'Image processing', cat: 'Application', where: 'Host', input: 'Pixel data', output: 'Features: edges, blobs, contours, point clouds', what: 'Filtering, segmentation, edge/subpixel detection, matching, 3D processing.', failure: 'Lighting-sensitive thresholds, wrong colour order', chapter: 'm24', section: 'overview' },
  { id: 'measure', label: 'Measurement result', cat: 'Application', where: 'Host', input: 'Pixel-space features + calibration', output: 'World units with uncertainty, OK/NOK decision', what: 'Intrinsic/extrinsic calibration and homography map pixels to mm; uncertainty budget qualifies the result.', failure: 'Uncalibrated scale, perspective, temperature drift', chapter: 'm24', section: 'pixel-to-world' },
  { id: 'plc', label: 'PLC / Robot / Gantry', cat: 'Communication protocol', where: 'Host', input: 'Result telegram / coordinates', output: 'Physical action (reject, pick, sort)', what: 'Results go over PROFINET, EtherNet/IP, Modbus TCP or digital I/O with handshake and timing guarantees.', failure: 'Handshake timeouts, coordinate frame mismatch, latency', chapter: 'm25', section: 'integration' },
];

const LAYERS = [
  { n: 1, name: 'Physics & optics', check: 'Is the image correct by eye? Lighting, focus, aperture, glare, FOV.', nodes: ['object', 'light', 'lens'] },
  { n: 2, name: 'Sensor & analog', check: 'Exposure, gain, noise, saturation — inspect histogram, EMVA data.', nodes: ['sensor', 'photodiode', 'analog', 'adc'] },
  { n: 3, name: 'Digital pixel data', check: 'Pixel format, packing, Bayer phase, ISP settings, bit depth.', nodes: ['raw', 'isp', 'framebuf'] },
  { n: 4, name: 'Physical link', check: 'Cable, connector, link speed (SuperSpeed vs High-Speed, 1G vs 100M), errors.', nodes: ['phy', 'cable', 'hostphy'] },
  { n: 5, name: 'Protocol & host controller', check: 'Bandwidth, packet size/MTU, resend counters, shared controllers.', nodes: ['commctrl', 'hostctrl', 'dma'] },
  { n: 6, name: 'OS & driver', check: 'Correct driver, power management, NIC buffers, interrupt moderation.', nodes: ['driver', 'ram'] },
  { n: 7, name: 'SDK & application', check: 'Buffer count, callback duration, threading, ownership, exceptions.', nodes: ['firmware', 'sdk', 'app'] },
  { n: 8, name: 'Algorithm, calibration & integration', check: 'Calibration validity, uncertainty, timing/handshake to PLC/robot.', nodes: ['proc', 'measure', 'plc'] },
];

const COLS = 6;
const W = 150;
const H = 56;
const GX = 40;
const GY = 54;

function pos(i: number) {
  const row = Math.floor(i / COLS);
  const colRaw = i % COLS;
  const col = row % 2 === 0 ? colRaw : COLS - 1 - colRaw;
  return { x: 20 + col * (W + GX), y: 30 + row * (H + GY) };
}

export default function KnowledgeGraph() {
  const [sel, setSel] = useState<string>('photodiode');
  const node = NODES.find((n) => n.id === sel)!;
  const rows = Math.ceil(NODES.length / COLS);
  const vbW = 20 * 2 + COLS * W + (COLS - 1) * GX;
  const vbH = 30 + rows * (H + GY);
  const ch = chapterById.get(node.chapter);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Systems engineering map" subtitle="The complete data journey from a physical object to a PLC decision. Click any component to see its inputs, outputs, mechanism and failure modes, and jump to the technical explanation." />
      <div className="mb-3 flex flex-wrap gap-3 text-xs" aria-label="Legend">
        {(Object.keys(CAT_COLORS) as Cat[]).map((c) => (
          <span key={c} className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: CAT_COLORS[c] }} /> {c}
          </span>
        ))}
      </div>
      <div tabIndex={0} className="card overflow-x-auto p-2">
        <svg viewBox={`0 0 ${vbW} ${vbH}`} className="min-w-[760px]" role="group" aria-label="Data journey diagram">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="fill-slate-400" />
            </marker>
          </defs>
          {NODES.slice(0, -1).map((n, i) => {
            const a = pos(i);
            const b = pos(i + 1);
            const sameRow = a.y === b.y;
            const d = sameRow
              ? a.x < b.x
                ? `M${a.x + W},${a.y + H / 2} L${b.x - 2},${b.y + H / 2}`
                : `M${a.x},${a.y + H / 2} L${b.x + W + 2},${b.y + H / 2}`
              : `M${a.x + W / 2},${a.y + H} L${b.x + W / 2},${b.y - 2}`;
            return <path key={n.id} d={d} className="stroke-slate-400" strokeWidth={1.5} fill="none" markerEnd="url(#arr)" />;
          })}
          {NODES.map((n, i) => {
            const p = pos(i);
            const active = sel === n.id;
            return (
              <g
                key={n.id}
                transform={`translate(${p.x},${p.y})`}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={`${n.label} (${n.cat})`}
                onClick={() => setSel(n.id)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSel(n.id))}
                className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-sky-500"
              >
                <rect width={W} height={H} rx={8} className={active ? 'fill-sky-50 dark:fill-sky-950' : 'fill-white dark:fill-slate-900'} stroke={CAT_COLORS[n.cat]} strokeWidth={active ? 3 : 1.5} />
                <rect width={6} height={H} rx={3} fill={CAT_COLORS[n.cat]} />
                <text x={W / 2 + 3} y={H / 2 - 4} textAnchor="middle" className="svg-text" fontSize={13} fontWeight={600}>
                  {n.label.length > 20 ? n.label.slice(0, 19) + '…' : n.label}
                </text>
                <text x={W / 2 + 3} y={H / 2 + 13} textAnchor="middle" className="fill-slate-500" fontSize={10}>
                  {i + 1} · {n.where}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: CAT_COLORS[node.cat] }} />{node.label} <span className="font-normal text-slate-500">— {node.cat}</span></span>}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-[11px] font-semibold uppercase text-slate-500">Input</dt><dd>{node.input}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase text-slate-500">Output</dt><dd>{node.output}</dd></div>
            <div className="sm:col-span-2"><dt className="text-[11px] font-semibold uppercase text-slate-500">What happens</dt><dd>{node.what}</dd></div>
            <div className="sm:col-span-2"><dt className="text-[11px] font-semibold uppercase text-slate-500">Typical failure modes</dt><dd>{node.failure}</dd></div>
          </dl>
          {ch && (
            <Link className="btn-primary mt-4" to={`/learn/${ch.id}${node.section ? `?s=${node.section}` : ''}`}>
              Open Module {ch.module}: {ch.title} →
            </Link>
          )}
        </Card>
        <Card title="Where it lives">
          <ul className="space-y-1 text-sm">
            {(['Scene', 'Camera', 'Link', 'Host'] as const).map((w) => (
              <li key={w}>
                <span className="font-medium">{w}: </span>
                <span className="text-slate-600 dark:text-slate-400">{NODES.filter((n) => n.where === w).map((n) => n.label).join(' → ')}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Layered mental model for debugging hardware-to-software integration" className="mt-6">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Debug bottom-up. A layer can only be trusted once every layer below it is verified — a "software bug" is frequently a link-speed fallback or a wrong pixel format.</p>
        <div tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-[11px] uppercase text-slate-500"><th className="py-1">#</th><th>Layer</th><th>What to verify</th><th>Components</th></tr></thead>
            <tbody>
              {LAYERS.map((l) => (
                <tr key={l.n} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-1.5 pr-2 font-semibold">{l.n}</td>
                  <td className="pr-3 font-medium">{l.name}</td>
                  <td className="pr-3">{l.check}</td>
                  <td>
                    {l.nodes.map((id) => (
                      <button key={id} className="chip mb-1 mr-1 border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" onClick={() => { setSel(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                        {NODES.find((n) => n.id === id)!.label}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link to="/troubleshooting" className="mt-3 inline-block text-sm text-sky-700 hover:underline dark:text-sky-400">Open the troubleshooting guide →</Link>
      </Card>
    </div>
  );
}

export { NODES as SYSTEM_NODES };
