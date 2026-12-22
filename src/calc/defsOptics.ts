/* Calculators 18–30: optics, measurement, 3D, MIPI, uncertainty. */
import type { CalcDefinition } from './types';
import { num, str, s, t, widthInput, heightInput } from './helpers';
import * as E from '../lib/engineering';
import { mipiLanes } from '../lib/bandwidth';
import { formatBitRate, ValidationError, requirePositive } from '../lib/units';

const STANDARD_FOCALS = [4, 6, 8, 12, 16, 25, 35, 50, 75];
const nearestFocals = (f: number) => {
  const below = [...STANDARD_FOCALS].reverse().find((x) => x <= f);
  const above = STANDARD_FOCALS.find((x) => x >= f);
  return [below, above].filter((x, i, a) => x !== undefined && a.indexOf(x) === i).join(' mm / ') + ' mm';
};

const sensorInputs = [
  { key: 'sensor', label: 'Sensor dimension (same axis as FOV)', unit: 'mm', default: 6.75, min: 0, help: 'Sensor width = pixels × pitch. e.g. 2464 × 2.74 µm = 6.75 mm' },
];

const distOptions = [
  { value: 'normal-k1', label: 'Normal (std. uncertainty)' },
  { value: 'normal-k2', label: 'Normal, given at k=2' },
  { value: 'rectangular', label: 'Rectangular (±a)' },
  { value: 'triangular', label: 'Triangular (±a)' },
  { value: 'u-shaped', label: 'U-shaped (±a)' },
];

const UNC_COMPONENTS = ['Calibration standard', 'Repeatability (1σ)', 'Pixel quantisation / edge', 'Temperature', 'Mechanical / fixture', 'Lens distortion residual'];

