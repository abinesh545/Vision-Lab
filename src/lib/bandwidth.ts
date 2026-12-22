import { ValidationError, requireInteger, requireNonNegative, requirePositive } from './units';

/**
 * Interface catalogue. `lineRateGbps` and `encoding` are nominal values from
 * the respective specifications. `defaultUsableMBps` is an ASSUMED typical
 * sustained payload for planning only — real throughput depends on host
 * controller, driver, packet size, CPU load, cable and topology. Every value
 * is user-editable in the UI.
 */
export interface InterfaceSpec {
  id: string;
  name: string;
  lineRateGbps: number;
  encoding: string;
  encodingEfficiency: number;
  defaultUsableMBps: number;
  maxCable: string;
  notes: string;
}

export const INTERFACES: InterfaceSpec[] = [
  { id: 'usb2', name: 'USB 2.0 Hi-Speed', lineRateGbps: 0.48, encoding: 'NRZI + bit stuffing', encodingEfficiency: 6 / 7, defaultUsableMBps: 40, maxCable: '5 m', notes: 'Half-duplex, shared bus; ~35–45 MB/s typical bulk payload.' },
  { id: 'usb5', name: 'USB 5Gbps (USB 3.2 Gen 1 / USB 3.0)', lineRateGbps: 5, encoding: '8b/10b', encodingEfficiency: 0.8, defaultUsableMBps: 380, maxCable: '~3 m passive (longer with active/optical)', notes: 'USB3 Vision cameras commonly sustain ~350–400 MB/s.' },
  { id: 'usb10', name: 'USB 10Gbps (USB 3.2 Gen 2)', lineRateGbps: 10, encoding: '128b/132b', encodingEfficiency: 128 / 132, defaultUsableMBps: 900, maxCable: '~1 m passive', notes: 'Few machine-vision cameras use Gen 2 today.' },
  { id: 'usb20', name: 'USB 20Gbps (USB 3.2 Gen 2×2)', lineRateGbps: 20, encoding: '128b/132b, 2 lanes', encodingEfficiency: 128 / 132, defaultUsableMBps: 1700, maxCable: '~1 m passive, Type-C only', notes: 'Host support is limited; verify the controller.' },
  { id: 'usb4', name: 'USB4 (40 Gbps)', lineRateGbps: 40, encoding: '128b/132b (tunnelled protocols)', encodingEfficiency: 128 / 132, defaultUsableMBps: 3000, maxCable: '0.8 m passive', notes: 'USB data is tunnelled; a USB 3.x camera on USB4 still runs at its own USB 3 rate.' },
  { id: 'gige', name: 'GigE (1000BASE-T)', lineRateGbps: 1, encoding: 'PAM-5 / 4D-TCM (PHY)', encodingEfficiency: 1, defaultUsableMBps: 115, maxCable: '100 m Cat5e/6', notes: '125 MB/s raw; ~110–118 MB/s GVSP payload with jumbo frames.' },
  { id: 'gige2.5', name: '2.5GigE (2.5GBASE-T)', lineRateGbps: 2.5, encoding: 'PAM-16 / 64B/65B', encodingEfficiency: 1, defaultUsableMBps: 290, maxCable: '100 m Cat5e', notes: 'Requires 2.5G-capable NIC and switch.' },
  { id: 'gige5', name: '5GigE (5GBASE-T)', lineRateGbps: 5, encoding: 'PAM-16 / 64B/65B', encodingEfficiency: 1, defaultUsableMBps: 580, maxCable: '100 m Cat6', notes: 'NIC driver tuning matters.' },
  { id: 'gige10', name: '10GigE (10GBASE-T / SFP+)', lineRateGbps: 10, encoding: '64b/66b (SFP+), PAM-16 (BASE-T)', encodingEfficiency: 1, defaultUsableMBps: 1150, maxCable: '100 m Cat6a / fibre km', notes: 'CPU load per packet becomes significant; use jumbo frames + RSS.' },
  { id: 'mipi4', name: 'MIPI CSI-2 D-PHY ×4 @ 2.5 Gbps/lane', lineRateGbps: 10, encoding: 'D-PHY (no line coding in HS mode)', encodingEfficiency: 1, defaultUsableMBps: 1100, maxCable: '~0.3 m (board/FPC)', notes: 'Lane rate is sensor/SoC dependent; see MIPI lane calculator.' },
  { id: 'cl-base', name: 'Camera Link Base', lineRateGbps: 2.04, encoding: 'Channel Link (parallel → LVDS)', encodingEfficiency: 1, defaultUsableMBps: 255, maxCable: '~10 m', notes: '24 bits × 85 MHz pixel clock.' },
  { id: 'cl-full', name: 'Camera Link Full', lineRateGbps: 5.44, encoding: 'Channel Link', encodingEfficiency: 1, defaultUsableMBps: 680, maxCable: '~10 m (2 cables)', notes: '64 bits × 85 MHz.' },
  { id: 'cxp6x1', name: 'CoaXPress CXP-6 ×1', lineRateGbps: 6.25, encoding: '8b/10b', encodingEfficiency: 0.8, defaultUsableMBps: 600, maxCable: '~40 m (cable dependent)', notes: 'Power + control over the same coax.' },
  { id: 'cxp12x4', name: 'CoaXPress CXP-12 ×4', lineRateGbps: 50, encoding: '8b/10b', encodingEfficiency: 0.8, defaultUsableMBps: 4800, maxCable: '~30–40 m', notes: 'Requires CXP frame grabber.' },
];

