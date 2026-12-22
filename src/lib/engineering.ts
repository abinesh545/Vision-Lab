/**
 * Pure engineering calculation functions. Every function validates its
 * inputs and throws ValidationError on invalid values. All functions are
 * side-effect free and covered by unit tests in tests/unit.
 *
 * Length unit convention: millimetres unless the parameter name says otherwise.
 */
import { ValidationError, requireFinite, requireInteger, requireNonNegative, requirePositive, requireRange } from './units';

/* ---------------------------- Image size ---------------------------- */

export function megapixels(width: number, height: number): number {
  requireInteger(width, 'Width');
  requireInteger(height, 'Height');
  return (width * height) / 1e6;
}

/** Bytes for `mp` megapixels at `bitsPerPixel` (no padding, no metadata). */
export function mpToBytes(mp: number, bitsPerPixel: number): number {
  requirePositive(mp, 'Megapixels');
  requirePositive(bitsPerPixel, 'Bits per pixel');
  return (mp * 1e6 * bitsPerPixel) / 8;
}

/** Megapixels that fit into `bytes` at `bitsPerPixel`. */
export function bytesToMp(bytes: number, bitsPerPixel: number): number {
  requirePositive(bytes, 'Size');
  requirePositive(bitsPerPixel, 'Bits per pixel');
  return (bytes * 8) / bitsPerPixel / 1e6;
}

/** Given a total pixel count and aspect ratio, return integer-ish width/height. */
export function dimensionsFromMp(mp: number, aspectW: number, aspectH: number): { width: number; height: number } {
  requirePositive(mp, 'Megapixels');
  requirePositive(aspectW, 'Aspect width');
  requirePositive(aspectH, 'Aspect height');
  const px = mp * 1e6;
  const height = Math.sqrt((px * aspectH) / aspectW);
  return { width: (height * aspectW) / aspectH, height };
}

/* ---------------------------- Compression --------------------------- */

export function compressionRatio(uncompressedBytes: number, compressedBytes: number): number {
  requirePositive(uncompressedBytes, 'Uncompressed size');
  requirePositive(compressedBytes, 'Compressed size');
  return uncompressedBytes / compressedBytes;
}

/** Space saving in percent: (1 − compressed/uncompressed) × 100. */
export function compressionSavingPercent(uncompressedBytes: number, compressedBytes: number): number {
  requirePositive(uncompressedBytes, 'Uncompressed size');
  requireNonNegative(compressedBytes, 'Compressed size');
  return (1 - compressedBytes / uncompressedBytes) * 100;
}

export function kbPerMp(fileKB: number, width: number, height: number): number {
  requirePositive(fileKB, 'File size');
  return fileKB / megapixels(width, height);
}

/**
 * Linear KB/MP scaling estimate. Valid only for similar content, encoder,
 * quality setting and chroma subsampling; compressed size is content dependent.
 */
export function estimateCompressedKB(referenceKB: number, refWidth: number, refHeight: number, targetMp: number): { kbPerMp: number; estimateKB: number } {
  requirePositive(targetMp, 'Target megapixels');
  const k = kbPerMp(referenceKB, refWidth, refHeight);
  return { kbPerMp: k, estimateKB: k * targetMp };
}

/* -------------------------------- ADC ------------------------------- */

export type AdcConvention = 'floor' | 'round';

export interface AdcResult {
  levels: number;
  maxCode: number;
  lsbVolts: number;
  idealCode: number;
  code: number;
  clipped: 'none' | 'low' | 'high';
  quantizationErrorVolts: number;
  reconstructedVolts: number;
  quantizationNoiseRmsVolts: number;
}

/**
 * Ideal unipolar ADC: LSB = Vref / 2^N, ideal code = Vin / LSB.
 * 'floor' models a truncating converter (code k covers [k·LSB, (k+1)·LSB)),
 * 'round' models a converter whose transitions are offset by ½ LSB.
 * Codes are clipped to [0, 2^N − 1]. Reconstructed voltage = code·LSB (+½ LSB for floor, mid-step).
 */
export function adcConvert(vin: number, vref: number, bits: number, convention: AdcConvention = 'floor'): AdcResult {
  requireFinite(vin, 'Input voltage');
  requirePositive(vref, 'Reference voltage');
  requireInteger(bits, 'ADC resolution');
  requireRange(bits, 'ADC resolution', 1, 32);
  const levels = 2 ** bits;
  const maxCode = levels - 1;
  const lsb = vref / levels;
  const idealCode = vin / lsb;
  let code = convention === 'floor' ? Math.floor(idealCode) : Math.round(idealCode);
  let clipped: AdcResult['clipped'] = 'none';
  if (code < 0) {
    code = 0;
    clipped = 'low';
  } else if (code > maxCode) {
    code = maxCode;
    clipped = 'high';
  }
  const reconstructed = convention === 'floor' ? (code + 0.5) * lsb : code * lsb;
  return {
    levels,
    maxCode,
    lsbVolts: lsb,
    idealCode,
    code,
    clipped,
    quantizationErrorVolts: vin - reconstructed,
    reconstructedVolts: reconstructed,
    quantizationNoiseRmsVolts: lsb / Math.sqrt(12),
  };
}