export const opticsCalculators: CalcDefinition[] = [
  {
    id: 'focal-length', number: 18, title: 'Lens focal length', category: 'Optics', chapter: 'm05',
    description: 'Focal length required for a field of view at a working distance (thin lens and pinhole approximations).',
    formulas: [String.raw`m = \frac{s}{\text{FOV}}`, String.raw`f = \frac{u\,m}{1+m}\quad(\text{thin lens})`, String.raw`f \approx \frac{u\, s}{\text{FOV}}\quad(u \gg f)`],
    variables: [{ symbol: 's', meaning: 'sensor dimension', unit: 'mm' }, { symbol: 'u', meaning: 'object distance to the lens front principal plane', unit: 'mm' }, { symbol: 'm', meaning: 'optical magnification', unit: '—' }],
    assumptions: ['Thin-lens model; real lenses have separated principal planes, so "working distance" (to the front of the lens) ≠ u.', 'Distortion ignored.'],
    theoryVsPractice: 'Pick the nearest standard focal length and confirm with the manufacturer\'s FOV calculator; check the lens minimum object distance (MOD).',
    reverse: 'See the Working-distance calculator for f → WD.',
    inputs: [...sensorInputs, { key: 'fov', label: 'Field of view', unit: 'mm', default: 15 }, { key: 'wd', label: 'Object distance u', unit: 'mm', default: 100 }],
    presets: [{ name: 'Spec: 15 mm FOV @ 100 mm', values: { sensor: 6.75, fov: 15, wd: 100 } }, { name: 'Spec: 15 mm FOV @ 20 mm', values: { sensor: 6.75, fov: 15, wd: 20 } }, { name: '2/3" (8.8 mm) 100 mm FOV @ 500 mm', values: { sensor: 8.8, fov: 100, wd: 500 } }],
    compute: (v) => {
      const sen = num(v, 'sensor'), fov = num(v, 'fov'), u = num(v, 'wd');
      const m = E.magnification(sen, fov); const f = E.focalLengthFor(u, m); const fp = E.focalLengthPinhole(u, sen, fov);
      const vimg = E.imageDistanceFor(f, m);
      return {
        steps: [{ label: 'Magnification', tex: String.raw`m = ${sen}/${fov} = ${t(m, 5)}` }, { label: 'Thin lens', tex: String.raw`f = ${u}\cdot${t(m, 5)}/(1+${t(m, 5)}) = ${t(f, 5)}\ \text{mm}` }, { label: 'Pinhole', tex: String.raw`f \approx ${u}\cdot${sen}/${fov} = ${t(fp, 5)}\ \text{mm}` }, { label: 'Lens-to-sensor distance', tex: String.raw`v = f(1+m) = ${t(vimg, 5)}\ \text{mm}` }],
        outputs: [{ label: 'Focal length (thin lens)', value: `${s(f, 4)} mm`, kind: 'theoretical', emphasis: true }, { label: 'Focal length (pinhole approx.)', value: `${s(fp, 4)} mm`, kind: 'theoretical' }, { label: 'Magnification', value: `${s(m, 4)}×`, kind: 'theoretical' }, { label: 'Nearest standard lenses', value: nearestFocals(f), kind: 'practical' }, { label: 'Required extension beyond ∞ focus', value: `${s(f * m, 4)} mm`, kind: 'theoretical' }],
        warnings: m > 0.25 ? ['Magnification > 0.25×: you are in macro territory — standard C-mount lenses may need extension tubes and lose performance; consider a macro or telecentric lens.'] : [],
      };
    },
  },
  {
    id: 'fov', number: 19, title: 'Field of view', category: 'Optics', chapter: 'm05',
    description: 'Horizontal and vertical FOV and angle of view for a sensor, focal length and object distance.',
    formulas: [String.raw`\text{FOV} = s\,\frac{u-f}{f}\quad(\text{thin lens})`, String.raw`\text{FOV}\approx s\frac{u}{f}`, String.raw`\theta = 2\arctan\frac{s}{2f}`],
    variables: [{ symbol: 's', meaning: 'sensor dimension', unit: 'mm' }, { symbol: 'f', meaning: 'focal length', unit: 'mm' }, { symbol: 'u', meaning: 'object distance', unit: 'mm' }],
    assumptions: ['Thin lens focused at u; no distortion.'],
    theoryVsPractice: 'Barrel/pincushion distortion makes the actual FOV at the corners differ by a few %.',
    inputs: [{ key: 'px_w', label: 'Pixels horizontal', unit: 'px', default: 2464 }, { key: 'px_h', label: 'Pixels vertical', unit: 'px', default: 2048 }, { key: 'pitch', label: 'Pixel pitch', unit: 'µm', default: 2.74 }, { key: 'f', label: 'Focal length', unit: 'mm', default: 12 }, { key: 'u', label: 'Object distance', unit: 'mm', default: 100 }],
    presets: [{ name: 'VCXU.2-57 + 12 mm @ 100 mm', values: { px_w: 2464, px_h: 2048, pitch: 2.74, f: 12, u: 100 } }, { name: 'IMX264 + 25 mm @ 300 mm', values: { px_w: 2448, px_h: 2048, pitch: 3.45, f: 25, u: 300 } }],
    compute: (v) => {
      const pitch = requirePositive(num(v, 'pitch'), 'Pitch') / 1000; const sw = num(v, 'px_w') * pitch, sh = num(v, 'px_h') * pitch;
      const f = num(v, 'f'), u = num(v, 'u');
      const fw = E.fovThinLens(sw, f, u), fh = E.fovThinLens(sh, f, u);
      return {
        steps: [{ label: 'Sensor size', tex: String.raw`${num(v, 'px_w')}\times${num(v, 'pitch')}\,\mu\text{m} = ${t(sw, 5)}\ \text{mm};\ ${t(sh, 5)}\ \text{mm}` }, { label: 'FOV H', tex: String.raw`${t(sw, 5)}\cdot(${u}-${f})/${f} = ${t(fw, 5)}\ \text{mm}` }, { label: 'FOV V', tex: String.raw`${t(sh, 5)}\cdot(${u}-${f})/${f} = ${t(fh, 5)}\ \text{mm}` }],
        outputs: [{ label: 'FOV (H × V)', value: `${s(fw, 4)} × ${s(fh, 4)} mm`, kind: 'theoretical', emphasis: true }, { label: 'Pinhole approximation', value: `${s((sw * u) / f, 4)} × ${s((sh * u) / f, 4)} mm`, kind: 'theoretical' }, { label: 'Angle of view H / V', value: `${s(E.angularFovDeg(sw, f), 4)}° / ${s(E.angularFovDeg(sh, f), 4)}°`, kind: 'theoretical' }, { label: 'Sensor diagonal', value: `${s(Math.hypot(sw, sh), 4)} mm`, kind: 'theoretical' }, { label: 'Object pixel size', value: `${s((fw / num(v, 'px_w')) * 1000, 4)} µm/px`, kind: 'theoretical' }],
        warnings: [],
      };
    },
  },
  {
    id: 'working-distance', number: 20, title: 'Working distance estimation', category: 'Optics', chapter: 'm05',
    description: 'Object distance needed for a lens of focal length f to image a given FOV; also the lens extension.',
    formulas: [String.raw`u = f\left(1+\frac{1}{m}\right)`, String.raw`v = f(1+m)`],
    variables: [{ symbol: 'u', meaning: 'object distance (to front principal plane)', unit: 'mm' }, { symbol: 'v', meaning: 'image distance (rear principal plane to sensor)', unit: 'mm' }],
    assumptions: ['Thin lens. Mechanical working distance (front of lens to object) is u minus the lens front principal-plane offset, which is lens-specific.'],
    theoryVsPractice: 'If u is below the lens MOD, focus is impossible without extension tubes.',
    reverse: 'Select "WD → FOV" to compute the field of view at a given distance.',
    inputs: [{ key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'FOV → working distance' }, { value: 'reverse', label: 'Working distance → FOV' }] }, ...sensorInputs, { key: 'f', label: 'Focal length', unit: 'mm', default: 12 }, { key: 'fov', label: 'Field of view', unit: 'mm', default: 15, visibleWhen: (v) => v.mode === 'forward' }, { key: 'u', label: 'Object distance', unit: 'mm', default: 100, visibleWhen: (v) => v.mode === 'reverse' }, { key: 'mod', label: 'Lens minimum object distance', unit: 'mm', default: 100 }],
    presets: [{ name: '12 mm, 15 mm FOV', values: { mode: 'forward', sensor: 6.75, f: 12, fov: 15, mod: 100 } }, { name: '25 mm, 100 mm FOV', values: { mode: 'forward', sensor: 8.8, f: 25, fov: 100, mod: 100 } }, { name: '12 mm @ 20 mm', values: { mode: 'reverse', sensor: 6.75, f: 12, u: 20, mod: 100 } }],
    compute: (v) => {
      const sen = num(v, 'sensor'), f = num(v, 'f'), mod = num(v, 'mod');
      if (v.mode === 'reverse') {
        const u = num(v, 'u'); const fov = E.fovThinLens(sen, f, u); const m = sen / fov;
        return { steps: [{ label: 'FOV', tex: String.raw`${sen}(${u}-${f})/${f} = ${t(fov, 5)}\ \text{mm}` }], outputs: [{ label: 'FOV', value: `${s(fov, 4)} mm`, kind: 'theoretical', emphasis: true }, { label: 'Magnification', value: `${s(m, 4)}×`, kind: 'theoretical' }, { label: 'Extension needed', value: `${s(f * m, 4)} mm`, kind: 'theoretical' }], warnings: u < mod ? [`Distance is below the lens MOD (${mod} mm): requires ≈ ${s(f * m, 3)} mm extension.`] : [] };
      }
      const m = E.magnification(sen, num(v, 'fov')); const u = E.objectDistanceFor(f, m); const vi = E.imageDistanceFor(f, m);
      return {
        steps: [{ label: 'Magnification', tex: String.raw`m = ${sen}/${num(v, 'fov')} = ${t(m, 5)}` }, { label: 'Object distance', tex: String.raw`u = ${f}(1+1/${t(m, 5)}) = ${t(u, 5)}\ \text{mm}` }, { label: 'Image distance', tex: String.raw`v = ${f}(1+${t(m, 5)}) = ${t(vi, 5)}\ \text{mm}` }],
        outputs: [{ label: 'Object distance u', value: `${s(u, 4)} mm`, kind: 'theoretical', emphasis: true }, { label: 'Image distance v', value: `${s(vi, 4)} mm`, kind: 'theoretical' }, { label: 'Extension beyond ∞ focus', value: `${s(f * m, 4)} mm`, kind: 'theoretical' }, { label: 'Total conjugate u + v', value: `${s(u + vi, 4)} mm`, kind: 'theoretical' }],
        warnings: u < mod ? [`Required distance ${s(u, 3)} mm is below the lens MOD (${mod} mm): add ≈ ${s(f * m, 3)} mm extension (spacer/tube) or choose another lens.`] : [],
      };
    },
  },
  {
    id: 'magnification', number: 21, title: 'Optical magnification', category: 'Optics', chapter: 'm03',
    description: 'Primary magnification from sensor/FOV or from focal length and object distance.',
    formulas: [String.raw`m = \frac{h_i}{h_o} = \frac{s}{\text{FOV}}`, String.raw`m = \frac{f}{u-f} = \frac{v}{u}`],
    variables: [{ symbol: 'h_i, h_o', meaning: 'image and object heights', unit: 'mm' }],
    assumptions: ['Thin lens; sign convention ignored (image inversion not shown).'],
    theoryVsPractice: 'Telecentric lenses have a fixed magnification independent of distance within their depth of field.',
    inputs: [{ key: 'mode', label: 'Method', type: 'select', default: 'sensor', options: [{ value: 'sensor', label: 'Sensor size / FOV' }, { value: 'lens', label: 'Focal length & distance' }] }, { ...sensorInputs[0], visibleWhen: (v) => v.mode === 'sensor' }, { key: 'fov', label: 'FOV', unit: 'mm', default: 15, visibleWhen: (v) => v.mode === 'sensor' }, { key: 'f', label: 'Focal length', unit: 'mm', default: 12, visibleWhen: (v) => v.mode === 'lens' }, { key: 'u', label: 'Object distance', unit: 'mm', default: 100, visibleWhen: (v) => v.mode === 'lens' }, { key: 'pitch', label: 'Pixel pitch', unit: 'µm', default: 2.74 }],
    presets: [{ name: '6.75 mm sensor / 15 mm FOV', values: { mode: 'sensor', sensor: 6.75, fov: 15, pitch: 2.74 } }, { name: '12 mm @ 100 mm', values: { mode: 'lens', f: 12, u: 100, pitch: 2.74 } }],
    compute: (v) => {
      let m: number; const steps = [];
      if (v.mode === 'lens') { const f = num(v, 'f'), u = num(v, 'u'); if (u <= f) throw new ValidationError('Object distance must exceed focal length.'); m = f / (u - f); steps.push({ label: 'Magnification', tex: String.raw`m = ${f}/(${u}-${f}) = ${t(m, 5)}` }); }
      else { m = E.magnification(num(v, 'sensor'), num(v, 'fov')); steps.push({ label: 'Magnification', tex: String.raw`m = ${num(v, 'sensor')}/${num(v, 'fov')} = ${t(m, 5)}` }); }
      const op = E.objectPixelUm(num(v, 'pitch'), m);
      steps.push({ label: 'Object pixel', tex: String.raw`${num(v, 'pitch')}/${t(m, 5)} = ${t(op, 5)}\ \mu\text{m}` });
      return { steps, outputs: [{ label: 'Magnification', value: `${s(m, 5)}×`, kind: 'theoretical', emphasis: true }, { label: 'Reciprocal (object : image)', value: `1 : ${s(m, 4)}  (${s(1 / m, 4)} : 1)`, kind: 'theoretical' }, { label: 'Object-space pixel size', value: `${s(op, 4)} µm`, kind: 'theoretical' }], warnings: [] };
    },
  },
  {
    id: 'pixel-mm', number: 22, title: 'Pixel ↔ mm conversion', category: 'Measurement', chapter: 'm05',
    description: 'mm/pixel, µm/pixel and pixels/mm from FOV and pixel count; reverse: pixels needed for a target resolution.',
    formulas: [String.raw`r = \frac{\text{FOV}}{N_\text{px}}\ [\text{mm/px}]`, String.raw`N_\text{px} = \left\lceil\frac{\text{FOV}}{r}\right\rceil`],
    variables: [{ symbol: 'r', meaning: 'object-space sampling', unit: 'mm/px' }],
    assumptions: ['Uniform scale across the field (no distortion/perspective).', 'Sampling ≠ accuracy: see uncertainty budget.'],
    theoryVsPractice: 'Calibrate the scale with a certified target; lens distortion makes mm/px vary over the field.',
    reverse: 'Select "Target resolution → pixels".',
    inputs: [{ key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'FOV & pixels → scale' }, { value: 'reverse', label: 'Target scale → pixels' }] }, { key: 'fov', label: 'Field of view', unit: 'mm', default: 15 }, { key: 'px', label: 'Pixels across FOV', unit: 'px', default: 2464, visibleWhen: (v) => v.mode === 'forward' }, { key: 'um', label: 'Target sampling', unit: 'µm/px', default: 5, visibleWhen: (v) => v.mode === 'reverse' }],
    presets: [{ name: '15 mm / 2464 px', values: { mode: 'forward', fov: 15, px: 2464 } }, { name: '15 mm at 1.67 µm/px (±5 µm / 3)', values: { mode: 'reverse', fov: 15, um: 1.667 } }],
    compute: (v) => {
      const fov = num(v, 'fov');
      if (v.mode === 'reverse') { const um = requirePositive(num(v, 'um'), 'Target'); const n = Math.ceil((fov * 1000) / um); return { steps: [{ label: 'Pixels', tex: String.raw`\lceil ${fov}\,000/${um} \rceil = ${n}` }], outputs: [{ label: 'Pixels needed across FOV', value: n.toLocaleString('en-US'), kind: 'theoretical', emphasis: true }, { label: 'Square sensor megapixels', value: `${s((n * n) / 1e6, 4)} MP`, kind: 'theoretical' }], warnings: [] }; }
      const r = E.sampling(fov, num(v, 'px'));
      return { steps: [{ label: 'Scale', tex: String.raw`${fov}/${num(v, 'px')} = ${t(r.mmPerPixel, 6)}\ \text{mm/px}` }], outputs: [{ label: 'mm / pixel', value: s(r.mmPerPixel, 5), kind: 'theoretical' }, { label: 'µm / pixel', value: s(r.umPerPixel, 5), kind: 'theoretical', emphasis: true }, { label: 'pixels / mm', value: s(r.pixelsPerMm, 5), kind: 'theoretical' }], warnings: [] };
    },
  },
  {
    id: 'spatial-sampling', number: 23, title: 'Spatial sampling vs tolerance', category: 'Measurement', chapter: 'm05',
    description: 'Check object-space sampling against smallest feature and measurement tolerance using common rules of thumb.',
    formulas: [String.raw`p_o = \frac{p}{m}`, String.raw`N_\text{feature} = \frac{d_\text{min}}{p_o}`, String.raw`\text{rule: } p_o \lesssim \frac{T}{k}`],
    variables: [{ symbol: 'p', meaning: 'sensor pixel pitch', unit: 'µm' }, { symbol: 'p_o', meaning: 'object pixel size', unit: 'µm' }, { symbol: 'T', meaning: 'tolerance band (±)', unit: 'µm' }, { symbol: 'k', meaning: 'pixels per tolerance (rule of thumb, often 3–10)', unit: '—' }],
    assumptions: ['Rules of thumb only; achievable accuracy depends on optics (MTF, distortion), lighting, edge contrast, subpixel algorithm and calibration.', 'Subpixel factor typically 1/5–1/20 px under ideal conditions.'],
    theoryVsPractice: 'A 1/10 px subpixel claim is a repeatability figure on high-contrast edges, not an absolute accuracy.',
    inputs: [{ key: 'pitch', label: 'Pixel pitch', unit: 'µm', default: 2.74 }, { key: 'm', label: 'Magnification', unit: '×', default: 0.374 }, { key: 'feature', label: 'Smallest feature', unit: 'µm', default: 50 }, { key: 'tol', label: 'Tolerance (±)', unit: 'µm', default: 5 }, { key: 'sub', label: 'Assumed subpixel factor', unit: 'px', default: 0.1 }, { key: 'lambda', label: 'Wavelength', unit: 'nm', default: 520 }, { key: 'N', label: 'Working f-number', default: 8 }],
    presets: [{ name: 'Spec ±5 µm case (VCXU.2-57, m=0.374)', values: { pitch: 2.74, m: 0.374, feature: 50, tol: 5, sub: 0.1, lambda: 520, N: 8 } }],
    compute: (v) => {
      const p = num(v, 'pitch'), m = num(v, 'm'), tol = requirePositive(num(v, 'tol'), 'Tolerance'), sub = requirePositive(num(v, 'sub'), 'Subpixel');
      const po = E.objectPixelUm(p, m); const nf = num(v, 'feature') / po; const airy = E.airyDiskUm(num(v, 'lambda'), num(v, 'N'), m);
      return {
        steps: [{ label: 'Object pixel', tex: String.raw`p_o = ${p}/${m} = ${t(po, 5)}\ \mu\text{m}` }, { label: 'Pixels across feature', tex: String.raw`${num(v, 'feature')}/${t(po, 5)} = ${t(nf, 4)}` }, { label: 'Subpixel resolution', tex: String.raw`${t(po, 4)}\times${sub} = ${t(po * sub, 4)}\ \mu\text{m}` }, { label: 'Airy disk (image side)', tex: String.raw`2.44\lambda N(1+m) = ${t(airy, 4)}\ \mu\text{m} = ${t(airy / p, 3)}\ \text{px}` }],
        outputs: [{ label: 'Object pixel size', value: `${s(po, 4)} µm`, kind: 'theoretical', emphasis: true }, { label: 'Pixels across smallest feature', value: s(nf, 4), kind: 'theoretical' }, { label: 'Pixels per tolerance band (±T)', value: s(tol / po, 4), kind: 'theoretical' }, { label: 'Ideal subpixel step', value: `${s(po * sub, 4)} µm`, kind: 'estimate' }, { label: 'Nyquist (object side)', value: `${s(1000 / (2 * po), 4)} lp/mm`, kind: 'theoretical' }, { label: 'Diffraction blur', value: `${s(airy, 3)} µm (${s(airy / p, 3)} px)`, kind: 'theoretical' }],
        warnings: [...(nf < 3 ? ['Fewer than ~3 pixels across the smallest feature — detection is unreliable.'] : []), ...(po * sub > tol / 2 ? ['Even with the assumed subpixel factor, the sampling step is coarser than half the tolerance — target is not credible.'] : []), ...(airy / p > 2 ? ['Diffraction blur spans > 2 pixels: open the aperture or accept reduced edge contrast.'] : [])],
      };
    },
  },
  {
    id: 'motion-blur', number: 24, title: 'Motion blur', category: 'Timing', chapter: 'm14',
    description: 'Blur in pixels from object speed and exposure; reverse: maximum exposure for an allowed blur.',
    formulas: [String.raw`b = \frac{v\,t_\text{exp}}{p_o}`, String.raw`t_\text{exp,max} = \frac{b_\text{max}\,p_o}{v}`],
    variables: [{ symbol: 'v', meaning: 'object speed', unit: 'mm/s' }, { symbol: 'p_o', meaning: 'object pixel size', unit: 'mm/px' }, { symbol: 'b', meaning: 'blur', unit: 'px' }],
    assumptions: ['Constant velocity during exposure, motion parallel to the image plane.', 'With strobe lighting, the effective exposure is the strobe pulse width.'],
    theoryVsPractice: 'Rule of thumb: ≤ 1 px blur for measurement, ≤ 0.25–0.5 px for subpixel metrology.',
    reverse: 'Select "Max exposure".',
    inputs: [{ key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Exposure → blur' }, { value: 'reverse', label: 'Allowed blur → max exposure' }] }, { key: 'v', label: 'Object speed', unit: 'mm/s', default: 500 }, { key: 'po', label: 'Object pixel size', unit: 'µm/px', default: 50 }, { key: 'exp', label: 'Exposure', unit: 'µs', default: 100, visibleWhen: (vv) => vv.mode === 'forward' }, { key: 'b', label: 'Allowed blur', unit: 'px', default: 1, visibleWhen: (vv) => vv.mode === 'reverse' }],
    presets: [{ name: 'Conveyor 0.5 m/s, 50 µm/px, 100 µs', values: { mode: 'forward', v: 500, po: 50, exp: 100 } }, { name: '2.5 m/s, 0.5 mm/px, 1 px', values: { mode: 'reverse', v: 2500, po: 500, b: 1 } }],
    compute: (vv) => {
      const v = num(vv, 'v'), po = num(vv, 'po') / 1000;
      if (vv.mode === 'reverse') { const tmax = E.maxExposureForBlur(v, po, num(vv, 'b')); return { steps: [{ label: 'Max exposure', tex: String.raw`${num(vv, 'b')}\times${po}/${v} = ${t(tmax * 1e6, 5)}\ \mu\text{s}` }], outputs: [{ label: 'Maximum exposure', value: `${s(tmax * 1e6, 4)} µs`, kind: 'theoretical', emphasis: true }], warnings: tmax < 10e-6 ? ['Below ~10 µs typically requires strobe/overdrive lighting.'] : [] }; }
      const b = E.motionBlurPx(v, num(vv, 'exp') / 1e6, po);
      return { steps: [{ label: 'Travel during exposure', tex: String.raw`${v}\times${num(vv, 'exp')}\times10^{-6} = ${t(v * num(vv, 'exp') * 1e-6, 5)}\ \text{mm}` }, { label: 'Blur', tex: String.raw`${t(v * num(vv, 'exp') * 1e-6, 5)}/${po} = ${t(b, 5)}\ \text{px}` }], outputs: [{ label: 'Motion blur', value: `${s(b, 4)} px`, kind: 'theoretical', emphasis: true }, { label: 'Travel during exposure', value: `${s(v * num(vv, 'exp') * 1e-3, 4)} µm`, kind: 'theoretical' }], warnings: b > 1 ? ['Blur exceeds 1 px — shorten exposure, use strobe, or reduce speed.'] : [] };
    },
  },
  {
    id: 'stereo-depth', number: 25, title: 'Stereo depth', category: '3D', chapter: 'm20',
    description: 'Depth from disparity for a rectified stereo pair; reverse: disparity at a given depth.',
    formulas: [String.raw`f_\text{px} = \frac{f}{p}`, String.raw`Z = \frac{f_\text{px} B}{d}`, String.raw`d = \frac{f_\text{px} B}{Z}`],
    variables: [{ symbol: 'B', meaning: 'baseline', unit: 'mm' }, { symbol: 'd', meaning: 'disparity', unit: 'px' }, { symbol: 'Z', meaning: 'depth along optical axis', unit: 'mm' }],
    assumptions: ['Rectified, parallel, identical cameras; principal points aligned.'],
    theoryVsPractice: 'Real depth quality depends on texture, matching algorithm, calibration and subpixel interpolation.',
    reverse: 'Select "Depth → disparity".',
    inputs: [{ key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Disparity → depth' }, { value: 'reverse', label: 'Depth → disparity' }] }, { key: 'fpx', label: 'Focal length', unit: 'px', default: 650, help: 'From calibration (intrinsics fx). e.g. f_mm / pitch_mm' }, { key: 'B', label: 'Baseline', unit: 'mm', default: 18 }, { key: 'd', label: 'Disparity', unit: 'px', default: 50, visibleWhen: (v) => v.mode === 'forward' }, { key: 'Z', label: 'Depth', unit: 'mm', default: 300, visibleWhen: (v) => v.mode === 'reverse' }],
    presets: [{ name: 'D405-like (B = 18 mm, fx ≈ 650 px at 1280×720 — assumed)', values: { mode: 'forward', fpx: 650, B: 18, d: 50 } }, { name: 'B = 120 mm, fx = 1400 px, Z = 2 m', values: { mode: 'reverse', fpx: 1400, B: 120, Z: 2000 } }],
    compute: (v) => {
      const f = num(v, 'fpx'), B = num(v, 'B');
      if (v.mode === 'reverse') { const d = E.stereoDisparity(f, B, num(v, 'Z')); return { steps: [{ label: 'Disparity', tex: String.raw`${f}\times${B}/${num(v, 'Z')} = ${t(d, 5)}\ \text{px}` }], outputs: [{ label: 'Disparity', value: `${s(d, 5)} px`, kind: 'theoretical', emphasis: true }], warnings: d < 1 ? ['Disparity < 1 px: depth is effectively unresolvable.'] : [] }; }
      const Z = E.stereoDepth(f, B, num(v, 'd'));
      return { steps: [{ label: 'Depth', tex: String.raw`Z = ${f}\times${B}/${num(v, 'd')} = ${t(Z, 5)}\ \text{mm}` }], outputs: [{ label: 'Depth Z', value: `${s(Z, 5)} mm`, kind: 'theoretical', emphasis: true }, { label: 'Depth change for ±1 px', value: `${s(E.stereoDepth(f, B, num(v, 'd') - 1) - Z, 4)} / ${s(E.stereoDepth(f, B, num(v, 'd') + 1) - Z, 4)} mm`, kind: 'theoretical' }], warnings: [] };
    },
  },
  {
    id: 'stereo-uncertainty', number: 26, title: 'Stereo depth uncertainty', category: '3D', chapter: 'm20',
    description: 'First-order depth error from disparity error over a range of distances.',
    formulas: [String.raw`\Delta Z \approx \frac{Z^2}{f_\text{px} B}\,\Delta d`],
    variables: [{ symbol: 'Δd', meaning: 'disparity (matching) uncertainty', unit: 'px' }],
    assumptions: ['Δd is an assumed RMS subpixel matching error (typically 0.05–0.2 px for good texture).', 'Calibration errors are additional.'],
    theoryVsPractice: 'Depth error grows with Z²: doubling the distance quadruples the error.',
    inputs: [{ key: 'fpx', label: 'Focal length', unit: 'px', default: 650 }, { key: 'B', label: 'Baseline', unit: 'mm', default: 18 }, { key: 'dd', label: 'Disparity uncertainty', unit: 'px', default: 0.08 }, { key: 'zmin', label: 'From Z', unit: 'mm', default: 70 }, { key: 'zmax', label: 'To Z', unit: 'mm', default: 500 }, { key: 'steps', label: 'Rows', default: 6, min: 2, max: 30, step: 1 }],
    presets: [{ name: 'D405-like (assumed parameters)', values: { fpx: 650, B: 18, dd: 0.08, zmin: 70, zmax: 500, steps: 6 } }, { name: 'B 50 mm, fx 1000 px', values: { fpx: 1000, B: 50, dd: 0.1, zmin: 300, zmax: 2000, steps: 6 } }],
    compute: (v) => {
      const f = num(v, 'fpx'), B = num(v, 'B'), dd = num(v, 'dd'), z0 = requirePositive(num(v, 'zmin'), 'From Z'), z1 = num(v, 'zmax'), n = Math.max(2, Math.min(30, Math.round(num(v, 'steps'))));
      if (z1 <= z0) throw new ValidationError('"To Z" must exceed "From Z".');
      const rows = Array.from({ length: n }, (_, i) => { const z = z0 + ((z1 - z0) * i) / (n - 1); const e = E.stereoDepthError(f, B, z, dd); return [s(z, 4), s(E.stereoDisparity(f, B, z), 4), s(e, 3), s((e / z) * 100, 3)]; });
      const eMax = E.stereoDepthError(f, B, z1, dd);
      return { steps: [{ label: `At Z = ${z1} mm`, tex: String.raw`\Delta Z = ${z1}^2\times${dd}/(${f}\times${B}) = ${t(eMax, 4)}\ \text{mm}` }], outputs: [{ label: `ΔZ at ${z1} mm`, value: `${s(eMax, 4)} mm (${s((eMax / z1) * 100, 3)} %)`, kind: 'theoretical', emphasis: true }, { label: `ΔZ at ${z0} mm`, value: `${s(E.stereoDepthError(f, B, z0, dd), 4)} mm`, kind: 'theoretical' }], table: { headers: ['Z (mm)', 'Disparity (px)', 'ΔZ (mm)', 'ΔZ/Z (%)'], rows }, warnings: [] };
    },
  },
  {
    id: 'laser-pitch', number: 27, title: 'Laser profile pitch', category: '3D', chapter: 'm21',
    description: 'Spacing between successive laser profiles along the travel direction from speed and profile frequency (or encoder).',
    formulas: [String.raw`\Delta y = \frac{v}{f_\text{prof}}`, String.raw`\Delta y_\text{enc} = r_\text{enc}\cdot k`],
    variables: [{ symbol: 'v', meaning: 'relative speed', unit: 'mm/s' }, { symbol: 'f_prof', meaning: 'profile rate', unit: 'Hz' }, { symbol: 'r_enc', meaning: 'encoder resolution', unit: 'mm/count' }, { symbol: 'k', meaning: 'trigger divider', unit: 'counts' }],
    assumptions: ['Constant speed for time triggering; encoder triggering removes speed dependence.'],
    theoryVsPractice: 'Profile pitch is the Y sampling interval — not the measurement accuracy, which depends on the sensor\'s Z repeatability, X resolution, calibration and motion accuracy.',
    inputs: [{ key: 'mode', label: 'Trigger', type: 'select', default: 'time', options: [{ value: 'time', label: 'Time-triggered (frequency)' }, { value: 'encoder', label: 'Encoder-triggered' }] }, { key: 'v', label: 'Speed', unit: 'mm/s', default: 2500 }, { key: 'f', label: 'Profile frequency', unit: 'Hz', default: 5000, visibleWhen: (v) => v.mode === 'time' }, { key: 'enc', label: 'Encoder resolution', unit: 'µm/count', default: 10, visibleWhen: (v) => v.mode === 'encoder' }, { key: 'div', label: 'Trigger every N counts', default: 50, visibleWhen: (v) => v.mode === 'encoder' }, { key: 'len', label: 'Scan length', unit: 'mm', default: 500 }],
    presets: [{ name: 'Robot 2500 mm/s @ 5 kHz', values: { mode: 'time', v: 2500, f: 5000, len: 500 } }, { name: 'Robot 2500 mm/s @ 20 kHz', values: { mode: 'time', v: 2500, f: 20000, len: 500 } }, { name: 'Encoder 10 µm × 50', values: { mode: 'encoder', v: 2500, enc: 10, div: 50, len: 500 } }],
    compute: (v) => {
      const sp = num(v, 'v'), len = requirePositive(num(v, 'len'), 'Scan length');
      let pitch: number, f: number; const steps = [];
      if (v.mode === 'encoder') { pitch = E.encoderPitch(num(v, 'enc') / 1000, num(v, 'div')); f = sp / pitch; steps.push({ label: 'Pitch', tex: String.raw`${num(v, 'enc')}\,\mu\text{m}\times${num(v, 'div')} = ${t(pitch, 5)}\ \text{mm}` }, { label: 'Resulting rate', tex: String.raw`${sp}/${t(pitch, 5)} = ${t(f, 5)}\ \text{Hz}` }); }
      else { f = num(v, 'f'); pitch = E.profilePitch(sp, f); steps.push({ label: 'Pitch', tex: String.raw`\Delta y = ${sp}/${f} = ${t(pitch, 5)}\ \text{mm}` }); }
      const nProf = Math.floor(len / pitch) + 1;
      return {
        steps,
        outputs: [{ label: 'Profile pitch Δy', value: `${s(pitch, 4)} mm (${s(pitch * 1000, 4)} µm)`, kind: 'theoretical', emphasis: true }, { label: 'Profile rate', value: `${s(f, 5)} Hz`, kind: 'theoretical' }, { label: 'Profiles over scan length', value: nProf.toLocaleString('en-US'), kind: 'theoretical' }, { label: 'Scan duration', value: `${s((len / sp) * 1000, 4)} ms`, kind: 'theoretical' }, { label: 'Max exposure per profile', value: `${s(1e6 / f, 4)} µs`, kind: 'theoretical' }],
        table: { headers: ['Profile rate (Hz)', 'Pitch at this speed (mm)'], rows: [500, 1000, 2000, 5000, 10000, 20000, 50000].map((ff) => [ff, s(sp / ff, 4)]) },
        warnings: [],
      };
    },
  },
  {
    id: 'laser-frequency', number: 28, title: 'Required profile sampling frequency', category: '3D', chapter: 'm21',
    description: 'Profile rate needed to reach a target pitch at a given speed, and the limits it implies.',
    formulas: [String.raw`f_\text{req} = \frac{v}{\Delta y}`, String.raw`v_\text{max} = f_\text{max}\,\Delta y`],
    variables: [{ symbol: 'Δy', meaning: 'target profile pitch', unit: 'mm' }],
    assumptions: ['Max sensor rate usually depends on Z-range (ROI height) and exposure — check the datasheet for the configured ROI.'],
    theoryVsPractice: 'Above the sensor\'s max rate, either reduce speed, reduce Z ROI, or accept coarser pitch.',
    inputs: [{ key: 'v', label: 'Speed', unit: 'mm/s', default: 2500 }, { key: 'dy', label: 'Target pitch', unit: 'mm', default: 0.1 }, { key: 'fmax', label: 'Sensor max profile rate (for configured ROI)', unit: 'Hz', default: 10000 }],
    presets: [{ name: 'Robot 2500 mm/s, 0.1 mm', values: { v: 2500, dy: 0.1, fmax: 10000 } }, { name: 'Robot 2500 mm/s, 0.5 mm', values: { v: 2500, dy: 0.5, fmax: 10000 } }],
    compute: (v) => {
      const sp = num(v, 'v'), dy = num(v, 'dy'), fm = requirePositive(num(v, 'fmax'), 'Max rate');
      const f = E.requiredProfileFrequency(sp, dy); const vmax = E.maxSpeedForPitch(fm, dy);
      return { steps: [{ label: 'Required rate', tex: String.raw`${sp}/${dy} = ${t(f, 6)}\ \text{Hz}` }, { label: 'Max speed at sensor limit', tex: String.raw`${fm}\times${dy} = ${t(vmax, 6)}\ \text{mm/s}` }], outputs: [{ label: 'Required profile rate', value: `${s(f, 5)} Hz (${s(f / 1000, 4)} kHz)`, kind: 'theoretical', emphasis: true }, { label: 'Max exposure per profile', value: `${s(1e6 / f, 4)} µs`, kind: 'theoretical' }, { label: 'Max speed at sensor limit', value: `${s(vmax, 5)} mm/s`, kind: 'practical' }, { label: 'Finest pitch at sensor limit', value: `${s(sp / fm, 4)} mm`, kind: 'practical' }], warnings: f > fm ? ['Required rate exceeds the sensor limit.'] : [] };
    },
  },
  {
    id: 'mipi-lane', number: 29, title: 'MIPI CSI-2 lane bandwidth', category: 'Bandwidth', chapter: 'm17',
    description: 'Required per-lane bit rate for a CSI-2 sensor configuration and minimum number of lanes.',
    formulas: [String.raw`R = W H\, b_\text{px}\, f\,(1+o_\text{blank})(1+o_\text{proto})`, String.raw`R_\text{lane} = R / L`],
    variables: [{ symbol: 'L', meaning: 'number of data lanes (1, 2, 4, …)', unit: '—' }, { symbol: 'o_blank', meaning: 'horizontal/vertical blanking overhead', unit: '—' }],
    assumptions: ['D-PHY lane rate limits depend on spec version and SoC (e.g. 1.5, 2.5, 4.5 Gbps/lane); C-PHY uses symbols per trio and is not modelled.', 'Protocol overhead covers packet headers/footers and LP transitions.'],
    theoryVsPractice: 'Sensor drivers set the link frequency; the SoC receiver must support the chosen lanes and rate.',
    inputs: [widthInput(1920), heightInput(1080), { key: 'bpp', label: 'Bits per pixel (RAW10 = 10)', unit: 'bit', default: 10 }, { key: 'fps', label: 'Frame rate', unit: 'fps', default: 60 }, { key: 'lanes', label: 'Lanes', type: 'select', default: '2', options: ['1', '2', '4', '8'].map((x) => ({ value: x, label: x })) }, { key: 'rate', label: 'Max lane rate', unit: 'Gbps', default: 1.5 }, { key: 'blank', label: 'Blanking overhead', unit: '%', default: 15 }, { key: 'proto', label: 'Protocol overhead', unit: '%', default: 5 }],
    presets: [{ name: '1080p60 RAW10, 2 lanes', values: { width: 1920, height: 1080, bpp: 10, fps: 60, lanes: '2', rate: 1.5, blank: 15, proto: 5 } }, { name: '4K30 RAW12, 4 lanes', values: { width: 3840, height: 2160, bpp: 12, fps: 30, lanes: '4', rate: 2.5, blank: 15, proto: 5 } }],
    compute: (v) => {
      const r = mipiLanes({ width: num(v, 'width'), height: num(v, 'height'), bitsPerPixel: num(v, 'bpp'), fps: num(v, 'fps'), lanes: Number(str(v, 'lanes')), laneRateGbps: num(v, 'rate'), blankingOverheadPct: num(v, 'blank'), protocolOverheadPct: num(v, 'proto') });
      return { steps: [{ label: 'Payload', tex: String.raw`${num(v, 'width')}\times${num(v, 'height')}\times${num(v, 'bpp')}\times${num(v, 'fps')} = ${t(r.payloadBps / 1e9, 5)}\ \text{Gbps}` }, { label: 'With overheads', tex: String.raw`${t(r.requiredBps / 1e9, 5)}\ \text{Gbps}` }, { label: 'Per lane', tex: String.raw`${t(r.requiredBps / 1e9, 5)}/${str(v, 'lanes')} = ${t(r.perLaneRequiredGbps, 5)}\ \text{Gbps}` }], outputs: [{ label: 'Payload', value: formatBitRate(r.payloadBps), kind: 'theoretical' }, { label: 'Required per lane', value: `${s(r.perLaneRequiredGbps, 4)} Gbps`, kind: 'practical', emphasis: true }, { label: 'Link utilisation', value: `${s(r.utilization * 100, 4)} % ${r.utilization <= 1 ? '✓' : '✗'}`, kind: 'practical', emphasis: true }, { label: 'Minimum lanes at max rate', value: String(r.minLanes), kind: 'practical' }], warnings: r.utilization > 1 ? ['Configuration exceeds the lane capacity.'] : [] };
    },
  },
  {
    id: 'uncertainty-budget', number: 30, title: 'Measurement uncertainty budget', category: 'Measurement', chapter: 'm05',
    description: 'GUM-style uncertainty budget: convert each contribution to a standard uncertainty, combine by root-sum-of-squares and expand with k.',
    formulas: [String.raw`u_i = \frac{c_i\,a_i}{\text{div}_i}`, String.raw`u_c = \sqrt{\sum u_i^2}`, String.raw`U = k\,u_c`, String.raw`\text{TUR} = \frac{T}{U}`],
    variables: [{ symbol: 'a_i', meaning: 'contribution (half-width or std.)', unit: 'µm' }, { symbol: 'div', meaning: 'distribution divisor (√3 rectangular, √6 triangular, 1 or 2 normal)', unit: '—' }, { symbol: 'k', meaning: 'coverage factor (2 ≈ 95 %)', unit: '—' }, { symbol: 'T', meaning: 'tolerance half-width', unit: 'µm' }],
    assumptions: ['Contributions uncorrelated; sensitivity coefficients = 1.', 'Values entered in µm.'],
    theoryVsPractice: 'A test uncertainty ratio (TUR) ≥ 4:1 (or a gauge R&R < 10–30 %) is a common acceptance criterion.',
    inputs: [
      ...UNC_COMPONENTS.flatMap((name, i) => [
        { key: `v${i}`, label: name, unit: 'µm', default: [1, 0.8, 1.2, 0.5, 1, 0.6][i], min: 0 },
        { key: `d${i}`, label: `${name} — distribution`, type: 'select' as const, default: ['normal-k2', 'normal-k1', 'rectangular', 'rectangular', 'rectangular', 'rectangular'][i], options: distOptions },
      ]),
      { key: 'k', label: 'Coverage factor k', default: 2 },
      { key: 'tol', label: 'Tolerance ± T', unit: 'µm', default: 5 },
    ],
    presets: [{ name: 'Spec ±5 µm dimensional inspection (illustrative)', values: { v0: 1, d0: 'normal-k2', v1: 0.8, d1: 'normal-k1', v2: 1.2, d2: 'rectangular', v3: 0.5, d3: 'rectangular', v4: 1, d4: 'rectangular', v5: 0.6, d5: 'rectangular', k: 2, tol: 5 } }],
    compute: (v) => {
      const comps = UNC_COMPONENTS.map((name, i) => ({ name, value: num(v, `v${i}`), distribution: str(v, `d${i}`) as E.Distribution }));
      const r = E.uncertaintyBudget(comps, num(v, 'k')); const tol = requirePositive(num(v, 'tol'), 'Tolerance'); const tur = tol / r.expanded;
      return {
        steps: [{ label: 'Combined', tex: String.raw`u_c = \sqrt{${r.standard.map((x) => t(x.u, 3) + '^2').join('+')}} = ${t(r.combined, 4)}\ \mu\text{m}` }, { label: 'Expanded', tex: String.raw`U = ${num(v, 'k')}\times${t(r.combined, 4)} = ${t(r.expanded, 4)}\ \mu\text{m}` }, { label: 'TUR', tex: String.raw`${tol}/${t(r.expanded, 4)} = ${t(tur, 3)}` }],
        outputs: [{ label: 'Combined standard uncertainty u_c', value: `${s(r.combined, 4)} µm`, kind: 'estimate' }, { label: `Expanded uncertainty U (k=${num(v, 'k')})`, value: `± ${s(r.expanded, 4)} µm`, kind: 'estimate', emphasis: true }, { label: 'Test uncertainty ratio', value: `${s(tur, 3)} : 1 ${tur >= 4 ? '✓' : '✗ (< 4:1)'}`, kind: 'estimate', emphasis: true }, { label: 'Dominant contributor', value: r.dominant, kind: 'estimate' }],
        table: { headers: ['Component', 'Value (µm)', 'Distribution', 'Std. uncertainty (µm)', 'Share of u_c² (%)'], rows: r.standard.map((x, i) => [x.name, comps[i].value, comps[i].distribution, s(x.u, 4), s(((x.u * x.u) / (r.combined * r.combined)) * 100, 3)]) },
        warnings: tur < 4 ? ['Expanded uncertainty consumes more than 25 % of the tolerance — decisions near the limits will be unreliable.'] : [],
      };
    },
  },
];
