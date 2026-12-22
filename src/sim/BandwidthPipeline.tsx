import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Card, Slider, Select, Toggle, Stat, NumberField, ModelNote, Callout } from '../components/ui';
import { initPipeline, stepPipeline, analyzePipeline, validateParams, type PipelineParams, type PipelineState } from '../lib/sim/pipeline';
import { PIXEL_FORMATS, frameSizeForFormat } from '../lib/pixelFormats';

interface UiParams extends Omit<PipelineParams, 'frameMB'> {
  sizeMode: 'mb' | 'res';
  frameMB: number;
  width: number;
  height: number;
  format: string;
}

const PRESETS: { name: string; desc: string; p: Partial<UiParams> }[] = [
  { name: 'Balanced', desc: 'All stages below 100 % utilisation.', p: { cameras: 1, sizeMode: 'res', width: 2448, height: 2048, format: 'Mono8', fps: 30, linkMBps: 380, cameraBufferFrames: 4, hostBufferFrames: 8, processMs: 20, diskMBps: 500, record: true, writeQueueFrames: 16 } },
  { name: 'Link bottleneck', desc: '5 MP Mono8 at 60 fps on GigE (≈115 MB/s usable).', p: { cameras: 1, sizeMode: 'res', width: 2448, height: 2048, format: 'Mono8', fps: 60, linkMBps: 115, cameraBufferFrames: 4, hostBufferFrames: 8, processMs: 5, diskMBps: 1000, record: false, writeQueueFrames: 16 } },
  { name: 'Processing bottleneck', desc: 'Algorithm takes 45 ms per frame at 30 fps.', p: { cameras: 1, sizeMode: 'res', width: 2448, height: 2048, format: 'Mono8', fps: 30, linkMBps: 380, cameraBufferFrames: 4, hostBufferFrames: 10, processMs: 45, diskMBps: 1000, record: false, writeQueueFrames: 16 } },
  { name: 'Disk bottleneck', desc: 'Recording 150 MB/s of raw frames to a 120 MB/s HDD.', p: { cameras: 1, sizeMode: 'res', width: 2448, height: 2048, format: 'Mono8', fps: 30, linkMBps: 380, cameraBufferFrames: 4, hostBufferFrames: 8, processMs: 10, diskMBps: 120, record: true, writeQueueFrames: 20 } },
  { name: '4 cameras on one link', desc: 'Four USB3 cameras behind one xHCI controller.', p: { cameras: 4, sizeMode: 'res', width: 2448, height: 2048, format: 'Mono8', fps: 25, linkMBps: 380, cameraBufferFrames: 3, hostBufferFrames: 16, processMs: 5, diskMBps: 1500, record: false, writeQueueFrames: 32 } },
];

const DEFAULT: UiParams = { ...(PRESETS[0].p as UiParams), frameMB: 5 };

interface Point { t: number; camera: number; host: number; write: number }

function toSim(u: UiParams): PipelineParams {
  const frameMB = u.sizeMode === 'mb' ? u.frameMB : frameSizeForFormat(Math.max(1, Math.round(u.width)), Math.max(1, Math.round(u.height)), u.format).frameBytes / 1e6;
  return { cameras: u.cameras, frameMB, fps: u.fps, linkMBps: u.linkMBps, cameraBufferFrames: u.cameraBufferFrames, hostBufferFrames: u.hostBufferFrames, processMs: u.processMs, diskMBps: u.diskMBps, record: u.record, writeQueueFrames: u.writeQueueFrames };
}

