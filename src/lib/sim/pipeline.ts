/**
 * Discrete-time acquisition pipeline model:
 * Camera(s) → camera frame buffer → shared link → host RAM buffer → processing → write queue → disk.
 * Pure functions; the UI calls `stepPipeline` repeatedly.
 * Simplified model: frames are atomic units, the link is shared fairly (water-filling)
 * between cameras with queued data, processing is a single worker, disk writes sequentially.
 */
import { ValidationError } from '../units';

export interface PipelineParams {
  cameras: number;
  frameMB: number;
  fps: number;
  linkMBps: number;
  cameraBufferFrames: number;
  hostBufferFrames: number;
  processMs: number;
  diskMBps: number;
  record: boolean;
  writeQueueFrames: number;
}

export interface PipelineCounters {
  generated: number;
  camDropped: number;
  linkCompleted: number;
  transmitted: number;
  hostDropped: number;
  processed: number;
  writeDropped: number;
  written: number;
}

export interface PipelineState {
  t: number; // ms
  genAcc: number[];
  camQueue: number[];
  camTxMB: number[];
  hostQueue: number;
  procRemainingMs: number;
  writeQueue: number;
  writeProgressMB: number;
  linkBusyMs: number;
  procBusyMs: number;
  diskBusyMs: number;
  c: PipelineCounters;
}

export function validateParams(p: PipelineParams) {
  if (!Number.isInteger(p.cameras) || p.cameras < 1 || p.cameras > 16) throw new ValidationError('Cameras must be 1–16.');
  for (const [k, v] of [['Frame size', p.frameMB], ['Frame rate', p.fps], ['Link throughput', p.linkMBps], ['Disk throughput', p.diskMBps]] as const)
    if (!(v > 0) || !Number.isFinite(v)) throw new ValidationError(`${k} must be > 0.`);
  if (!(p.processMs >= 0)) throw new ValidationError('Processing time must be ≥ 0.');
  for (const [k, v] of [['Camera buffer', p.cameraBufferFrames], ['Host buffer', p.hostBufferFrames], ['Write queue', p.writeQueueFrames]] as const)
    if (!Number.isInteger(v) || v < 1) throw new ValidationError(`${k} must be a whole number ≥ 1.`);
}

export function initPipeline(p: PipelineParams): PipelineState {
  return {
    t: 0,
    genAcc: Array(p.cameras).fill(0),
    camQueue: Array(p.cameras).fill(0),
    camTxMB: Array(p.cameras).fill(0),
    hostQueue: 0,
    procRemainingMs: 0,
    writeQueue: 0,
    writeProgressMB: 0,
    linkBusyMs: 0,
    procBusyMs: 0,
    diskBusyMs: 0,
    c: { generated: 0, camDropped: 0, linkCompleted: 0, transmitted: 0, hostDropped: 0, processed: 0, writeDropped: 0, written: 0 },
  };
}

