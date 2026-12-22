/** Image pipeline shared by the Web Worker and unit tests. */
import * as IP from '../lib/imageProcessing';

export type Step =
  | { op: 'gray' }
  | { op: 'channel'; ch: 0 | 1 | 2 }
  | { op: 'gaussian'; sigma: number }
  | { op: 'median'; size: number }
  | { op: 'threshold'; t: number; invert: boolean }
  | { op: 'otsu'; invert: boolean }
  | { op: 'adaptive'; block: number; C: number; invert: boolean }
  | { op: 'sobel' }
  | { op: 'canny'; low: number; high: number; sigma: number }
  | { op: 'morph'; kind: IP.MorphOp; size: number; iterations: number }
  | { op: 'contours'; minArea: number }
  | { op: 'resize'; scale: number }
  | { op: 'crop'; x: number; y: number; w: number; h: number };

export interface PipelineResult {
  image: IP.RGBA;
  log: string[];
  blobs?: IP.Blob[];
}

export function runPipeline(src: IP.RGBA, steps: Step[]): PipelineResult {
  let img: IP.RGBA = { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) };
  const log: string[] = [];
  let blobs: IP.Blob[] | undefined;
  for (const s of steps) {
    const t0 = performance.now();
    switch (s.op) {
      case 'gray': img = IP.grayToRGBA(IP.toGray(img)); break;
      case 'channel': img = IP.extractChannel(img, s.ch, false); break;
      case 'gaussian': img = IP.gaussianBlurRGBA(img, Math.max(0.1, s.sigma)); break;
      case 'median': img = IP.medianBlurRGBA(img, Math.max(3, s.size | 1)); break;
      case 'threshold': img = IP.grayToRGBA(IP.threshold(IP.toGray(img), s.t, s.invert)); break;
      case 'otsu': {
        const g = IP.toGray(img);
        const t = IP.otsuThreshold(g);
        log.push(`Otsu threshold = ${t}`);
        img = IP.grayToRGBA(IP.threshold(g, t, s.invert));
        break;
      }
      case 'adaptive': img = IP.grayToRGBA(IP.adaptiveThreshold(IP.toGray(img), Math.max(3, s.block | 1), s.C, s.invert)); break;
      case 'sobel': img = IP.grayToRGBA(IP.sobelImage(IP.toGray(img))); break;
      case 'canny': img = IP.grayToRGBA(IP.canny(IP.toGray(img), s.low, s.high, s.sigma)); break;
      case 'morph': img = IP.grayToRGBA(IP.morphology(IP.toGray(img), s.kind, Math.max(1, s.size | 1), Math.max(1, s.iterations))); break;
      case 'contours': {
        const bin = IP.toGray(img);
        const r = IP.connectedComponents(bin, s.minArea);
        blobs = r.blobs;
        const out = new Uint8ClampedArray(img.data.length);
        for (let i = 0; i < bin.data.length; i++) {
          const v = bin.data[i] ? 60 : 0;
          out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
          out[i * 4 + 3] = 255;
          if (r.boundary[i] && r.blobs.some((b) => b.label === r.labels[i])) { out[i * 4] = 0; out[i * 4 + 1] = 255; out[i * 4 + 2] = 90; }
        }
        img = { width: img.width, height: img.height, data: out };
        log.push(`${r.blobs.length} connected components ≥ ${s.minArea} px`);
        break;
      }
      case 'resize': img = IP.resize(img, img.width * s.scale, img.height * s.scale); break;
      case 'crop': img = IP.crop(img, s.x, s.y, s.w, s.h); break;
    }
    log.push(`${s.op}: ${(performance.now() - t0).toFixed(1)} ms → ${img.width}×${img.height}`);
  }
  return { image: img, log, blobs };
}