/* ---------------------------- Timing / FPS --------------------------- */

export function frameInterval(fps: number): number {
  requirePositive(fps, 'Frame rate');
  return 1 / fps;
}

export function fpsFromInterval(intervalSeconds: number): number {
  requirePositive(intervalSeconds, 'Frame interval');
  return 1 / intervalSeconds;
}

/**
 * Max frame rate for a sensor. Overlapped (global-shutter pipelined) mode:
 * period = max(exposure, readout). Sequential mode: period = exposure + readout.
 */
export function maxFps(exposureS: number, readoutS: number, overlapped: boolean): number {
  requirePositive(exposureS, 'Exposure time');
  requirePositive(readoutS, 'Readout time');
  return 1 / (overlapped ? Math.max(exposureS, readoutS) : exposureS + readoutS);
}

/** Motion blur in pixels = speed · exposure / object-space pixel size. */
export function motionBlurPx(speedMmPerS: number, exposureS: number, mmPerPixel: number): number {
  requireNonNegative(speedMmPerS, 'Object speed');
  requirePositive(exposureS, 'Exposure time');
  requirePositive(mmPerPixel, 'Pixel size in object space');
  return (speedMmPerS * exposureS) / mmPerPixel;
}

export function maxExposureForBlur(speedMmPerS: number, mmPerPixel: number, maxBlurPx: number): number {
  requirePositive(speedMmPerS, 'Object speed');
  requirePositive(mmPerPixel, 'Pixel size in object space');
  requirePositive(maxBlurPx, 'Allowed blur');
  return (maxBlurPx * mmPerPixel) / speedMmPerS;
}

/* ----------------------------- Optics -------------------------------- */

/** Thin lens: 1/f = 1/u + 1/v; returns image distance v. u must exceed f for a real image. */
export function thinLensImageDistance(focalMm: number, objectDistanceMm: number): number {
  requirePositive(focalMm, 'Focal length');
  requirePositive(objectDistanceMm, 'Object distance');
  if (objectDistanceMm <= focalMm) throw new ValidationError('Object distance must be greater than the focal length to form a real image.');
  return (focalMm * objectDistanceMm) / (objectDistanceMm - focalMm);
}

/** Magnification m = sensor dimension / FOV dimension (image size / object size). */
export function magnification(sensorMm: number, fovMm: number): number {
  requirePositive(sensorMm, 'Sensor dimension');
  requirePositive(fovMm, 'Field of view');
  return sensorMm / fovMm;
}

/** Thin-lens focal length for object distance u (object to lens principal plane) and magnification m: f = u·m/(1+m). */
export function focalLengthFor(objectDistanceMm: number, m: number): number {
  requirePositive(objectDistanceMm, 'Working distance');
  requirePositive(m, 'Magnification');
  return (objectDistanceMm * m) / (1 + m);
}

/** Pinhole approximation (u ≫ f): f ≈ u·sensor/FOV. */
export function focalLengthPinhole(objectDistanceMm: number, sensorMm: number, fovMm: number): number {
  requirePositive(objectDistanceMm, 'Working distance');
  return (objectDistanceMm * sensorMm) / requirePositive(fovMm, 'Field of view');
}

/** Thin lens FOV at object distance u: FOV = sensor·(u − f)/f. */
export function fovThinLens(sensorMm: number, focalMm: number, objectDistanceMm: number): number {
  requirePositive(sensorMm, 'Sensor dimension');
  requirePositive(focalMm, 'Focal length');
  requirePositive(objectDistanceMm, 'Object distance');
  if (objectDistanceMm <= focalMm) throw new ValidationError('Object distance must be greater than the focal length.');
  return (sensorMm * (objectDistanceMm - focalMm)) / focalMm;
}

/** Thin lens object distance for a desired magnification: u = f(1 + 1/m). */
export function objectDistanceFor(focalMm: number, m: number): number {
  requirePositive(focalMm, 'Focal length');
  requirePositive(m, 'Magnification');
  return focalMm * (1 + 1 / m);
}

/** Image distance (lens to sensor) for magnification m: v = f(1 + m). Extension beyond infinity focus = f·m. */
export function imageDistanceFor(focalMm: number, m: number): number {
  requirePositive(focalMm, 'Focal length');
  requireNonNegative(m, 'Magnification');
  return focalMm * (1 + m);
}