export function getInterface(id: string): InterfaceSpec {
  const i = INTERFACES.find((x) => x.id === id);
  if (!i) throw new ValidationError(`Unknown interface "${id}".`);
  return i;
}

export interface BandwidthInput {
  frameBytes: number;
  fps: number;
  cameras: number;
  compressionRatio: number;
  protocolOverheadPct: number;
  safetyMarginPct: number;
}

export interface BandwidthResult {
  perCameraPayloadBps: number;
  totalPayloadBps: number;
  totalWithOverheadBps: number;
  requiredBps: number;
  perCameraMBps: number;
  totalMBps: number;
  requiredMBps: number;
}

/** Bytes per second figures use decimal MB (1e6 B). Returned *Bps are bytes/s. */
export function bandwidth(input: BandwidthInput): BandwidthResult {
  const { frameBytes, fps, cameras, compressionRatio, protocolOverheadPct, safetyMarginPct } = input;
  requirePositive(frameBytes, 'Frame size');
  requirePositive(fps, 'Frame rate');
  requireInteger(cameras, 'Number of cameras');
  requirePositive(compressionRatio, 'Compression ratio');
  if (compressionRatio < 1) throw new ValidationError('Compression ratio must be ≥ 1 (1 = uncompressed).');
  requireNonNegative(protocolOverheadPct, 'Protocol overhead');
  requireNonNegative(safetyMarginPct, 'Safety margin');
  const perCam = (frameBytes / compressionRatio) * fps;
  const total = perCam * cameras;
  const withOverhead = total * (1 + protocolOverheadPct / 100);
  const required = withOverhead * (1 + safetyMarginPct / 100);
  return {
    perCameraPayloadBps: perCam,
    totalPayloadBps: total,
    totalWithOverheadBps: withOverhead,
    requiredBps: required,
    perCameraMBps: perCam / 1e6,
    totalMBps: total / 1e6,
    requiredMBps: required / 1e6,
  };
}

