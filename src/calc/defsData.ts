/* Calculators 1–17: image size, compression, ADC, timing, bandwidth, storage. */
import type { CalcDefinition, CalcResult } from './types';
import { num, str, bool, s, t, formatInput, bppOf, byteUnitOptions, widthInput, heightInput } from './helpers';
import * as E from '../lib/engineering';
import { frameSize, getPixelFormat } from '../lib/pixelFormats';
import { INTERFACES, bandwidth, storagePlan, getInterface } from '../lib/bandwidth';
import { formatBytes, formatBitRate, formatDuration, toBytes, ValidationError, requireInteger, requirePositive } from '../lib/units';

const both = (b: number) => `${formatBytes(b, 'decimal')}  (${formatBytes(b, 'binary')})`;

export const dataCalculators: CalcDefinition[] = [
  {
    id: 'res-mp', number: 1, title: 'Resolution ↔ megapixels', category: 'Image size', chapter: 'm13',
    description: 'Convert sensor resolution (width × height) to megapixels, or estimate dimensions from a megapixel count and aspect ratio.',
    formulas: [String.raw`\text{MP} = \frac{W \times H}{10^6}`, String.raw`H = \sqrt{\frac{\text{MP}\cdot10^6 \cdot a_h}{a_w}},\; W = H\frac{a_w}{a_h}`],
    variables: [{ symbol: 'W, H', meaning: 'image width and height', unit: 'px' }, { symbol: 'MP', meaning: 'megapixels (10⁶ pixels, decimal)', unit: 'MP' }, { symbol: 'a_w : a_h', meaning: 'aspect ratio', unit: '—' }],
    assumptions: ['1 MP = 1,000,000 pixels (decimal SI prefix).', 'Reverse mode yields ideal non-integer dimensions; real sensors round to multiples of 2, 4, 8 or 16.'],
    theoryVsPractice: 'Datasheet "5 MP" is often rounded: 2448 × 2048 = 5.01 MP. Active pixels may differ from total pixels (optical black rows, margins).',
    reverse: 'Select "MP → dimensions" to compute width and height from MP and aspect ratio.',
    inputs: [
      { key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Dimensions → MP' }, { value: 'reverse', label: 'MP → dimensions' }] },
      { ...widthInput(), visibleWhen: (v) => v.mode === 'forward' },
      { ...heightInput(), visibleWhen: (v) => v.mode === 'forward' },
      { key: 'mp', label: 'Megapixels', unit: 'MP', default: 20, visibleWhen: (v) => v.mode === 'reverse' },
      { key: 'aw', label: 'Aspect width', default: 3, visibleWhen: (v) => v.mode === 'reverse' },
      { key: 'ah', label: 'Aspect height', default: 2, visibleWhen: (v) => v.mode === 'reverse' },
    ],
    presets: [
      { name: '1000 × 1000', values: { mode: 'forward', width: 1000, height: 1000 } },
      { name: '1600 × 720', values: { mode: 'forward', width: 1600, height: 720 } },
      { name: 'Sony IMX264 2448 × 2048', values: { mode: 'forward', width: 2448, height: 2048 } },
      { name: '20 MP, 3:2', values: { mode: 'reverse', mp: 20, aw: 3, ah: 2 } },
    ],
    compute: (v) => {
      if (v.mode === 'reverse') {
        const mp = num(v, 'mp'), aw = num(v, 'aw'), ah = num(v, 'ah');
        const d = E.dimensionsFromMp(mp, aw, ah);
        return {
          steps: [
            { label: 'Total pixels', tex: String.raw`N = ${t(mp)}\times10^6 = ${t(mp * 1e6)}` },
            { label: 'Height', tex: String.raw`H=\sqrt{${t(mp * 1e6)}\cdot${t(ah)}/${t(aw)}} = ${t(d.height)}` },
            { label: 'Width', tex: String.raw`W = ${t(d.height)}\cdot${t(aw)}/${t(ah)} = ${t(d.width)}` },
          ],
          outputs: [
            { label: 'Width', value: `${s(d.width, 6)} px (≈ ${Math.round(d.width)})`, kind: 'theoretical', emphasis: true },
            { label: 'Height', value: `${s(d.height, 6)} px (≈ ${Math.round(d.height)})`, kind: 'theoretical', emphasis: true },
          ],
          warnings: ['Real sensors use integer dimensions rounded to the readout granularity.'],
        };
      }
      const w = num(v, 'width'), h = num(v, 'height');
      const mp = E.megapixels(w, h);
      return {
        steps: [{ label: 'Pixel count', tex: String.raw`N = ${t(w)}\times${t(h)} = ${t(w * h, 12)}` }, { label: 'Megapixels', tex: String.raw`\text{MP} = ${t(w * h, 12)}/10^6 = ${t(mp, 6)}` }],
        outputs: [
          { label: 'Megapixels', value: `${s(mp, 6)} MP`, kind: 'theoretical', emphasis: true },
          { label: 'Pixel count', value: (w * h).toLocaleString('en-US'), kind: 'theoretical' },
          { label: 'Aspect ratio', value: `${s(w / h, 4)} : 1`, kind: 'theoretical' },
        ],
        warnings: [],
      };
    },
  },
  {
    id: 'mp-mb', number: 2, title: 'MP → MB', category: 'Image size', chapter: 'm13',
    description: 'Uncompressed frame size in megabytes for a given megapixel count and pixel format.',
    formulas: [String.raw`S_\text{bytes} = \frac{\text{MP}\cdot10^6\cdot b_\text{px}}{8}`, String.raw`S_\text{MB} = S/10^6,\quad S_\text{MiB}=S/2^{20}`],
    variables: [{ symbol: 'b_px', meaning: 'allocated bits per pixel of the pixel format', unit: 'bit' }, { symbol: 'S', meaning: 'frame size', unit: 'B' }],
    assumptions: ['No row padding, headers, chunk data or metadata.', 'Packed formats pack continuously across the whole frame.'],
    theoryVsPractice: 'Actual buffers may be larger due to stride alignment and chunk/metadata. Use "Raw image size" for stride.',
    inputs: [{ key: 'mp', label: 'Megapixels', unit: 'MP', default: 1, min: 0 }, formatInput('Mono8')],
    presets: [
      { name: '1 MP Mono8', values: { mp: 1, format: 'Mono8' } },
      { name: '1 MP BayerRG12p', values: { mp: 1, format: 'BayerRG12p' } },
      { name: '1 MP RGB48', values: { mp: 1, format: 'RGB16' } },
      { name: '20 MP RGB24', values: { mp: 20, format: 'RGB8' } },
    ],
    compute: (v) => {
      const mp = num(v, 'mp'); const pf = getPixelFormat(str(v, 'format'));
      const b = E.mpToBytes(mp, pf.allocatedBits);
      return {
        steps: [
          { label: 'Bits per pixel', text: `${pf.label}: ${pf.allocatedBits} allocated bits (${pf.validBits} valid)` },
          { label: 'Bytes', tex: String.raw`S = ${t(mp)}\times10^6\times${pf.allocatedBits}/8 = ${t(b, 10)}\ \text{B}` },
          { label: 'Decimal', tex: String.raw`${t(b, 10)}/10^6 = ${t(b / 1e6, 6)}\ \text{MB}` },
          { label: 'Binary', tex: String.raw`${t(b, 10)}/1{,}048{,}576 = ${t(b / 1048576, 6)}\ \text{MiB}` },
        ],
        outputs: [
          { label: 'Size (decimal)', value: `${s(b / 1e6, 6)} MB`, kind: 'theoretical', emphasis: true },
          { label: 'Size (binary)', value: `${s(b / 1048576, 6)} MiB`, kind: 'theoretical' },
          { label: 'Bytes', value: b.toLocaleString('en-US'), kind: 'theoretical' },
        ],
        warnings: pf.packed ? [] : pf.validBits < pf.allocatedBits ? [`${pf.allocatedBits - pf.validBits / pf.channels} padding bits per sample are stored but carry no information.`] : [],
      };
    },
  },
  {
    id: 'mb-mp', number: 3, title: 'MB → MP (format known)', category: 'Image size', chapter: 'm13',
    description: 'How many megapixels a buffer of a given size holds when the pixel format is known.',
    formulas: [String.raw`\text{MP} = \frac{8\,S_\text{bytes}}{b_\text{px}\cdot10^6}`],
    variables: [{ symbol: 'S', meaning: 'buffer size', unit: 'B' }, { symbol: 'b_px', meaning: 'bits per pixel', unit: 'bit' }],
    assumptions: ['Buffer contains only pixel data (no padding or headers).', 'Only valid for uncompressed data — a JPEG file size cannot be converted to MP.'],
    theoryVsPractice: 'If a camera reports a payload size larger than W×H×bpp/8, the difference is padding, chunk data or a trailer.',
    reverse: 'This is the reverse of "MP → MB".',
    inputs: [{ key: 'size', label: 'Buffer size', default: 3, min: 0 }, { key: 'unit', label: 'Unit', type: 'select', default: 'MB', options: byteUnitOptions }, formatInput('RGB8')],
    presets: [{ name: '3 MB of RGB24', values: { size: 3, unit: 'MB', format: 'RGB8' } }, { name: '1.5 MB of Mono12p', values: { size: 1.5, unit: 'MB', format: 'Mono12p' } }, { name: '8 MiB of Mono16', values: { size: 8, unit: 'MiB', format: 'Mono16' } }],
    compute: (v) => {
      const bytes = toBytes(num(v, 'size'), str(v, 'unit')); const bpp = bppOf(str(v, 'format'));
      const mp = E.bytesToMp(bytes, bpp);
      return {
        steps: [{ label: 'Bytes', tex: String.raw`S = ${t(bytes, 10)}\ \text{B}` }, { label: 'Pixels', tex: String.raw`N = 8\times${t(bytes, 10)}/${bpp} = ${t(mp * 1e6, 10)}` }],
        outputs: [{ label: 'Megapixels', value: `${s(mp, 6)} MP`, kind: 'theoretical', emphasis: true }, { label: 'Pixels', value: Math.floor(mp * 1e6).toLocaleString('en-US'), kind: 'theoretical' }],
        warnings: [],
      };
    },
  },
  {
    id: 'pixel-count', number: 4, title: 'Pixel count (ROI, binning, decimation)', category: 'Image size', chapter: 'm14',
    description: 'Effective output pixel count after region-of-interest, binning and decimation, and the number of stored samples.',
    formulas: [String.raw`W_\text{out} = \left\lfloor \frac{W_\text{ROI}}{b_x d_x} \right\rfloor,\; H_\text{out} = \left\lfloor \frac{H_\text{ROI}}{b_y d_y} \right\rfloor`, String.raw`N_\text{samples} = W_\text{out} H_\text{out} \cdot c`],
    variables: [{ symbol: 'b', meaning: 'binning factor', unit: '—' }, { symbol: 'd', meaning: 'decimation factor', unit: '—' }, { symbol: 'c', meaning: 'channels per pixel', unit: '—' }],
    assumptions: ['Binning and decimation are applied symmetrically per axis.', 'Some cameras restrict ROI offset/size increments.'],
    theoryVsPractice: 'Colour sensors often bin same-colour photosites or are restricted to decimation; check the camera feature description.',
    inputs: [widthInput(2448), heightInput(2048), { key: 'bin', label: 'Binning (per axis)', default: 1, min: 1, step: 1 }, { key: 'dec', label: 'Decimation (per axis)', default: 1, min: 1, step: 1 }, { key: 'ch', label: 'Channels per pixel', default: 1, min: 1, step: 1 }],
    presets: [{ name: '5 MP full', values: { width: 2448, height: 2048, bin: 1, dec: 1, ch: 1 } }, { name: '2×2 binning', values: { width: 2448, height: 2048, bin: 2, dec: 1, ch: 1 } }, { name: 'ROI 1024×512 RGB', values: { width: 1024, height: 512, bin: 1, dec: 1, ch: 3 } }],
    compute: (v) => {
      const w = num(v, 'width'), h = num(v, 'height'), b = requireInteger(num(v, 'bin'), 'Binning'), d = requireInteger(num(v, 'dec'), 'Decimation'), c = requireInteger(num(v, 'ch'), 'Channels');
      requireInteger(w, 'Width'); requireInteger(h, 'Height');
      const wo = Math.floor(w / (b * d)), ho = Math.floor(h / (b * d));
      if (wo < 1 || ho < 1) throw new ValidationError('Binning × decimation exceeds the ROI size.');
      return {
        steps: [{ label: 'Output width', tex: String.raw`\lfloor ${w}/(${b}\cdot${d}) \rfloor = ${wo}` }, { label: 'Output height', tex: String.raw`\lfloor ${h}/(${b}\cdot${d}) \rfloor = ${ho}` }, { label: 'Samples', tex: String.raw`${wo}\times${ho}\times${c} = ${t(wo * ho * c, 12)}` }],
        outputs: [
          { label: 'Output resolution', value: `${wo} × ${ho}`, kind: 'theoretical', emphasis: true },
          { label: 'Pixels', value: (wo * ho).toLocaleString('en-US'), kind: 'theoretical' },
          { label: 'Megapixels', value: `${s((wo * ho) / 1e6, 5)} MP`, kind: 'theoretical' },
          { label: 'Stored samples', value: (wo * ho * c).toLocaleString('en-US'), kind: 'theoretical' },
          { label: 'Data reduction vs full ROI', value: `${s((w * h) / (wo * ho), 4)}×`, kind: 'theoretical' },
        ],
        warnings: b > 1 ? ['Binning sums/averages charge or digital values (improves SNR); decimation skips pixels (no SNR gain, risk of aliasing).'] : [],
      };
    },
  },
  {
    id: 'raw-size', number: 5, title: 'Raw image size (stride & padding)', category: 'Image size', chapter: 'm11',
    description: 'Exact buffer size including line stride alignment and per-frame metadata.',
    formulas: [String.raw`B_\text{line} = \left\lceil \frac{W\, b_\text{px}}{8}\right\rceil`, String.raw`\text{stride} = A\left\lceil \frac{B_\text{line}}{A} \right\rceil`, String.raw`S = \text{stride}\times H + S_\text{meta}`],
    variables: [{ symbol: 'A', meaning: 'row alignment', unit: 'B' }, { symbol: 'stride', meaning: 'bytes from the start of one row to the next', unit: 'B' }, { symbol: 'S_meta', meaning: 'header / chunk / trailer bytes', unit: 'B' }],
    assumptions: ['Packed formats pack continuously along a row and each row starts on a byte boundary.', 'Metadata is a fixed size per frame.'],
    theoryVsPractice: 'GenICam transports usually send tightly packed lines; padding appears in host libraries (e.g. Windows BMP rows are 4-byte aligned, GPU textures often 256-byte aligned).',
    inputs: [widthInput(1001), heightInput(1000), formatInput('RGB8'), { key: 'align', label: 'Row alignment', unit: 'B', type: 'select', default: '4', options: ['1', '2', '4', '8', '16', '32', '64', '256'].map((x) => ({ value: x, label: `${x} B` })) }, { key: 'meta', label: 'Metadata per frame', unit: 'B', default: 0, min: 0 }],
    presets: [{ name: 'BMP 1001×1000 RGB24', values: { width: 1001, height: 1000, format: 'RGB8', align: '4', meta: 54 } }, { name: '1000×1000 Mono8 tight', values: { width: 1000, height: 1000, format: 'Mono8', align: '1', meta: 0 } }, { name: 'Mono12p odd width', values: { width: 1001, height: 1000, format: 'Mono12p', align: '1', meta: 0 } }],
    compute: (v) => {
      const pf = getPixelFormat(str(v, 'format')); const A = Number(str(v, 'align')); const meta = num(v, 'meta');
      if (meta < 0) throw new ValidationError('Metadata must not be negative.');
      const r = frameSize(num(v, 'width'), num(v, 'height'), pf.allocatedBits, A, pf.validBits);
      const total = r.frameBytes + meta;
      return {
        steps: [
          { label: 'Bits per row', tex: String.raw`${num(v, 'width')}\times${pf.allocatedBits} = ${t(r.payloadBitsPerLine, 12)}\ \text{bit}` },
          { label: 'Bytes per row', tex: String.raw`\lceil ${t(r.payloadBitsPerLine, 12)}/8 \rceil = ${r.bytesPerLine}` },
          { label: 'Stride', tex: String.raw`${A}\lceil ${r.bytesPerLine}/${A}\rceil = ${r.stride}\ \text{B}\ (\text{padding } ${r.paddingPerLine}\ \text{B})` },
          { label: 'Frame', tex: String.raw`${r.stride}\times${num(v, 'height')} + ${meta} = ${t(total, 12)}\ \text{B}` },
        ],
        outputs: [
          { label: 'Total buffer', value: both(total), kind: 'theoretical', emphasis: true },
          { label: 'Stride', value: `${r.stride} B`, kind: 'theoretical' },
          { label: 'Padding per row', value: `${r.paddingPerLine} B`, kind: 'theoretical' },
          { label: 'Storage efficiency (valid bits / stored bits)', value: `${s(r.efficiency * 100, 4)} %`, kind: 'theoretical' },
        ],
        warnings: r.paddingPerLine > 0 ? ['Never index pixels as y·W·bytesPerPixel when stride ≠ W·bytesPerPixel — use y·stride.'] : [],
      };
    },
  },
  {
    id: 'packed-unpacked', number: 6, title: 'Packed vs unpacked size', category: 'Image size', chapter: 'm12',
    description: 'Compare packed (Mono10p/Mono12p) and unpacked 16-bit container storage for the same sensor data.',
    formulas: [String.raw`S_\text{packed} = \frac{W H n}{8}`, String.raw`S_\text{unpacked} = W H \cdot 2`, String.raw`\text{saving} = 1-\frac{n}{16}`],
    variables: [{ symbol: 'n', meaning: 'ADC bit depth (valid bits)', unit: 'bit' }],
    assumptions: ['Unpacked = LSB-aligned in a 16-bit little-endian container.', 'Rows are tightly packed.'],
    theoryVsPractice: 'Packing saves link bandwidth; most host libraries unpack to 16-bit before processing, costing CPU time.',
    inputs: [widthInput(1000), heightInput(1000), { key: 'bits', label: 'Bit depth', type: 'select', default: '12', options: ['8', '10', '12', '14'].map((x) => ({ value: x, label: `${x}-bit` })) }],
    presets: [{ name: '1000×1000 12-bit', values: { width: 1000, height: 1000, bits: '12' } }, { name: '1000×1000 10-bit', values: { width: 1000, height: 1000, bits: '10' } }, { name: '5 MP 12-bit', values: { width: 2448, height: 2048, bits: '12' } }],
    compute: (v) => {
      const w = num(v, 'width'), h = num(v, 'height'), n = Number(str(v, 'bits'));
      const p = frameSize(w, h, n).frameBytes; const u = frameSize(w, h, n <= 8 ? 8 : 16).frameBytes;
      return {
        steps: [{ label: 'Packed', tex: String.raw`\lceil ${w}\cdot${n}/8\rceil\cdot${h} = ${t(p, 12)}\ \text{B}` }, { label: 'Unpacked', tex: String.raw`${w}\cdot${h}\cdot${n <= 8 ? 1 : 2} = ${t(u, 12)}\ \text{B}` }],
        outputs: [
          { label: 'Packed', value: both(p), kind: 'theoretical', emphasis: true },
          { label: 'Unpacked (16-bit container)', value: both(u), kind: 'theoretical', emphasis: true },
          { label: 'Saving by packing', value: `${s((1 - p / u) * 100, 4)} %`, kind: 'theoretical' },
          { label: 'Wasted bits per sample when unpacked', value: `${n <= 8 ? 0 : 16 - n} bit`, kind: 'theoretical' },
        ],
        table: { headers: ['Representation', 'Bytes / pixel', 'Frame bytes'], rows: [['Packed ' + n + '-bit', s(n / 8, 4), p.toLocaleString('en-US')], ['Unpacked 16-bit', n <= 8 ? 1 : 2, u.toLocaleString('en-US')]] },
        warnings: [],
      };
    },
  },
  {
    id: 'adc', number: 7, title: 'ADC quantization', category: 'ADC', chapter: 'm07',
    description: 'Ideal ADC conversion from analog voltage to digital code with LSB size, clipping and quantization error; reverse: code → voltage.',
    formulas: [String.raw`\text{LSB} = \frac{V_\text{ref}}{2^N}`, String.raw`D = \operatorname{clip}\left(\left\lfloor \frac{V_\text{in}}{\text{LSB}}\right\rfloor, 0, 2^N-1\right)`, String.raw`\sigma_q = \frac{\text{LSB}}{\sqrt{12}}`],
    variables: [{ symbol: 'V_in', meaning: 'analog input', unit: 'V' }, { symbol: 'V_ref', meaning: 'full-scale reference', unit: 'V' }, { symbol: 'N', meaning: 'resolution', unit: 'bit' }, { symbol: 'D', meaning: 'output code', unit: 'DN' }],
    assumptions: ['Ideal unipolar ADC, no offset, gain error, INL/DNL or noise.', 'Some texts use V_ref/(2^N − 1) as LSB; then 1 V → 2047.5 → 2047 or 2048 depending on rounding.'],
    theoryVsPractice: 'Real image-sensor ADCs (column-parallel single-slope or SAR) have offset (black level), noise of several DN and nonlinearity; datasheets specify them via EMVA 1288.',
    reverse: 'Select "Code → voltage".',
    inputs: [
      { key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Voltage → code' }, { value: 'reverse', label: 'Code → voltage' }] },
      { key: 'vin', label: 'Input voltage', unit: 'V', default: 1, visibleWhen: (v) => v.mode === 'forward' },
      { key: 'code', label: 'Digital code', unit: 'DN', default: 2048, visibleWhen: (v) => v.mode === 'reverse' },
      { key: 'vref', label: 'Reference voltage', unit: 'V', default: 2, min: 0 },
      { key: 'bits', label: 'Resolution', unit: 'bit', default: 12, min: 1, max: 32, step: 1 },
      { key: 'conv', label: 'Rounding', type: 'select', default: 'floor', options: [{ value: 'floor', label: 'Truncate (floor)' }, { value: 'round', label: 'Round to nearest' }], visibleWhen: (v) => v.mode === 'forward' },
    ],
    presets: [{ name: 'Spec example 1 V / 2 V / 12-bit', values: { mode: 'forward', vin: 1, vref: 2, bits: 12, conv: 'floor' } }, { name: '8-bit half scale', values: { mode: 'forward', vin: 1, vref: 2, bits: 8, conv: 'floor' } }, { name: 'Over-range 2.5 V', values: { mode: 'forward', vin: 2.5, vref: 2, bits: 12, conv: 'floor' } }, { name: 'Code 4095 → V', values: { mode: 'reverse', code: 4095, vref: 2, bits: 12 } }],
    compute: (v) => {
      const vref = num(v, 'vref'), bits = num(v, 'bits');
      if (v.mode === 'reverse') {
        const code = num(v, 'code'); const lsb = E.adcConvert(0, vref, bits).lsbVolts; const max = 2 ** bits - 1;
        requireInteger(code, 'Code', 0);
        if (code > max) throw new ValidationError(`Code must be ≤ ${max} for ${bits} bits.`);
        return {
          steps: [{ label: 'LSB', tex: String.raw`${vref}/2^{${bits}} = ${t(lsb * 1e6, 6)}\ \mu\text{V}` }, { label: 'Lower edge', tex: String.raw`${code}\times\text{LSB} = ${t(code * lsb, 7)}\ \text{V}` }],
          outputs: [{ label: 'Voltage interval', value: `${s(code * lsb, 7)} V … ${s((code + 1) * lsb, 7)} V`, kind: 'theoretical', emphasis: true }, { label: 'Mid-step estimate', value: `${s((code + 0.5) * lsb, 7)} V`, kind: 'theoretical' }],
          warnings: ['A code identifies an interval of width 1 LSB, not a single voltage.'],
        };
      }
      const r = E.adcConvert(num(v, 'vin'), vref, bits, str(v, 'conv') as E.AdcConvention);
      return {
        steps: [
          { label: 'Levels', tex: String.raw`2^{${bits}} = ${t(r.levels, 12)}\ \text{codes } (0 \ldots ${t(r.maxCode, 12)})` },
          { label: 'LSB size', tex: String.raw`\text{LSB} = ${vref}/${t(r.levels, 12)} = ${t(r.lsbVolts * 1e6, 6)}\ \mu\text{V}` },
          { label: 'Ideal code', tex: String.raw`${num(v, 'vin')}/${t(r.lsbVolts, 8)} = ${t(r.idealCode, 8)}` },
          { label: 'Quantize & clip', tex: String.raw`D = ${r.code}` },
        ],
        outputs: [
          { label: 'Digital code (decimal)', value: String(r.code), kind: 'theoretical', emphasis: true },
          { label: 'Binary', value: r.code.toString(2).padStart(bits, '0'), kind: 'theoretical' },
          { label: 'Hexadecimal', value: '0x' + r.code.toString(16).toUpperCase(), kind: 'theoretical' },
          { label: 'LSB', value: `${s(r.lsbVolts * 1e6, 5)} µV`, kind: 'theoretical' },
          { label: 'Quantization noise (rms)', value: `${s(r.quantizationNoiseRmsVolts * 1e6, 4)} µV`, kind: 'theoretical' },
          { label: 'Stored as', value: bits <= 8 ? 'Mono8: 1 byte' : bits <= 16 ? `Mono${bits}: 2 bytes LE (${16 - bits} unused bits) or packed ${bits}/8 bytes` : '4 bytes', kind: 'theoretical' },
        ],
        warnings: r.clipped === 'high' ? ['Input ≥ full scale: output saturated at maximum code (clipping). Information above V_ref is lost.'] : r.clipped === 'low' ? ['Negative input clipped to 0.'] : [],
      };
    },
  },
  {
    id: 'compression-ratio', number: 8, title: 'Compression ratio', category: 'Compression', chapter: 'm12',
    description: 'Ratio of uncompressed to compressed size. Reverse: compressed size for a given ratio.',
    formulas: [String.raw`CR = \frac{S_\text{uncompressed}}{S_\text{compressed}}`],
    variables: [{ symbol: 'CR', meaning: 'compression ratio', unit: '—' }],
    assumptions: ['Uncompressed reference = W × H × bpp / 8 (no padding).'],
    theoryVsPractice: 'Compression ratio depends strongly on image content, noise and settings — measure on representative images.',
    reverse: 'Select "Ratio → compressed size".',
    inputs: [
      { key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Sizes → ratio' }, { value: 'reverse', label: 'Ratio → compressed size' }] },
      widthInput(1000), heightInput(444), formatInput('RGB8'),
      { key: 'kb', label: 'Compressed size', unit: 'kB', default: 64.1, visibleWhen: (v) => v.mode === 'forward' },
      { key: 'cr', label: 'Compression ratio', unit: ':1', default: 10, visibleWhen: (v) => v.mode === 'reverse' },
    ],
    presets: [{ name: 'Spec JPEG 1000×444, 64.1 kB', values: { mode: 'forward', width: 1000, height: 444, format: 'RGB8', kb: 64.1 } }, { name: '5 MP Mono8 at 4:1', values: { mode: 'reverse', width: 2448, height: 2048, format: 'Mono8', cr: 4 } }],
    compute: (v) => {
      const u = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      if (v.mode === 'reverse') {
        const cr = requirePositive(num(v, 'cr'), 'Ratio');
        return { steps: [{ label: 'Uncompressed', tex: String.raw`S_u = ${t(u, 12)}\ \text{B}` }, { label: 'Compressed', tex: String.raw`S_c = ${t(u, 12)}/${cr} = ${t(u / cr, 8)}\ \text{B}` }], outputs: [{ label: 'Compressed size', value: both(u / cr), kind: 'estimate', emphasis: true }], warnings: [] };
      }
      const c = num(v, 'kb') * 1000; const cr = E.compressionRatio(u, c);
      return {
        steps: [{ label: 'Uncompressed', tex: String.raw`S_u = ${t(u, 12)}\ \text{B}` }, { label: 'Compressed', tex: String.raw`S_c = ${t(c, 8)}\ \text{B}` }, { label: 'Ratio', tex: String.raw`CR = ${t(u, 12)}/${t(c, 8)} = ${t(cr, 5)}` }],
        outputs: [{ label: 'Compression ratio', value: `${s(cr, 4)} : 1`, kind: 'practical', emphasis: true }, { label: 'Uncompressed', value: both(u), kind: 'theoretical' }, { label: 'Bits per pixel after compression', value: `${s((c * 8) / (num(v, 'width') * num(v, 'height')), 4)} bpp`, kind: 'practical' }],
        warnings: [],
      };
    },
  },
  {
    id: 'compression-percent', number: 9, title: 'Compression percentage', category: 'Compression', chapter: 'm12',
    description: 'Space saving percentage, and the compressed size as a percentage of the original. Reverse: size from a target saving.',
    formulas: [String.raw`\text{saving} = \left(1-\frac{S_c}{S_u}\right)\times100\%`, String.raw`S_c = S_u\left(1-\frac{\text{saving}}{100}\right)`],
    variables: [{ symbol: 'S_u, S_c', meaning: 'uncompressed / compressed size', unit: 'B' }],
    assumptions: ['"Compression percentage" is ambiguous in practice — this tool shows both saving % and remaining %.'],
    theoryVsPractice: 'A 90 % saving equals a 10:1 ratio; a 95 % saving is 20:1 — percentages compress the scale at the high end.',
    reverse: 'Select "Saving → compressed size".',
    inputs: [
      { key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'Sizes → percentage' }, { value: 'reverse', label: 'Saving → compressed size' }] },
      { key: 'u', label: 'Uncompressed size', unit: 'MB', default: 3 },
      { key: 'c', label: 'Compressed size', unit: 'MB', default: 0.3, visibleWhen: (v) => v.mode === 'forward' },
      { key: 'p', label: 'Saving', unit: '%', default: 90, visibleWhen: (v) => v.mode === 'reverse' },
    ],
    presets: [{ name: '3 MB → 0.3 MB', values: { mode: 'forward', u: 3, c: 0.3 } }, { name: '1000×444 JPEG', values: { mode: 'forward', u: 1.332, c: 0.0641 } }, { name: '80 % saving of 5 MB', values: { mode: 'reverse', u: 5, p: 80 } }],
    compute: (v) => {
      const u = num(v, 'u');
      if (v.mode === 'reverse') {
        const p = num(v, 'p'); if (p < 0 || p >= 100) throw new ValidationError('Saving must be in [0, 100).');
        const c = requirePositive(u, 'Uncompressed size') * (1 - p / 100);
        return { steps: [{ label: 'Compressed', tex: String.raw`${u}\times(1-${p}/100) = ${t(c, 6)}\ \text{MB}` }], outputs: [{ label: 'Compressed size', value: `${s(c, 5)} MB`, kind: 'theoretical', emphasis: true }, { label: 'Equivalent ratio', value: `${s(u / c, 4)} : 1`, kind: 'theoretical' }], warnings: [] };
      }
      const c = num(v, 'c'); const sp = E.compressionSavingPercent(u, c);
      if (c > u) return { steps: [], outputs: [{ label: 'Saving', value: `${s(sp, 4)} %`, kind: 'practical', emphasis: true }], warnings: ['Compressed file is larger than the original (negative saving) — common for noisy images with PNG or tiny images with headers.'] };
      return {
        steps: [{ label: 'Remaining', tex: String.raw`${c}/${u} = ${t(c / u, 5)}` }, { label: 'Saving', tex: String.raw`(1-${t(c / u, 5)})\times100 = ${t(sp, 5)}\%` }],
        outputs: [{ label: 'Space saving', value: `${s(sp, 4)} %`, kind: 'practical', emphasis: true }, { label: 'Compressed as % of original', value: `${s((c / u) * 100, 4)} %`, kind: 'practical' }, { label: 'Ratio', value: `${s(u / c, 4)} : 1`, kind: 'practical' }],
        warnings: [],
      };
    },
  },
  {
    id: 'kb-per-mp', number: 10, title: 'KB per megapixel', category: 'Compression', chapter: 'm13',
    description: 'Normalise a compressed file size by its pixel count for comparing encoders and settings.',
    formulas: [String.raw`k = \frac{S_\text{KB}}{\text{MP}}`],
    variables: [{ symbol: 'k', meaning: 'kilobytes per megapixel', unit: 'KB/MP' }],
    assumptions: ['KB definition (1000 vs 1024 B) must be stated; this tool shows both.'],
    theoryVsPractice: 'Typical JPEG q≈90 photos: ~200–500 KB/MP; smooth industrial scenes can be far lower, noisy scenes higher.',
    inputs: [{ key: 'kb', label: 'File size', default: 64.1 }, { key: 'unit', label: 'Size unit', type: 'select', default: 'kB', options: [{ value: 'kB', label: 'kB (1000 B)' }, { value: 'KiB', label: 'KiB (1024 B)' }] }, widthInput(1000), heightInput(444)],
    presets: [{ name: 'Spec 1000×444, 64.1 KB', values: { kb: 64.1, unit: 'kB', width: 1000, height: 444 } }],
    compute: (v) => {
      const bytes = toBytes(num(v, 'kb'), str(v, 'unit')); const mp = E.megapixels(num(v, 'width'), num(v, 'height'));
      const kbDec = bytes / 1000 / mp, kib = bytes / 1024 / mp;
      return {
        steps: [{ label: 'Megapixels', tex: String.raw`${num(v, 'width')}\times${num(v, 'height')}/10^6 = ${t(mp, 6)}` }, { label: 'Ratio', tex: String.raw`${t(bytes / 1000, 6)}\ \text{kB} / ${t(mp, 6)} = ${t(kbDec, 6)}` }],
        outputs: [{ label: 'kB/MP (1000 B)', value: s(kbDec, 5), kind: 'practical', emphasis: true }, { label: 'KiB/MP (1024 B)', value: s(kib, 5), kind: 'practical' }, { label: 'Bits per pixel', value: `${s((bytes * 8) / (mp * 1e6), 4)} bpp`, kind: 'practical' }],
        warnings: [],
      };
    },
  },
  {
    id: 'jpeg-estimate', number: 11, title: 'Estimated JPEG size', category: 'Compression', chapter: 'm13',
    description: 'Scale a measured reference JPEG to a target resolution using KB/MP. An estimate only.',
    formulas: [String.raw`\hat S_\text{target} = \frac{S_\text{ref}}{\text{MP}_\text{ref}}\cdot \text{MP}_\text{target}`],
    variables: [{ symbol: 'S_ref', meaning: 'reference file size', unit: 'KB' }, { symbol: 'MP', meaning: 'megapixels', unit: 'MP' }],
    assumptions: ['Same encoder, quality, chroma subsampling and similar scene content.', 'Bits per pixel stay constant with resolution (in practice higher-resolution images of the same scene often compress better per pixel because neighbouring pixels are more correlated).'],
    theoryVsPractice: 'JPEG size is content-dependent: texture, noise, edges and sharpness change the result by several ×. Validate with sample captures.',
    inputs: [{ key: 'kb', label: 'Reference size', unit: 'KB (1000 B)', default: 64.1 }, widthInput(1000), heightInput(444), { key: 'target', label: 'Target resolution', unit: 'MP', default: 20 }],
    presets: [{ name: 'Spec example 3', values: { kb: 64.1, width: 1000, height: 444, target: 20 } }],
    compute: (v) => {
      const r = E.estimateCompressedKB(num(v, 'kb'), num(v, 'width'), num(v, 'height'), num(v, 'target'));
      const mpRef = E.megapixels(num(v, 'width'), num(v, 'height'));
      const unc = num(v, 'target') * 3e6;
      return {
        steps: [
          { label: 'Reference MP', tex: String.raw`${num(v, 'width')}\times${num(v, 'height')}/10^6 = ${t(mpRef, 6)}\ \text{MP}` },
          { label: 'KB/MP', tex: String.raw`${num(v, 'kb')}/${t(mpRef, 6)} = ${t(r.kbPerMp, 6)}\ \text{KB/MP}` },
          { label: 'Target', tex: String.raw`${t(r.kbPerMp, 6)}\times${num(v, 'target')} = ${t(r.estimateKB, 6)}\ \text{KB}` },
        ],
        outputs: [
          { label: 'Estimated size', value: `${s(r.estimateKB, 5)} KB ≈ ${s(r.estimateKB / 1000, 4)} MB`, kind: 'estimate', emphasis: true },
          { label: 'KB per MP', value: s(r.kbPerMp, 5), kind: 'practical' },
          { label: 'Uncompressed RGB24 target', value: both(unc), kind: 'theoretical' },
          { label: 'Implied ratio vs RGB24', value: `${s(unc / (r.estimateKB * 1000), 4)} : 1`, kind: 'estimate' },
        ],
        warnings: ['Estimate, not a guarantee — compressed size depends on content, noise, quality and encoder.'],
      };
    },
  },
  {
    id: 'fps-interval', number: 12, title: 'FPS & acquisition interval', category: 'Timing', chapter: 'm14',
    description: 'Frame period from frame rate (and reverse) plus the sensor-limited maximum frame rate from exposure and readout times.',
    formulas: [String.raw`T = 1/f`, String.raw`f_\text{max,overlap} = \frac{1}{\max(t_\text{exp}, t_\text{read})}`, String.raw`f_\text{max,seq} = \frac{1}{t_\text{exp}+t_\text{read}}`],
    variables: [{ symbol: 'f', meaning: 'frame rate', unit: 'Hz (fps)' }, { symbol: 'T', meaning: 'frame period', unit: 's' }, { symbol: 't_exp', meaning: 'exposure', unit: 's' }, { symbol: 't_read', meaning: 'sensor readout', unit: 's' }],
    assumptions: ['Overlapped mode: global-shutter sensors can expose frame n+1 while reading frame n.', 'Interface bandwidth and processing are not limiting (check separately).'],
    theoryVsPractice: 'Cameras add trigger latency, exposure start jitter and minimum inter-frame times; check "AcquisitionFrameRate" / "ResultingFrameRate" features.',
    reverse: 'Select "Interval → FPS".',
    inputs: [
      { key: 'mode', label: 'Mode', type: 'select', default: 'forward', options: [{ value: 'forward', label: 'FPS → interval' }, { value: 'reverse', label: 'Interval → FPS' }] },
      { key: 'fps', label: 'Frame rate', unit: 'fps', default: 60, visibleWhen: (v) => v.mode === 'forward' },
      { key: 'interval', label: 'Interval', unit: 'ms', default: 16.667, visibleWhen: (v) => v.mode === 'reverse' },
      { key: 'exp', label: 'Exposure', unit: 'µs', default: 5000 },
      { key: 'read', label: 'Readout time', unit: 'µs', default: 12000 },
      { key: 'overlap', label: 'Overlapped exposure/readout', type: 'boolean', default: true },
    ],
    presets: [{ name: '60 fps', values: { mode: 'forward', fps: 60, exp: 5000, read: 12000, overlap: true } }, { name: '40 ms period', values: { mode: 'reverse', interval: 40, exp: 1000, read: 20000, overlap: false } }],
    compute: (v) => {
      const T = v.mode === 'forward' ? E.frameInterval(num(v, 'fps')) : num(v, 'interval') / 1000;
      const f = 1 / requirePositive(T, 'Interval');
      const exp = num(v, 'exp') / 1e6, rd = num(v, 'read') / 1e6, ov = bool(v, 'overlap');
      const fmax = E.maxFps(exp, rd, ov);
      const warnings = f > fmax ? [`Requested ${s(f, 4)} fps exceeds the sensor-limited ${s(fmax, 4)} fps.`] : [];
      if (exp > T) warnings.push('Exposure is longer than the frame period.');
      return {
        steps: [{ label: 'Period', tex: v.mode === 'forward' ? String.raw`T = 1/${num(v, 'fps')} = ${t(T * 1000, 6)}\ \text{ms}` : String.raw`f = 1/${t(T, 6)} = ${t(f, 6)}\ \text{fps}` }, { label: 'Sensor limit', tex: ov ? String.raw`1/\max(${t(exp * 1e3)}, ${t(rd * 1e3)})\ \text{ms} = ${t(fmax, 5)}\ \text{fps}` : String.raw`1/(${t(exp * 1e3)} + ${t(rd * 1e3)})\ \text{ms} = ${t(fmax, 5)}\ \text{fps}` }],
        outputs: [{ label: 'Frame interval', value: formatDuration(T), kind: 'theoretical', emphasis: true }, { label: 'Frame rate', value: `${s(f, 6)} fps`, kind: 'theoretical', emphasis: true }, { label: 'Sensor-limited max', value: `${s(fmax, 5)} fps`, kind: 'theoretical' }, { label: 'Exposure duty', value: `${s((exp / T) * 100, 4)} %`, kind: 'theoretical' }],
        warnings,
      };
    },
  },
  {
    id: 'bandwidth', number: 13, title: 'Camera bandwidth', category: 'Bandwidth', chapter: 'm15',
    description: 'Data rate of one camera stream compared with configurable usable throughput of common interfaces.',
    formulas: [String.raw`R = \frac{W H b_\text{px}}{8\,CR}\, f`, String.raw`R_\text{req} = R(1+o)(1+m)`],
    variables: [{ symbol: 'R', meaning: 'payload data rate', unit: 'B/s' }, { symbol: 'CR', meaning: 'compression ratio (1 = none)', unit: '—' }, { symbol: 'o', meaning: 'protocol overhead fraction', unit: '—' }, { symbol: 'm', meaning: 'safety margin', unit: '—' }],
    assumptions: ['Usable interface throughputs are typical planning values, not guarantees — edit them for your hardware.', 'Overhead is applied on top of payload when the usable figure is a line rate; if you enter a measured payload throughput set overhead to 0.'],
    theoryVsPractice: 'Nominal line rate ≠ application throughput: line coding, packet headers, protocol handshakes, host controller and driver limits reduce it.',
    reverse: 'Use "Usable throughput" and the result table to read the maximum fps per interface.',
    inputs: [widthInput(2448), heightInput(2048), formatInput('Mono8'), { key: 'fps', label: 'Frame rate', unit: 'fps', default: 60 }, { key: 'cr', label: 'Compression ratio', unit: ':1', default: 1, min: 1 }, { key: 'oh', label: 'Protocol overhead', unit: '%', default: 0 }, { key: 'margin', label: 'Safety margin', unit: '%', default: 20 }, { key: 'iface', label: 'Interface', type: 'select', default: 'usb5', options: INTERFACES.map((i) => ({ value: i.id, label: i.name })) }, { key: 'usable', label: 'Usable throughput override (0 = default)', unit: 'MB/s', default: 0, min: 0 }],
    presets: [{ name: '5 MP Mono8 @ 60 fps USB3', values: { width: 2448, height: 2048, format: 'Mono8', fps: 60, cr: 1, oh: 0, margin: 20, iface: 'usb5', usable: 0 } }, { name: '5 MP BayerRG12p @ 23 fps GigE', values: { width: 2448, height: 2048, format: 'BayerRG12p', fps: 23, cr: 1, oh: 0, margin: 10, iface: 'gige', usable: 0 } }, { name: '1600×720 RGB24 @ 30 fps', values: { width: 1600, height: 720, format: 'RGB8', fps: 30, cr: 1, oh: 0, margin: 20, iface: 'gige', usable: 0 } }],
    compute: (v) => {
      const fs = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      const r = bandwidth({ frameBytes: fs, fps: num(v, 'fps'), cameras: 1, compressionRatio: num(v, 'cr'), protocolOverheadPct: num(v, 'oh'), safetyMarginPct: num(v, 'margin') });
      const iface = getInterface(str(v, 'iface'));
      const usable = num(v, 'usable') > 0 ? num(v, 'usable') : iface.defaultUsableMBps;
      const util = r.requiredMBps / usable;
      return {
        steps: [
          { label: 'Frame size', tex: String.raw`${t(fs, 12)}\ \text{B}` },
          { label: 'Payload rate', tex: String.raw`R = ${t(fs, 12)}/${num(v, 'cr')}\times${num(v, 'fps')} = ${t(r.totalMBps, 6)}\ \text{MB/s} = ${t(r.totalMBps * 8, 6)}\ \text{Mbps}` },
          { label: 'Required', tex: String.raw`R(1+${num(v, 'oh') / 100})(1+${num(v, 'margin') / 100}) = ${t(r.requiredMBps, 6)}\ \text{MB/s}` },
          { label: 'Utilisation', tex: String.raw`${t(r.requiredMBps, 5)}/${usable} = ${t(util * 100, 4)}\%` },
        ],
        outputs: [
          { label: 'Payload data rate', value: `${s(r.totalMBps, 5)} MB/s  (${formatBitRate(r.totalPayloadBps * 8)})`, kind: 'theoretical', emphasis: true },
          { label: 'Required incl. overhead & margin', value: `${s(r.requiredMBps, 5)} MB/s`, kind: 'practical' },
          { label: `${iface.name} usable (assumed)`, value: `${usable} MB/s`, kind: 'assumption' },
          { label: 'Utilisation', value: `${s(util * 100, 4)} %  ${util <= 1 ? '✓ fits' : '✗ exceeds'}`, kind: 'practical', emphasis: true },
          { label: 'Max fps on this interface', value: `${s((usable * 1e6) / ((fs / num(v, 'cr')) * (1 + num(v, 'oh') / 100) * (1 + num(v, 'margin') / 100)), 4)} fps`, kind: 'practical' },
        ],
        table: { headers: ['Interface', 'Line rate', 'Encoding', 'Usable (assumed)', 'Utilisation', 'Max fps'], rows: INTERFACES.map((i) => [i.name, `${i.lineRateGbps} Gbps`, i.encoding, `${i.defaultUsableMBps} MB/s`, `${s((r.requiredMBps / i.defaultUsableMBps) * 100, 3)} %`, s((i.defaultUsableMBps / r.requiredMBps) * num(v, 'fps'), 4)]) },
        warnings: util > 1 ? ['Required bandwidth exceeds usable throughput: reduce fps/ROI, pack pixels, compress or choose a faster interface.'] : util > 0.8 ? ['Above 80 % utilisation — little headroom for bursts, retransmissions or host jitter.'] : [],
      };
    },
  },
  {
    id: 'multi-camera-bandwidth', number: 14, title: 'Multi-camera bandwidth', category: 'Bandwidth', chapter: 'm15',
    description: 'Aggregate bandwidth for several cameras sharing a host controller, NIC or switch uplink.',
    formulas: [String.raw`R_\text{total} = \sum_i R_i = n\,R_\text{cam}`, String.raw`U = \frac{R_\text{total}(1+o)(1+m)}{C_\text{shared}}`],
    variables: [{ symbol: 'n', meaning: 'cameras on the shared link', unit: '—' }, { symbol: 'C_shared', meaning: 'usable capacity of the shared resource', unit: 'MB/s' }],
    assumptions: ['All cameras identical and streaming continuously.', 'With hardware triggering, simultaneous frames create bursts: buffering must absorb n frames even if the average fits.'],
    theoryVsPractice: 'Multiple USB3 ports often share one xHCI controller; several GigE cameras on one switch share the uplink to the host NIC.',
    inputs: [{ key: 'n', label: 'Cameras', default: 4, min: 1, step: 1 }, widthInput(2448), heightInput(2048), formatInput('Mono8'), { key: 'fps', label: 'Frame rate per camera', unit: 'fps', default: 20 }, { key: 'cr', label: 'Compression ratio', unit: ':1', default: 1, min: 1 }, { key: 'oh', label: 'Protocol overhead', unit: '%', default: 0 }, { key: 'margin', label: 'Safety margin', unit: '%', default: 20 }, { key: 'cap', label: 'Shared capacity (usable)', unit: 'MB/s', default: 115, help: 'e.g. 115 for one GigE NIC port, ~380 for one USB3 Gen1 controller' }],
    presets: [{ name: '4 × 5 MP on one GigE uplink', values: { n: 4, width: 2448, height: 2048, format: 'Mono8', fps: 20, cr: 1, oh: 0, margin: 20, cap: 115 } }, { name: '3 × USB3 on one controller', values: { n: 3, width: 2448, height: 2048, format: 'Mono8', fps: 30, cr: 1, oh: 0, margin: 20, cap: 380 } }],
    compute: (v) => {
      const n = requireInteger(num(v, 'n'), 'Cameras');
      const fs = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      const r = bandwidth({ frameBytes: fs, fps: num(v, 'fps'), cameras: n, compressionRatio: num(v, 'cr'), protocolOverheadPct: num(v, 'oh'), safetyMarginPct: num(v, 'margin') });
      const cap = requirePositive(num(v, 'cap'), 'Capacity'); const u = r.requiredMBps / cap;
      const perCamFps = (cap * 1e6) / ((fs / num(v, 'cr')) * (1 + num(v, 'oh') / 100) * (1 + num(v, 'margin') / 100) * n);
      return {
        steps: [{ label: 'Per camera', tex: String.raw`${t(r.perCameraMBps, 6)}\ \text{MB/s}` }, { label: 'Total', tex: String.raw`${n}\times${t(r.perCameraMBps, 6)} = ${t(r.totalMBps, 6)}\ \text{MB/s}` }, { label: 'Required', tex: String.raw`${t(r.requiredMBps, 6)}\ \text{MB/s}` }, { label: 'Utilisation', tex: String.raw`${t(r.requiredMBps, 5)}/${cap} = ${t(u * 100, 4)}\%` }],
        outputs: [{ label: 'Total payload', value: `${s(r.totalMBps, 5)} MB/s (${formatBitRate(r.totalPayloadBps * 8)})`, kind: 'theoretical', emphasis: true }, { label: 'Required with margin', value: `${s(r.requiredMBps, 5)} MB/s`, kind: 'practical' }, { label: 'Shared-link utilisation', value: `${s(u * 100, 4)} % ${u <= 1 ? '✓' : '✗'}`, kind: 'practical', emphasis: true }, { label: 'Max fps per camera', value: `${s(perCamFps, 4)} fps`, kind: 'practical' }, { label: 'Burst buffer for simultaneous trigger', value: both(fs * n), kind: 'theoretical' }],
        warnings: u > 1 ? ['Shared link oversubscribed: expect dropped frames / packet resends. Use separate NIC ports/controllers or limit DeviceLinkThroughputLimit.'] : [],
      };
    },
  },
  {
    id: 'storage', number: 15, title: 'Storage capacity planning', category: 'Storage', chapter: 'm16',
    description: 'Complete recording storage plan: per image, per time unit, retention, required capacity and write speed.',
    formulas: [String.raw`s_\text{img} = \frac{S_\text{frame}}{CR} + s_\text{meta}`, String.raw`\dot{S} = s_\text{img}\, f\, n\, \delta`, String.raw`C_\text{req} = \dot S \cdot 3600\, h_\text{day}\, D_\text{ret}(1+m)`],
    variables: [{ symbol: 'δ', meaning: 'recording duty cycle', unit: '—' }, { symbol: 'h_day', meaning: 'recording hours per day', unit: 'h' }, { symbol: 'D_ret', meaning: 'retention period', unit: 'days' }],
    assumptions: ['Constant frame size and compression ratio.', 'Filesystem overhead and over-provisioning are covered by the storage margin.', 'Month = 30 days.'],
    theoryVsPractice: 'Disks slow down when nearly full; HDD sustained write varies across the platter; SSDs can throttle after the SLC cache fills.',
    inputs: [widthInput(2448), heightInput(2048), formatInput('Mono8'), { key: 'fps', label: 'Frame rate', unit: 'fps', default: 10 }, { key: 'n', label: 'Cameras', default: 2, min: 1, step: 1 }, { key: 'cr', label: 'Compression ratio', unit: ':1', default: 1, min: 1 }, { key: 'meta', label: 'Metadata per image', unit: 'B', default: 512 }, { key: 'duty', label: 'Duty cycle', unit: '%', default: 100 }, { key: 'hours', label: 'Recording hours / day', unit: 'h', default: 16 }, { key: 'shift', label: 'Shift length', unit: 'h', default: 8 }, { key: 'ret', label: 'Retention', unit: 'days', default: 7 }, { key: 'margin', label: 'Storage margin', unit: '%', default: 20 }, { key: 'avail', label: 'Available disk space', unit: 'TB', default: 8 }, { key: 'disk', label: 'Disk sustained write', unit: 'MB/s', default: 200 }],
    presets: [{ name: '2 × 5 MP @ 10 fps, 7 days', values: { width: 2448, height: 2048, format: 'Mono8', fps: 10, n: 2, cr: 1, meta: 512, duty: 100, hours: 16, shift: 8, ret: 7, margin: 20, avail: 8, disk: 200 } }, { name: 'JPEG archive 20 MP @ 1 fps', values: { width: 5472, height: 3648, format: 'RGB8', fps: 1, n: 1, cr: 10, meta: 1024, duty: 50, hours: 24, shift: 8, ret: 90, margin: 25, avail: 20, disk: 150 } }],
    compute: (v): CalcResult => {
      const fs = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      const r = storagePlan({ imageBytes: fs, fps: num(v, 'fps'), cameras: num(v, 'n'), compressionRatio: num(v, 'cr'), metadataBytesPerImage: num(v, 'meta'), dutyCyclePct: num(v, 'duty'), hoursPerDay: num(v, 'hours'), shiftHours: num(v, 'shift'), retentionDays: num(v, 'ret'), storageMarginPct: num(v, 'margin'), availableBytes: num(v, 'avail') * 1e12, diskWriteBps: num(v, 'disk') * 1e6 });
      return {
        steps: [{ label: 'Per image', tex: String.raw`${t(fs, 12)}/${num(v, 'cr')} + ${num(v, 'meta')} = ${t(r.bytesPerImage, 10)}\ \text{B}` }, { label: 'Average rate', tex: String.raw`${t(r.bytesPerImage, 10)}\times${num(v, 'fps')}\times${num(v, 'n')}\times${num(v, 'duty') / 100} = ${t(r.bytesPerSecond / 1e6, 6)}\ \text{MB/s}` }, { label: 'Per day', tex: String.raw`\times 3600 \times ${num(v, 'hours')} = ${t(r.perDay / 1e12, 6)}\ \text{TB}` }, { label: 'Capacity', tex: String.raw`\times ${num(v, 'ret')}\ \text{days}\times(1+${num(v, 'margin') / 100}) = ${t(r.requiredCapacity / 1e12, 6)}\ \text{TB}` }],
        outputs: [
          { label: 'Storage per image', value: both(r.bytesPerImage), kind: 'theoretical' },
          { label: 'Per second', value: both(r.bytesPerSecond), kind: 'theoretical' },
          { label: 'Per minute', value: both(r.perMinute), kind: 'theoretical' },
          { label: 'Per hour', value: both(r.perHour), kind: 'theoretical' },
          { label: 'Per shift', value: both(r.perShift), kind: 'theoretical' },
          { label: 'Per day', value: both(r.perDay), kind: 'theoretical' },
          { label: 'Per month (30 d)', value: both(r.per30Days), kind: 'theoretical' },
          { label: 'Images per day', value: Math.round(r.imagesPerDay).toLocaleString('en-US'), kind: 'theoretical' },
          { label: 'Images over retention', value: Math.round(r.imagesRetention).toLocaleString('en-US'), kind: 'theoretical' },
          { label: 'Required capacity incl. margin', value: both(r.requiredCapacity), kind: 'practical', emphasis: true },
          { label: 'Recording time on available disk', value: formatDuration(r.recordingSecondsAvailable) + ' of recording', kind: 'practical' },
          { label: 'Required sustained write (peak)', value: `${s(r.requiredWriteBps / 1e6, 5)} MB/s — ${r.diskOk ? '✓' : '✗'} disk ${s(r.diskUtilization * 100, 3)} %`, kind: 'practical', emphasis: true },
        ],
        warnings: [...(!r.diskOk ? ['Disk write throughput is lower than the peak recording rate — frames will be dropped or queued until RAM is exhausted.'] : []), ...(r.requiredCapacity > num(v, 'avail') * 1e12 ? ['Available space is smaller than the capacity needed for the retention period.'] : [])],
      };
    },
  },
  {
    id: 'recording-time', number: 16, title: 'Available disk recording time', category: 'Storage', chapter: 'm16',
    description: 'How long a disk can record at a given data rate.',
    formulas: [String.raw`t_\text{rec} = \frac{C_\text{free}}{\dot S}`],
    variables: [{ symbol: 'C_free', meaning: 'free capacity', unit: 'B' }, { symbol: 'Ṡ', meaning: 'recording rate', unit: 'B/s' }],
    assumptions: ['Disk capacity as marketed is decimal (1 TB = 10¹² B); the OS may display binary TiB.'],
    theoryVsPractice: 'Keep 10–20 % free for filesystem health; "1 TB" shows as 931 GiB in Windows.',
    inputs: [{ key: 'cap', label: 'Free capacity', default: 2 }, { key: 'unit', label: 'Unit', type: 'select', default: 'TB', options: byteUnitOptions }, widthInput(2448), heightInput(2048), formatInput('Mono8'), { key: 'fps', label: 'Frame rate', unit: 'fps', default: 30 }, { key: 'n', label: 'Cameras', default: 1, min: 1, step: 1 }, { key: 'cr', label: 'Compression ratio', unit: ':1', default: 1, min: 1 }],
    presets: [{ name: '2 TB, 5 MP @ 30 fps', values: { cap: 2, unit: 'TB', width: 2448, height: 2048, format: 'Mono8', fps: 30, n: 1, cr: 1 } }, { name: '1 TiB, 1600×720 RGB @ 30', values: { cap: 1, unit: 'TiB', width: 1600, height: 720, format: 'RGB8', fps: 30, n: 1, cr: 1 } }],
    compute: (v) => {
      const cap = toBytes(requirePositive(num(v, 'cap'), 'Capacity'), str(v, 'unit'));
      const fs = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      const rate = (fs / requirePositive(num(v, 'cr'), 'Ratio')) * requirePositive(num(v, 'fps'), 'FPS') * requireInteger(num(v, 'n'), 'Cameras');
      const sec = cap / rate;
      return { steps: [{ label: 'Rate', tex: String.raw`\dot S = ${t(rate / 1e6, 6)}\ \text{MB/s}` }, { label: 'Time', tex: String.raw`${t(cap, 8)}/${t(rate, 8)} = ${t(sec, 6)}\ \text{s}` }], outputs: [{ label: 'Recording time', value: formatDuration(sec), kind: 'theoretical', emphasis: true }, { label: 'Seconds', value: s(sec, 6), kind: 'theoretical' }, { label: 'Frames stored', value: Math.floor(sec * num(v, 'fps') * num(v, 'n')).toLocaleString('en-US'), kind: 'theoretical' }], warnings: [] };
    },
  },
  {
    id: 'disk-throughput', number: 17, title: 'Disk write throughput', category: 'Storage', chapter: 'm16',
    description: 'Sustained disk write speed required for recording, compared with typical (assumed) drive classes.',
    formulas: [String.raw`W_\text{req} = \frac{S_\text{frame}}{CR} f\,n\,(1+o_\text{fs})`],
    variables: [{ symbol: 'o_fs', meaning: 'filesystem / container overhead', unit: '—' }],
    assumptions: ['Typical sustained sequential write (assumed): HDD 7200 rpm ~150 MB/s, SATA SSD ~450 MB/s, NVMe Gen3 ~1500 MB/s, NVMe Gen4 ~3000 MB/s after cache.', 'Writing one file per frame adds metadata overhead; containers/sequences reduce it.'],
    theoryVsPractice: 'Benchmarks quote burst speeds; sustained post-cache write on consumer SSDs can drop to a fraction of the headline value.',
    inputs: [widthInput(2448), heightInput(2048), formatInput('Mono8'), { key: 'fps', label: 'Frame rate', unit: 'fps', default: 60 }, { key: 'n', label: 'Cameras', default: 2, min: 1, step: 1 }, { key: 'cr', label: 'Compression ratio', unit: ':1', default: 1, min: 1 }, { key: 'ofs', label: 'Filesystem overhead', unit: '%', default: 5 }],
    presets: [{ name: '2 × 5 MP @ 60 fps raw', values: { width: 2448, height: 2048, format: 'Mono8', fps: 60, n: 2, cr: 1, ofs: 5 } }],
    compute: (v) => {
      const fs = frameSize(num(v, 'width'), num(v, 'height'), bppOf(str(v, 'format'))).frameBytes;
      const w = (fs / requirePositive(num(v, 'cr'), 'Ratio')) * requirePositive(num(v, 'fps'), 'FPS') * requireInteger(num(v, 'n'), 'Cameras') * (1 + num(v, 'ofs') / 100);
      const drives: [string, number][] = [['HDD 7200 rpm', 150], ['SATA SSD', 450], ['NVMe PCIe 3.0', 1500], ['NVMe PCIe 4.0', 3000], ['RAID0 2× NVMe Gen4', 6000]];
      return { steps: [{ label: 'Required', tex: String.raw`${t(fs, 12)}/${num(v, 'cr')}\times${num(v, 'fps')}\times${num(v, 'n')}\times${1 + num(v, 'ofs') / 100} = ${t(w / 1e6, 6)}\ \text{MB/s}` }], outputs: [{ label: 'Required sustained write', value: `${s(w / 1e6, 5)} MB/s (${s(w / 1048576, 5)} MiB/s)`, kind: 'practical', emphasis: true }], table: { headers: ['Drive class (assumed sustained)', 'MB/s', 'Utilisation', 'OK?'], rows: drives.map(([n, m]) => [n, m, `${s((w / 1e6 / m) * 100, 3)} %`, w / 1e6 <= m * 0.8 ? 'yes' : w / 1e6 <= m ? 'marginal' : 'no']) }, warnings: [] };
    },
  },
];