function Fill({ value, cap, label }: { value: number; cap: number; label: string }) {
  const pct = Math.min(100, (value / cap) * 100);
  const color = pct >= 100 ? 'bg-red-500' : pct > 70 ? 'bg-amber-500' : 'bg-sky-500';
  return (
    <div>
      <div className="flex justify-between text-[10px] text-slate-500"><span>{label}</span><span className="mono">{value.toFixed(value % 1 ? 1 : 0)}/{cap}</span></div>
      <div className="h-2 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={value}>
        <div className={`h-full ${color} transition-[width]`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StageBox({ title, children, highlight }: { title: string; children: React.ReactNode; highlight?: boolean }) {
  return (
    <div className={`min-w-[150px] flex-1 rounded-lg border p-3 ${highlight ? 'border-red-500 bg-red-50 dark:bg-red-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
        {title}
        {highlight && <span className="chip border-red-400 text-red-700 dark:text-red-300">bottleneck</span>}
      </div>
      <div className="space-y-1.5 text-[11px]">{children}</div>
    </div>
  );
}

const Arrow = () => <div className="hidden self-center text-slate-400 2xl:block" aria-hidden>→</div>;

export default function BandwidthPipeline() {
  const [u, setU] = useState<UiParams>(DEFAULT);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [state, setState] = useState<PipelineState>(() => initPipeline(toSim(DEFAULT)));
  const [history, setHistory] = useState<Point[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  let simParams: PipelineParams | null = null;
  let error: string | null = null;
  try {
    simParams = toSim(u);
    validateParams(simParams);
  } catch (e) {
    error = (e as Error).message;
    simParams = null;
  }
  const paramsRef = useRef(simParams);
  paramsRef.current = simParams;

  const analysis = useMemo(() => (simParams ? analyzePipeline(simParams) : null), [JSON.stringify(simParams)]); // eslint-disable-line

  const advance = useCallback((simMs: number) => {
    const p = paramsRef.current;
    if (!p) return;
    let s = stateRef.current;
    const pts: Point[] = [];
    for (let i = 0; i < simMs; i++) {
      s = stepPipeline(s, p, 1);
      if (Math.round(s.t) % 20 === 0) pts.push({ t: s.t / 1000, camera: s.camQueue.reduce((a, b) => a + b, 0), host: s.hostQueue, write: s.writeQueue });
    }
    stateRef.current = s;
    setState(s);
    if (pts.length) setHistory((h) => [...h, ...pts].slice(-400));
  }, []);

  useEffect(() => {
    if (!running || error) return;
    const id = window.setInterval(() => advance(Math.round(50 * speed)), 50);
    return () => window.clearInterval(id);
  }, [running, speed, advance, error]);

  const reset = () => {
    setRunning(false);
    if (simParams) {
      const s = initPipeline(simParams);
      stateRef.current = s;
      setState(s);
    }
    setHistory([]);
  };

  const set = <K extends keyof UiParams>(k: K, v: UiParams[K]) => setU((p) => ({ ...p, [k]: v }));
  const applyPreset = (i: number) => {
    const next = { ...u, ...PRESETS[i].p } as UiParams;
    setU(next);
    setRunning(false);
    const s = initPipeline(toSim(next));
    stateRef.current = s;
    setState(s);
    setHistory([]);
  };

  const p = simParams;
  const sec = state.t / 1000;
  const c = state.c;
  const rate = (n: number) => (sec > 0 ? n / sec : 0);
  const bottleneck = analysis?.bottleneck?.stage;
  const util = (stage: string) => analysis?.stages.find((s) => s.stage === stage);
  const camQ = state.camQueue.reduce((a, b) => a + b, 0);
  const totalDropped = c.camDropped + c.hostDropped + c.writeDropped;

  return (
    <div className="space-y-4">
      <Card title="Presets">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((pr, i) => (
            <button key={pr.name} className="btn" onClick={() => applyPreset(i)} title={pr.desc}>{pr.name}</button>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card title="Configuration">
          <div className="space-y-3">
            <Slider label="Cameras" value={u.cameras} min={1} max={8} onChange={(v) => set('cameras', v)} />
            <Select label="Frame size from" value={u.sizeMode} options={[{ value: 'res', label: 'Resolution + pixel format' }, { value: 'mb', label: 'Frame size in MB' }]} onChange={(v) => set('sizeMode', v)} />
            {u.sizeMode === 'mb' ? (
              <NumberField label="Frame size" unit="MB" value={u.frameMB} min={0.01} onChange={(v) => set('frameMB', v)} />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Width" unit="px" value={u.width} min={1} step={1} onChange={(v) => set('width', v)} />
                <NumberField label="Height" unit="px" value={u.height} min={1} step={1} onChange={(v) => set('height', v)} />
                <div className="col-span-2">
                  <Select label="Pixel format" value={u.format} options={PIXEL_FORMATS.map((f) => ({ value: f.id, label: f.label }))} onChange={(v) => set('format', v)} />
                </div>
              </div>
            )}
            <Slider label="Frame rate per camera" value={u.fps} min={1} max={200} unit="fps" onChange={(v) => set('fps', v)} />
            <Slider label="Link usable throughput (shared)" value={u.linkMBps} min={10} max={2000} step={5} unit="MB/s" log onChange={(v) => set('linkMBps', v)} />
            <Slider label="Camera buffer" value={u.cameraBufferFrames} min={1} max={32} unit="frames" onChange={(v) => set('cameraBufferFrames', v)} />
            <Slider label="Host RAM buffer" value={u.hostBufferFrames} min={1} max={64} unit="frames" onChange={(v) => set('hostBufferFrames', v)} />
            <Slider label="Processing time" value={u.processMs} min={0} max={200} step={0.5} unit="ms/frame" onChange={(v) => set('processMs', v)} />
            <Toggle label="Record to disk" checked={u.record} onChange={(v) => set('record', v)} />
            {u.record && (
              <>
                <Slider label="Disk sustained write" value={u.diskMBps} min={10} max={4000} step={5} unit="MB/s" log onChange={(v) => set('diskMBps', v)} />
                <Slider label="Write queue" value={u.writeQueueFrames} min={1} max={128} unit="frames" onChange={(v) => set('writeQueueFrames', v)} />
              </>
            )}
            {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
          </div>
        </Card>

        <div className="space-y-4">
          <Card
            title={`Simulated time ${sec.toFixed(2)} s`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn-primary" disabled={!!error} onClick={() => setRunning((r) => !r)}>{running ? 'Pause' : 'Run'}</button>
                <button className="btn" disabled={!!error || running} onClick={() => advance(100)}>Step 100 ms</button>
                <button className="btn" onClick={reset}>Reset</button>
                <label className="flex items-center gap-1 text-xs">
                  Speed
                  <select className="input w-auto py-1" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Simulation speed">
                    {[0.25, 0.5, 1, 2, 5, 10].map((s) => <option key={s} value={s}>{s}×</option>)}
                  </select>
                </label>
              </div>
            }
          >
            <div className="flex flex-wrap gap-2">
              <StageBox title={`Camera${u.cameras > 1 ? `s ×${u.cameras}` : ''} + buffer`}>
                <div>Generated: <span className="mono">{c.generated}</span> ({rate(c.generated).toFixed(1)} fps)</div>
                {state.camQueue.map((q, i) => <Fill key={i} value={q} cap={p?.cameraBufferFrames ?? 1} label={`Cam ${i + 1} buffer`} />)}
                <div className={c.camDropped ? 'font-semibold text-red-600' : ''}>Dropped (buffer full): <span className="mono">{c.camDropped}</span></div>
              </StageBox>
              <Arrow />
              <StageBox title="Interface link" highlight={bottleneck === 'Link'}>
                <div>Demand: <span className="mono">{util('Link')?.demand.toFixed(0)} MB/s</span></div>
                <div>Capacity: <span className="mono">{u.linkMBps} MB/s</span></div>
                <div>Utilisation (calc): <span className="mono">{((util('Link')?.utilisation ?? 0) * 100).toFixed(0)} %</span></div>
                <div>Busy (sim): <span className="mono">{sec ? ((state.linkBusyMs / state.t) * 100).toFixed(0) : 0} %</span></div>
                <div>Delivered: <span className="mono">{rate(c.linkCompleted).toFixed(1)} fps</span></div>
              </StageBox>
              <Arrow />
              <StageBox title="Host RAM (DMA buffers)">
                <Fill value={state.hostQueue} cap={p?.hostBufferFrames ?? 1} label="Queued frames" />
                <div className={c.hostDropped ? 'font-semibold text-red-600' : ''}>Dropped (no free buffer): <span className="mono">{c.hostDropped}</span></div>
              </StageBox>
              <Arrow />
              <StageBox title="Processing" highlight={bottleneck === 'Processing'}>
                <div>Capacity: <span className="mono">{u.processMs > 0 ? (1000 / u.processMs).toFixed(1) : '∞'} fps</span></div>
                <div>Utilisation (calc): <span className="mono">{((util('Processing')?.utilisation ?? 0) * 100).toFixed(0)} %</span></div>
                <div>Processed: <span className="mono">{c.processed}</span> ({rate(c.processed).toFixed(1)} fps)</div>
              </StageBox>
              {u.record && (
                <>
                  <Arrow />
                  <StageBox title="Disk write" highlight={bottleneck === 'Disk'}>
                    <Fill value={state.writeQueue} cap={p?.writeQueueFrames ?? 1} label="Write queue" />
                    <div>Written: <span className="mono">{(rate(c.written) * (p?.frameMB ?? 0)).toFixed(0)} MB/s</span></div>
                    <div className={c.writeDropped ? 'font-semibold text-red-600' : ''}>Dropped: <span className="mono">{c.writeDropped}</span></div>
                  </StageBox>
                </>
              )}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              <Stat label="Frame size" value={`${(p?.frameMB ?? 0).toFixed(3)} MB`} />
              <Stat label="Total demand" value={`${((p?.frameMB ?? 0) * u.fps * u.cameras).toFixed(1)} MB/s`} />
              <Stat label="Dropped frames" value={totalDropped} tone={totalDropped ? 'bad' : 'good'} hint={c.generated ? `${((totalDropped / c.generated) * 100).toFixed(1)} % of generated` : undefined} />
              <Stat label="Steady-state verdict" value={bottleneck ? `${bottleneck} limited` : 'Sustainable'} tone={bottleneck ? 'bad' : 'good'} />
            </div>
          </Card>

          <Card title="Queue depth over time (frames)">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} />
                  <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Number(v).toFixed(1)} s`} fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip formatter={(v) => String(v)} labelFormatter={(v) => `${Number(v).toFixed(2)} s`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="stepAfter" dataKey="camera" name="Camera buffers (sum)" stroke="#0284c7" dot={false} isAnimationActive={false} />
                  <Line type="stepAfter" dataKey="host" name="Host buffer" stroke="#f97316" dot={false} isAnimationActive={false} />
                  {u.record && <Line type="stepAfter" dataKey="write" name="Write queue" stroke="#16a34a" dot={false} isAnimationActive={false} />}
                </LineChart>
              </ResponsiveContainer>
            </div>
            {camQ === 0 && history.length === 0 && <p className="text-xs text-slate-500">Press Run or Step to start the simulation.</p>}
          </Card>
        </div>
      </div>

      <Callout kind="PRINCIPLE">
        A pipeline sustains its input only if every stage has utilisation below 100 %. Buffers absorb short bursts (e.g. simultaneous hardware triggers) but cannot fix a sustained deficit: the queue in front of the slowest stage grows until it is full, and from then on frames are dropped at that point at a rate equal to the deficit. The stage where drops appear tells you where to look: camera-side drops → link bandwidth; host-side drops → processing or too few acquisition buffers; write-queue drops → disk throughput.
      </Callout>
      <ModelNote>
        1 ms time steps; frames are atomic; link capacity is shared fairly between cameras that have data (real USB/GigE arbitration, packet resends, interrupt moderation and DMA latency are not modelled); processing is a single worker thread; disk throughput is constant (no cache or throttling). Throughput figures are user inputs — use measured values from your hardware.
      </ModelNote>
    </div>
  );
}