/** MIPI CSI-2 required lane rate. */
export function mipiLanes(params: { width: number; height: number; bitsPerPixel: number; fps: number; lanes: number; laneRateGbps: number; blankingOverheadPct: number; protocolOverheadPct: number }) {
  const { width, height, bitsPerPixel, fps, lanes, laneRateGbps, blankingOverheadPct, protocolOverheadPct } = params;
  requireInteger(width, 'Width');
  requireInteger(height, 'Height');
  requirePositive(bitsPerPixel, 'Bits per pixel');
  requirePositive(fps, 'Frame rate');
  requireInteger(lanes, 'Lanes');
  requirePositive(laneRateGbps, 'Lane rate');
  requireNonNegative(blankingOverheadPct, 'Blanking overhead');
  requireNonNegative(protocolOverheadPct, 'Protocol overhead');
  const payloadBps = width * height * bitsPerPixel * fps;
  const requiredBps = payloadBps * (1 + blankingOverheadPct / 100) * (1 + protocolOverheadPct / 100);
  const capacityBps = lanes * laneRateGbps * 1e9;
  return {
    payloadBps,
    requiredBps,
    capacityBps,
    perLaneRequiredGbps: requiredBps / lanes / 1e9,
    utilization: requiredBps / capacityBps,
    minLanes: Math.ceil(requiredBps / (laneRateGbps * 1e9)),
  };
}

/* ------------------------------- Storage ----------------------------- */

export interface StorageInput {
  imageBytes: number;
  fps: number;
  cameras: number;
  compressionRatio: number;
  metadataBytesPerImage: number;
  dutyCyclePct: number;
  hoursPerDay: number;
  shiftHours: number;
  retentionDays: number;
  storageMarginPct: number;
  availableBytes: number;
  diskWriteBps: number;
}

export interface StorageResult {
  bytesPerImage: number;
  bytesPerSecond: number;
  perMinute: number;
  perHour: number;
  perShift: number;
  perDay: number;
  per30Days: number;
  imagesPerDay: number;
  imagesRetention: number;
  retentionBytes: number;
  requiredCapacity: number;
  recordingSecondsAvailable: number;
  requiredWriteBps: number;
  diskOk: boolean;
  diskUtilization: number;
}

export function storagePlan(i: StorageInput): StorageResult {
  requirePositive(i.imageBytes, 'Image size');
  requirePositive(i.fps, 'Frame rate');
  requireInteger(i.cameras, 'Number of cameras');
  requirePositive(i.compressionRatio, 'Compression ratio');
  if (i.compressionRatio < 1) throw new ValidationError('Compression ratio must be ≥ 1.');
  requireNonNegative(i.metadataBytesPerImage, 'Metadata');
  if (i.dutyCyclePct <= 0 || i.dutyCyclePct > 100) throw new ValidationError('Duty cycle must be in (0, 100] %.');
  if (i.hoursPerDay <= 0 || i.hoursPerDay > 24) throw new ValidationError('Recording hours per day must be in (0, 24].');
  requirePositive(i.shiftHours, 'Shift length');
  requirePositive(i.retentionDays, 'Retention period');
  requireNonNegative(i.storageMarginPct, 'Storage margin');
  requireNonNegative(i.availableBytes, 'Available disk space');
  requirePositive(i.diskWriteBps, 'Disk write throughput');

  const bytesPerImage = i.imageBytes / i.compressionRatio + i.metadataBytesPerImage;
  const instantaneous = bytesPerImage * i.fps * i.cameras; // while recording
  const duty = i.dutyCyclePct / 100;
  const avg = instantaneous * duty;
  const perHour = avg * 3600;
  const perDay = perHour * i.hoursPerDay;
  const retentionBytes = perDay * i.retentionDays;
  return {
    bytesPerImage,
    bytesPerSecond: avg,
    perMinute: avg * 60,
    perHour,
    perShift: perHour * i.shiftHours,
    perDay,
    per30Days: perDay * 30,
    imagesPerDay: i.fps * i.cameras * duty * 3600 * i.hoursPerDay,
    imagesRetention: i.fps * i.cameras * duty * 3600 * i.hoursPerDay * i.retentionDays,
    retentionBytes,
    requiredCapacity: retentionBytes * (1 + i.storageMarginPct / 100),
    recordingSecondsAvailable: avg > 0 ? i.availableBytes / avg : Infinity,
    requiredWriteBps: instantaneous,
    diskOk: instantaneous <= i.diskWriteBps,
    diskUtilization: instantaneous / i.diskWriteBps,
  };
}
