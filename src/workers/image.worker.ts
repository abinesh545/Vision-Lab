/// <reference lib="webworker" />
import { runPipeline, type Step } from './pipeline';

self.onmessage = (e: MessageEvent<{ id: number; width: number; height: number; data: Uint8ClampedArray; steps: Step[] }>) => {
  const { id, width, height, data, steps } = e.data;
  try {
    const r = runPipeline({ width, height, data }, steps);
    (self as unknown as Worker).postMessage({ id, ok: true, width: r.image.width, height: r.image.height, data: r.image.data, log: r.log, blobs: r.blobs }, [r.image.data.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (err as Error).message });
  }
};