export function angularFovDeg(sensorMm: number, focalMm: number): number {
  requirePositive(sensorMm, 'Sensor dimension');
  requirePositive(focalMm, 'Focal length');
  return (2 * Math.atan(sensorMm / (2 * focalMm)) * 180) / Math.PI;
}

/** Airy disk diameter (first zero) on the image side: 2.44·λ·N_eff. λ in µm → result in µm. */
export function airyDiskUm(wavelengthNm: number, fNumber: number, m = 0): number {
  requirePositive(wavelengthNm, 'Wavelength');
  requirePositive(fNumber, 'F-number');
  requireNonNegative(m, 'Magnification');
  return 2.44 * (wavelengthNm / 1000) * fNumber * (1 + m);
}

/** Sensor Nyquist frequency in line pairs per mm: 1 / (2·pitch). */
export function nyquistLpPerMm(pixelPitchUm: number): number {
  requirePositive(pixelPitchUm, 'Pixel pitch');
  return 1000 / (2 * pixelPitchUm);
}

/**
 * Approximate total depth of field for close-up imaging:
 * DOF ≈ 2·N·c·(m + 1)/m², with c = acceptable circle of confusion on the sensor.
 */
export function depthOfFieldMm(fNumber: number, cocMm: number, m: number): number {
  requirePositive(fNumber, 'F-number');
  requirePositive(cocMm, 'Circle of confusion');
  requirePositive(m, 'Magnification');
  return (2 * fNumber * cocMm * (m + 1)) / (m * m);
}

/* ------------------------- Pixel measurement ------------------------- */

export interface SamplingResult {
  mmPerPixel: number;
  umPerPixel: number;
  pixelsPerMm: number;
}

export function sampling(fovMm: number, pixels: number): SamplingResult {
  requirePositive(fovMm, 'Field of view');
  requireInteger(pixels, 'Pixel count');
  const mmPerPixel = fovMm / pixels;
  return { mmPerPixel, umPerPixel: mmPerPixel * 1000, pixelsPerMm: 1 / mmPerPixel };
}

/** Object-space pixel size = pixel pitch / magnification. */
export function objectPixelUm(pixelPitchUm: number, m: number): number {
  requirePositive(pixelPitchUm, 'Pixel pitch');
  requirePositive(m, 'Magnification');
  return pixelPitchUm / m;
}

/* ------------------------------- Stereo ------------------------------ */

export function focalPx(focalMm: number, pixelPitchUm: number): number {
  requirePositive(focalMm, 'Focal length');
  requirePositive(pixelPitchUm, 'Pixel pitch');
  return focalMm / (pixelPitchUm / 1000);
}

/** Z = f_px · B / d (rectified, parallel cameras). Units of Z follow B. */
export function stereoDepth(focalPixels: number, baseline: number, disparityPx: number): number {
  requirePositive(focalPixels, 'Focal length (px)');
  requirePositive(baseline, 'Baseline');
  requirePositive(disparityPx, 'Disparity');
  return (focalPixels * baseline) / disparityPx;
}

export function stereoDisparity(focalPixels: number, baseline: number, depth: number): number {
  requirePositive(focalPixels, 'Focal length (px)');
  requirePositive(baseline, 'Baseline');
  requirePositive(depth, 'Depth');
  return (focalPixels * baseline) / depth;
}

/** First-order depth uncertainty ΔZ ≈ Z²·Δd / (f_px·B). */
export function stereoDepthError(focalPixels: number, baseline: number, depth: number, disparityErrorPx: number): number {
  requirePositive(focalPixels, 'Focal length (px)');
  requirePositive(baseline, 'Baseline');
  requirePositive(depth, 'Depth');
  requireNonNegative(disparityErrorPx, 'Disparity uncertainty');
  return (depth * depth * disparityErrorPx) / (focalPixels * baseline);
}

/* ------------------------------- Laser ------------------------------- */

/** Profile pitch along travel = speed / profile frequency. mm/s ÷ Hz = mm. */
export function profilePitch(speedMmPerS: number, frequencyHz: number): number {
  requirePositive(speedMmPerS, 'Speed');
  requirePositive(frequencyHz, 'Profile frequency');
  return speedMmPerS / frequencyHz;
}

export function requiredProfileFrequency(speedMmPerS: number, pitchMm: number): number {
  requirePositive(speedMmPerS, 'Speed');
  requirePositive(pitchMm, 'Profile pitch');
  return speedMmPerS / pitchMm;
}

export function maxSpeedForPitch(frequencyHz: number, pitchMm: number): number {
  requirePositive(frequencyHz, 'Profile frequency');
  requirePositive(pitchMm, 'Profile pitch');
  return frequencyHz * pitchMm;
}