export function stepPipeline(prev: PipelineState, p: PipelineParams, dtMs: number): PipelineState {
  const s: PipelineState = { ...prev, genAcc: [...prev.genAcc], camQueue: [...prev.camQueue], camTxMB: [...prev.camTxMB], c: { ...prev.c } };
  const n = p.cameras;
  // resize if camera count changed
  while (s.genAcc.length < n) { s.genAcc.push(0); s.camQueue.push(0); s.camTxMB.push(0); }
  s.genAcc.length = s.camQueue.length = s.camTxMB.length = n;

  // 1. generation
  for (let i = 0; i < n; i++) {
    s.genAcc[i] += (p.fps * dtMs) / 1000;
    while (s.genAcc[i] >= 1) {
      s.genAcc[i] -= 1;
      s.c.generated++;
      if (s.camQueue[i] < p.cameraBufferFrames) s.camQueue[i]++;
      else s.c.camDropped++;
    }
  }

  // 2. shared link, water-filling between cameras with data
  let budget = (p.linkMBps * dtMs) / 1000;
  const linkBudget = budget;
  for (let round = 0; round < 8 && budget > 1e-12; round++) {
    const active = s.camQueue.map((q, i) => (q > 0 ? i : -1)).filter((i) => i >= 0);
    if (!active.length) break;
    const share = budget / active.length;
    for (const i of active) {
      let give = share;
      while (give > 1e-12 && s.camQueue[i] > 0) {
        const need = p.frameMB - s.camTxMB[i];
        const use = Math.min(need, give);
        s.camTxMB[i] += use;
        give -= use;
        budget -= use;
        if (s.camTxMB[i] >= p.frameMB - 1e-12) {
          s.camTxMB[i] = 0;
          s.camQueue[i]--;
          s.c.linkCompleted++;
          if (s.hostQueue < p.hostBufferFrames) { s.hostQueue++; s.c.transmitted++; }
          else s.c.hostDropped++;
        }
      }
    }
  }
  s.linkBusyMs += linkBudget > 0 ? ((linkBudget - budget) / linkBudget) * dtMs : 0;

  // 3. processing (single worker)
  let tBudget = dtMs;
  let procUsed = 0;
  let guard = 0;
  while (guard++ < 100000) {
    if (s.procRemainingMs > 0) {
      const use = Math.min(s.procRemainingMs, tBudget);
      s.procRemainingMs -= use; tBudget -= use; procUsed += use;
      if (s.procRemainingMs <= 1e-12) { s.procRemainingMs = 0; finishProcessing(s, p); }
      else break;
    }
    if (s.hostQueue > 0 && (tBudget > 1e-12 || p.processMs === 0)) {
      s.hostQueue--;
      if (p.processMs === 0) { finishProcessing(s, p); continue; }
      s.procRemainingMs = p.processMs;
    } else break;
  }
  s.procBusyMs += procUsed;

  // 4. disk
  let dBudget = (p.diskMBps * dtMs) / 1000;
  const dTotal = dBudget;
  while (dBudget > 1e-12 && s.writeQueue > 0) {
    const need = p.frameMB - s.writeProgressMB;
    const use = Math.min(need, dBudget);
    s.writeProgressMB += use; dBudget -= use;
    if (s.writeProgressMB >= p.frameMB - 1e-12) { s.writeProgressMB = 0; s.writeQueue--; s.c.written++; }
  }
  s.diskBusyMs += dTotal > 0 ? ((dTotal - dBudget) / dTotal) * dtMs : 0;

  s.t = prev.t + dtMs;
  return s;
}

function finishProcessing(s: PipelineState, p: PipelineParams) {
  s.c.processed++;
  if (!p.record) return;
  if (s.writeQueue < p.writeQueueFrames) s.writeQueue++;
  else s.c.writeDropped++;
}

export interface StageAnalysis { stage: 'Link' | 'Processing' | 'Disk'; demand: number; capacity: number; utilisation: number; unit: string }

/** Steady-state utilisation of each shared stage. ≥ 1 means a bottleneck: queues grow until frames drop. */
export function analyzePipeline(p: PipelineParams): { stages: StageAnalysis[]; bottleneck: StageAnalysis | null } {
  const framesPerS = p.cameras * p.fps;
  const demandMB = framesPerS * p.frameMB;
  const stages: StageAnalysis[] = [
    { stage: 'Link', demand: demandMB, capacity: p.linkMBps, utilisation: demandMB / p.linkMBps, unit: 'MB/s' },
    { stage: 'Processing', demand: framesPerS, capacity: p.processMs > 0 ? 1000 / p.processMs : Infinity, utilisation: (framesPerS * p.processMs) / 1000, unit: 'frames/s' },
  ];
  if (p.record) stages.push({ stage: 'Disk', demand: demandMB, capacity: p.diskMBps, utilisation: demandMB / p.diskMBps, unit: 'MB/s' });
  const worst = stages.reduce((a, b) => (b.utilisation > a.utilisation ? b : a));
  return { stages, bottleneck: worst.utilisation >= 1 ? worst : null };
}

export function runPipeline(p: PipelineParams, durationMs: number, dtMs = 1): PipelineState {
  validateParams(p);
  let s = initPipeline(p);
  for (let t = 0; t < durationMs; t += dtMs) s = stepPipeline(s, p, dtMs);
  return s;
}