/** Encoder: profiles are triggered every `divider` counts of an encoder with `resolutionMmPerCount`. */
export function encoderPitch(resolutionMmPerCount: number, divider: number): number {
  requirePositive(resolutionMmPerCount, 'Encoder resolution');
  requireInteger(divider, 'Trigger divider');
  return resolutionMmPerCount * divider;
}

/* ---------------------------- Uncertainty ---------------------------- */

export type Distribution = 'normal-k1' | 'normal-k2' | 'rectangular' | 'triangular' | 'u-shaped';

export const DIVISORS: Record<Distribution, number> = {
  'normal-k1': 1,
  'normal-k2': 2,
  rectangular: Math.sqrt(3),
  triangular: Math.sqrt(6),
  'u-shaped': Math.SQRT2,
};

export interface UncertaintyComponent {
  name: string;
  value: number;
  distribution: Distribution;
  sensitivity?: number;
}

export function uncertaintyBudget(components: UncertaintyComponent[], k = 2): { standard: { name: string; u: number }[]; combined: number; expanded: number; dominant: string } {
  if (components.length === 0) throw new ValidationError('Add at least one uncertainty component.');
  requirePositive(k, 'Coverage factor');
  const standard = components.map((c) => {
    requireNonNegative(c.value, `${c.name || 'Component'} value`);
    const s = c.sensitivity ?? 1;
    requireFinite(s, 'Sensitivity');
    return { name: c.name, u: (Math.abs(s) * c.value) / DIVISORS[c.distribution] };
  });
  const combined = Math.sqrt(standard.reduce((a, c) => a + c.u * c.u, 0));
  const dominant = standard.reduce((a, c) => (c.u > a.u ? c : a), standard[0]).name;
  return { standard, combined, expanded: k * combined, dominant };
}

/* ---------------------------- Sensor model --------------------------- */

export interface SensorSimResult {
  photons: number;
  electrons: number;
  saturated: boolean;
  shotNoiseE: number;
  totalNoiseE: number;
  snr: number;
  snrDb: number;
  voltage: number;
  dn: number;
  maxDn: number;
  dynamicRangeDb: number;
}

/**
 * Simplified linear camera model in the spirit of EMVA 1288:
 *  μe = η·μp (+ dark), clipped to full well; σ² = σ_d² + μe (shot);
 *  DN = K·μe with K = gain·(2^N−1)/FWC (system gain in DN/e⁻).
 */
export function sensorModel(params: {
  photonsPerPixel: number;
  qe: number;
  fullWellE: number;
  readNoiseE: number;
  darkCurrentEps: number;
  exposureS: number;
  analogGain: number;
  adcBits: number;
  conversionGainUvPerE: number;
}): SensorSimResult {
  const { photonsPerPixel, qe, fullWellE, readNoiseE, darkCurrentEps, exposureS, analogGain, adcBits, conversionGainUvPerE } = params;
  requireNonNegative(photonsPerPixel, 'Photons');
  requireRange(qe, 'Quantum efficiency', 0, 1);
  requirePositive(fullWellE, 'Full-well capacity');
  requireNonNegative(readNoiseE, 'Read noise');
  requireNonNegative(darkCurrentEps, 'Dark current');
  requirePositive(exposureS, 'Exposure');
  requirePositive(analogGain, 'Gain');
  requireInteger(adcBits, 'ADC bits');
  requirePositive(conversionGainUvPerE, 'Conversion gain');
  const signalE = qe * photonsPerPixel + darkCurrentEps * exposureS;
  const electrons = Math.min(signalE, fullWellE);
  const saturated = signalE >= fullWellE;
  const shotNoiseE = Math.sqrt(electrons);
  const totalNoiseE = Math.sqrt(electrons + readNoiseE ** 2);
  const snr = totalNoiseE > 0 ? (qe * photonsPerPixel) / totalNoiseE : 0;
  const maxDn = 2 ** adcBits - 1;
  const dn = Math.min(maxDn, Math.round((electrons / fullWellE) * maxDn * analogGain));
  return {
    photons: photonsPerPixel,
    electrons,
    saturated,
    shotNoiseE,
    totalNoiseE,
    snr,
    snrDb: snr > 0 ? 20 * Math.log10(snr) : -Infinity,
    voltage: (electrons * conversionGainUvPerE * 1e-6) * analogGain,
    dn,
    maxDn,
    dynamicRangeDb: readNoiseE > 0 ? 20 * Math.log10(fullWellE / readNoiseE) : Infinity,
  };
}

/* ------------------------------ Photon ------------------------------ */

export const PLANCK = 6.62607015e-34;
export const C_LIGHT = 299792458;

export function photonEnergyJ(wavelengthNm: number): number {
  requirePositive(wavelengthNm, 'Wavelength');
  return (PLANCK * C_LIGHT) / (wavelengthNm * 1e-9);
}
