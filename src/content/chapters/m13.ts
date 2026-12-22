import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm13',
  module: 13,
  title: 'Image Size and Pixel Calculations',
  description:
    'Resolution, megapixels, bits and bytes, decimal vs binary units (MB vs MiB, Mb vs MB), frame size for every pixel format, packed RAW10/RAW12, 16-bit containers, compression ratio and KB/MP-based compressed-size estimation.',
  domain: 'Colour & Image Data',
  difficulty: 'Foundational',
  readingMinutes: 35,
  prerequisites: ['m11', 'm12'],
  related: ['m15', 'm16', 'm14', 'm10'],
  calculators: ['res-mp', 'mp-mb', 'mb-mp', 'pixel-count', 'raw-size', 'packed-unpacked', 'compression-ratio', 'compression-percent', 'kb-per-mp', 'jpeg-estimate', 'bandwidth', 'storage'],
  simulators: ['memory', 'playground'],
  summary: String.raw`Almost every bandwidth, storage and memory question in machine vision starts with one number: **bytes per frame**. For an uncompressed image:

$$ S_\text{frame} = W \times H \times \frac{\text{bits per pixel}}{8}\ \text{bytes} \quad(+\ \text{padding} + \text{metadata}) $$

Getting this right needs three things: the exact **pixel format** (valid bits, packing, channels), explicit **units** (MB = 10^6 B vs MiB = 2^20 B; Mb = megabit), and declared **assumptions** (row padding, headers, chunk data). This chapter derives each conversion and works the reference examples in full. It also explains why a JPEG size can only be **estimated** from a reference KB/MP figure, never guaranteed.`,
  sections: [
    {
      id: 'resolution-mp',
      title: 'Resolution, pixel count and megapixels',
      body: String.raw`$$ N_\text{px} = W\cdot H, \qquad \text{MP} = \frac{N_\text{px}}{10^6} $$

The "mega" in megapixel is **decimal** ($10^6$) by universal convention.

| Resolution | Pixels | MP |
|---|---|---|
| 640 × 480 | 307 200 | 0.31 |
| 1600 × 720 | 1 152 000 | 1.15 |
| 1920 × 1080 | 2 073 600 | 2.07 |
| 2448 × 2048 | 5 013 504 | 5.01 |
| 4096 × 3000 | 12 288 000 | 12.29 |
| 5472 × 3648 | 19 961 856 | 19.96 ("20 MP") |

**Reverse:** for an aspect ratio $a = W/H$ and a target MP: $H = \sqrt{\text{MP}·10^6/a}$, $W = aH$.

> [!MISCONCEPTION]
> "A 20 MP sensor is exactly 20 000 000 pixels." Marketing values are rounded; use actual W × H for calculations. Active pixels may also differ from total pixels (masked dark rows).`,
    },
    {
      id: 'bits-bytes-units',
      title: 'Bits vs bytes; decimal vs binary prefixes',
      body: String.raw`- **bit (b)**: a binary digit. **byte (B)**: 8 bits.
- **Decimal SI prefixes** (IEC 80000-13, SI): k = 10^3, M = 10^6, G = 10^9, T = 10^12.
- **Binary IEC prefixes**: Ki = 2^10, Mi = 2^20, Gi = 2^30, Ti = 2^40.

| Unit | Bytes | Relation |
|---|---|---|
| 1 kB (KB) | 1 000 | – |
| 1 KiB | 1 024 | 1.024 kB |
| 1 MB | 1 000 000 | 0.9537 MiB |
| 1 MiB | 1 048 576 | 1.0486 MB |
| 1 GB | 10^9 | 0.9313 GiB |
| 1 GiB | 1 073 741 824 | 1.0737 GB |
| 1 TB | 10^12 | 0.9095 TiB |
| 1 TiB | 1 099 511 627 776 | 1.0995 TB |

| Unit | Meaning | In bytes |
|---|---|---|
| 1 Mb (megabit) | 10^6 bits | 125 000 B = 0.125 MB |
| 1 Gb (gigabit) | 10^9 bits | 125 MB |
| 1 Gbps | 10^9 bit/s | 125 MB/s |

> [!WARNING]
> Lower-case **b** = bit, upper-case **B** = byte. 1 Gbps is **125 MB/s**, not 1 GB/s. Windows Explorer labels binary sizes as "KB/MB/GB" although they are KiB/MiB/GiB. Disk vendors use decimal units, so a "1 TB" drive shows as "931 GB" in Windows.

> [!VERIFIED]
> The binary prefixes kibi, mebi, gibi, tebi are defined in IEC 80000-13 (originally IEC 60027-2, 1998); SI prefixes are strictly powers of 10.`,
    },
    {
      id: 'frame-size',
      title: 'Frame size calculation',
      body: String.raw`**General formula (uncompressed, no padding):**

$$ S = W\cdot H\cdot C\cdot \frac{b_\text{stored}}{8} $$

- $C$ is the number of channels per pixel (1 for Mono/Bayer, 3 for RGB).
- $b_\text{stored}$ is stored bits per channel: 8 for 8-bit, **10 or 12 when packed**, **16 when unpacked** in a 16-bit container.

**With row padding:**
$$ S = \text{stride}\cdot H,\qquad \text{stride}=\left\lceil \frac{W C b_\text{stored}}{8A}\right\rceil A $$

**With metadata:** add the file header or chunk bytes, e.g. BMP grey 8-bit adds 54 + 1024 B; GigE Vision/USB3 Vision leaders, trailers and chunks add some bytes per frame.

| Pixel format | Stored bits/px | Bytes/px |
|---|---|---|
| Mono8 / BayerRG8 | 8 | 1 |
| Mono10p / BayerRG10p (packed) | 10 | 1.25 |
| Mono12p / BayerRG12p (packed) | 12 | 1.5 |
| Mono10/12/16, BayerRG10/12/16 (16-bit container) | 16 | 2 |
| YUV422_8 | 16 | 2 |
| RGB8 / BGR8 (RGB24) | 24 | 3 |
| RGBa8 | 32 | 4 |
| RGB16 (RGB48) | 48 | 6 |`,
    },
    {
      id: 'packed-raw',
      title: 'Packed RAW10/RAW12 vs unpacked 16-bit containers',
      body: String.raw`**Packed RAW10:** 4 pixels share 5 bytes:
$$ S_{10p} = \left\lceil \frac{W\cdot 10}{8}\right\rceil H = 1.25\,W H \ \ (\text{for } W \bmod 4 = 0) $$

**Packed RAW12:** 2 pixels share 3 bytes:
$$ S_{12p} = \left\lceil \frac{W\cdot 12}{8}\right\rceil H = 1.5\,WH \ \ (\text{for } W \bmod 2 = 0) $$

**Unpacked (any 9–16-bit depth) in a 16-bit container:** $S = 2WH$.

| Depth | Packed B/px | Unpacked B/px | Saving by packing |
|---|---|---|---|
| 10-bit | 1.25 | 2 | 37.5 % |
| 12-bit | 1.5 | 2 | 25 % |
| 14-bit | 1.75 | 2 | 12.5 % |

> [!ASSUMPTION]
> When $W$ is not a multiple of the packing group, cameras typically constrain the ROI width (an \`Width\` increment of 4 or 8 is common), or they pad each row to the next whole byte or alignment. Check the camera's \`Width\` increment and \`PayloadSize\` feature. \`PayloadSize\` is the authoritative per-frame byte count to allocate.`,
    },
    {
      id: 'example-1000',
      title: 'Worked reference: 1000 × 1000 pixels in every format',
      body: String.raw`$N_\text{px} = 1000 × 1000 = 1\,000\,000$ pixels = 1 MP.

| Format | Calculation | Bytes | MB (10^6) | MiB (2^20) |
|---|---|---|---|---|
| Mono8 | 10^6 × 1 | 1 000 000 | **1.00** | 0.954 |
| BayerRG8 | 10^6 × 1 | 1 000 000 | **1.00** | 0.954 |
| Packed BayerRG10 (10p) | 10^6 × 10/8 | 1 250 000 | **1.25** | 1.192 |
| Packed BayerRG12 (12p) | 10^6 × 12/8 | 1 500 000 | **1.50** | 1.431 |
| BayerRG12 unpacked in 16-bit | 10^6 × 2 | 2 000 000 | **2.00** | 1.907 |
| RGB24 | 10^6 × 3 | 3 000 000 | **3.00** | 2.861 |
| RGB48 | 10^6 × 6 | 6 000 000 | **6.00** | 5.722 |

> [!ASSUMPTION]
> No row padding (1000 is divisible by 4, and 1000 × Bpx is a multiple of 4 for every row here), no file header, no chunk/metadata, MB = 10^6 bytes. A saved BMP or a transport payload would add header/leader bytes.

> [!PRINCIPLE]
> BayerRG8 and Mono8 are the same size: each Bayer photosite still holds one 8-bit sample. The 3× growth only appears after demosaicing to RGB24.`,
    },
    {
      id: 'example-1600',
      title: 'Worked reference: 1600 × 720 pixels',
      body: String.raw`$N_\text{px} = 1600 × 720 = 1\,152\,000$ pixels = 1.152 MP.

| Format | Bytes | MB | MiB |
|---|---|---|---|
| Mono8 | 1 152 000 | 1.152 | 1.099 |
| Mono12p (packed) | 1 728 000 | 1.728 | 1.648 |
| Mono16 | 2 304 000 | 2.304 | 2.197 |
| RGB24 | 3 456 000 | 3.456 | 3.296 |

MiB check: $1\,152\,000 / 1\,048\,576 = 1.0986$; $3\,456\,000 / 1\,048\,576 = 3.2959$.

Row stride: Mono8 1600 B, RGB24 4800 B. Both are multiples of 4, 16 and 64, so no padding is needed for common alignments.`,
    },
    {
      id: 'compression-metrics',
      title: 'Compression ratio, compression percentage and KB per megapixel',
      body: String.raw`$$ CR = \frac{S_\text{uncompressed}}{S_\text{compressed}} \qquad (\text{e.g. } 20{:}1) $$

$$ \text{Space saving} = \left(1 - \frac{S_c}{S_u}\right)\times100\% \qquad \text{Relative size} = \frac{S_c}{S_u}\times 100\% $$

$$ \text{KB/MP} = \frac{S_c\ [\text{KB}]}{N_\text{px}/10^6} $$

| CR | Relative size | Saving |
|---|---|---|
| 2:1 | 50 % | 50 % |
| 5:1 | 20 % | 80 % |
| 10:1 | 10 % | 90 % |
| 20:1 | 5 % | 95 % |

> [!WARNING]
> State the uncompressed reference. A JPEG of an RGB24 image has a different ratio against RGB24 (3 B/px) than against the original BayerRG8 data (1 B/px). Always say "relative to RGB24" (or Mono8).

**Bits per pixel** of a compressed file, $\text{bpp} = 8 S_c / N_\text{px}$, is the codec-community metric. Typical JPEG photos run 1–3 bpp.`,
    },
    {
      id: 'example-jpeg-estimate',
      title: 'Worked reference: estimating a 20 MP JPEG from a 1000 × 444 reference',
      body: String.raw`**Given:** reference JPEG 1000 × 444 pixels, file size 64.1 KB; target 20 MP.

**Step 1: reference pixel count.** $1000 × 444 = 444\,000$ px = 0.444 MP.

**Step 2: KB per MP.**
$$ \frac{64.1\ \text{KB}}{0.444\ \text{MP}} = 144.37\ \text{KB/MP} $$

**Step 3: scale to 20 MP.**
$$ 144.37 × 20 = 2887.4\ \text{KB} \approx 2.89\ \text{MB} $$

**Unit interpretation.**

| If "KB" means… | Reference bytes | Bytes/MP | 20 MP estimate |
|---|---|---|---|
| kB = 1000 B | 64 100 | 144 369 | 2 887 387 B = **2.89 MB** (2.75 MiB) |
| KiB = 1024 B | 65 638 | 147 834 | 2 956 685 B = **2.96 MB** (2.82 MiB) |

The ratio KB/MP itself is the same number (144.37) in either unit. What changes is the byte count.

**Implied compression ratio vs RGB24:** reference uncompressed $= 444\,000 × 3 = 1\,332\,000$ B, so $CR = 1\,332\,000/64\,100 = 20.8{:}1$ (decimal KB) or $20.3{:}1$ (KiB).

> [!ESTIMATE]
> This is an **estimate, not a guarantee**. JPEG size depends on (1) image content (texture, noise, edges; a busy 20 MP scene can be several times larger than a smooth one); (2) quality / quantization tables; (3) chroma subsampling; (4) the scale of detail: a 20 MP image of the same scene has less high-frequency content per pixel than the 0.44 MP one, so the KB/MP often *decreases* at higher resolution; (5) noise, since sensor noise at high resolution increases size; (6) metadata (EXIF, thumbnails, ICC profile: from a few to tens of KB); (7) encoder implementation (libjpeg-turbo vs mozjpeg, optimized Huffman tables). Treat the result as a planning value and validate with real sample images.`,
    },
    {
      id: 'mb-to-mp',
      title: 'Reverse: MB to MP when the pixel format is known',
      body: String.raw`For uncompressed data:
$$ N_\text{px} = \frac{S\ [\text{B}]}{B_{px}},\qquad \text{MP} = \frac{S}{B_{px}\cdot 10^6} $$

Examples:
- 12 MB of RGB24 → 12·10^6/3 = 4·10^6 px = **4 MP**.
- 12 MB of Mono12p → 12·10^6/1.5 = **8 MP**.
- 12 MiB of Mono16 → 12 582 912/2 = 6 291 456 px = **6.29 MP**.

> [!WARNING]
> This reverse calculation is only valid for **uncompressed** data with a known format. For a JPEG/PNG file size it is impossible to deduce the resolution without the header.`,
    },
    {
      id: 'engineering-practice',
      title: 'Engineering practice and troubleshooting',
      body: String.raw`- **Allocate buffers using the camera's \`PayloadSize\`**, not your own W·H·Bpx. It includes any padding and chunk data the device will send.
- **Write units in every variable name**: \`frameBytes\`, \`linkMbps\`, \`diskMBps\`. Many bandwidth bugs are bits-vs-bytes errors (a factor of 8) or decimal-vs-binary errors (4.9 %–10 %).
- **Check the size of a RAW dump.** If file size ≠ W·H·Bpx, the stride or pixel format differs from what you assume.

> [!TROUBLESHOOT]
> Received buffer is 1.25× the expected Mono8 size → the camera is in Mono10p. If it is 2× → Mono10/12/16 unpacked. If it is 1.5× → Mono12p or YUV411/NV12. Read the \`PixelFormat\` feature to confirm.`,
    },
  ],
  keyFormulas: [
    { label: 'Megapixels', tex: String.raw`\text{MP} = WH/10^6` },
    { label: 'Uncompressed frame size', tex: String.raw`S = W H C\, b_\text{stored}/8` },
    { label: 'Packed RAW10 size', tex: String.raw`S_{10p} = \lceil 10W/8\rceil H` },
    { label: 'Compression ratio', tex: String.raw`CR = S_u / S_c` },
    { label: 'Space saving', tex: String.raw`(1 - S_c/S_u)\times 100\%` },
    { label: 'KB per megapixel', tex: String.raw`k = S_c[\text{KB}] / \text{MP}` },
    { label: 'Estimated compressed size', tex: String.raw`\hat S_c = k_\text{ref}\cdot \text{MP}_\text{target}` },
    { label: 'Bits to bytes', tex: String.raw`1\ \text{B} = 8\ \text{b};\ 1\ \text{Gbps}=125\ \text{MB/s}` },
  ],
  workedExamples: [
    {
      title: 'Example 1 — 1000 × 1000 pixels in seven formats',
      problem: String.raw`Compute frame size for Mono8, BayerRG8, packed BayerRG10, packed BayerRG12, BayerRG12 unpacked (16-bit), RGB24 and RGB48 at 1000 × 1000. State assumptions.`,
      solution: String.raw`$N = 10^6$ px.
- Mono8: $10^6 × 1 = 1\,000\,000$ B = **1 MB**
- BayerRG8: $10^6 × 1$ = **1 MB**
- BayerRG10p: $10^6 × 10/8 = 1\,250\,000$ B = **1.25 MB**
- BayerRG12p: $10^6 × 12/8 = 1\,500\,000$ B = **1.5 MB**
- BayerRG12 in 16-bit: $10^6 × 2$ = **2 MB**
- RGB24: $10^6 × 3$ = **3 MB**
- RGB48: $10^6 × 6$ = **6 MB**

Assumptions: MB = 10^6 B; no row padding; no header, leader/trailer or chunk data; width divisible by the packing group.`,
    },
    {
      title: 'Example 2 — 1600 × 720 monochrome and RGB24',
      problem: String.raw`Compute Mono8 and RGB24 frame sizes for 1600 × 720.`,
      solution: String.raw`$N = 1600 × 720 = 1\,152\,000$ px.
- Mono8: 1 152 000 B = **1.152 MB** = 1.099 MiB
- RGB24: $1\,152\,000 × 3 = 3\,456\,000$ B = **3.456 MB** = 3.296 MiB

At 30 fps, RGB24 produces $3.456 × 30 = 103.68$ MB/s = 829.4 Mbit/s. That is already about 83 % of the 1 Gbit/s GigE line rate, before protocol overhead (see Module 15).`,
    },
    {
      title: 'Example 3 — JPEG size estimation via KB/MP',
      problem: String.raw`Reference JPEG 1000 × 444, 64.1 KB. Estimate the size of a 20 MP JPEG of similar content and settings.`,
      solution: String.raw`$\text{MP}_\text{ref} = 0.444$.
$k = 64.1 / 0.444 = 144.37$ KB/MP.
$\hat S = 144.37 × 20 = 2887.4$ KB ≈ **2.89 MB** (if KB = 1000 B) or 2887.4 KiB ≈ **2.96 MB** (if KB = 1024 B).

Implied ratio against RGB24: ≈ 20.8:1 (decimal).

> [!ESTIMATE]
> Content, noise, quality, subsampling, metadata and encoder all change the real result. Validate with real images before sizing storage.`,
    },
    {
      title: 'Unit trap: link capacity in MB/s',
      problem: String.raw`Is a "5 Gbps" USB link enough for 5 MP RGB24 at 60 fps (raw data only)?`,
      solution: String.raw`Frame: $5\,013\,504 × 3 = 15\,040\,512$ B (2448×2048). Rate: $× 60 = 902.4$ MB/s = **7.22 Gbit/s**.
5 Gbps line rate = 625 MB/s, and usable payload throughput is lower still (Module 15).
**Not enough.** Use BayerRG8 (300.8 MB/s = 2.41 Gbit/s) and demosaic on the host.`,
    },
  ],
  revisionQuestions: [
    { q: 'How many bytes is 1 Gbit, and how many MB/s is 1 Gbps?', a: '1 Gbit = 10^9 bits = 125 000 000 bytes; 1 Gbps = 125 MB/s.' },
    { q: 'Why are BayerRG8 and Mono8 frames the same size?', a: 'Each photosite delivers one 8-bit sample in both cases; colour triples only exist after demosaicing.' },
    { q: 'What saving does 10-bit packing give over a 16-bit container?', a: '6 of 16 bits, i.e. 37.5 %.' },
    { q: 'Why is the 20 MP JPEG size only an estimate?', a: 'JPEG output depends on content, noise, quality, subsampling, metadata and encoder, and KB/MP does not scale linearly with resolution because detail per pixel changes.' },
    { q: 'A 1 TB disk shows as 931 GB in Windows. Why?', a: 'The vendor uses 10^12 bytes; Windows divides by 2^30 and labels GiB as GB: 10^12/1 073 741 824 = 931.3.' },
    { q: 'Which camera feature gives the authoritative buffer size to allocate?', a: 'PayloadSize.' },
    { q: 'Compute the 12p frame size for 2448 × 2048.', a: '2448·2048·1.5 = 7 520 256 B ≈ 7.52 MB.' },
  ],
  exercises: [
    {
      title: 'Build your format table',
      task: String.raw`For your own camera (resolution from datasheet), compute the frame size for every supported pixel format in both MB and MiB. Compare with the PayloadSize reported by the camera for each format and explain any difference.`,
      hint: String.raw`Differences typically come from chunk data being enabled, width increments, or line padding.`,
    },
    {
      title: 'Calibrate your JPEG estimate',
      task: String.raw`Save 10 representative production images as JPEG (same quality). Compute KB/MP for each, the mean and the standard deviation, and use the mean ± 2σ to size storage with the JPEG estimate calculator.`,
    },
  ],
  quiz: [
    { q: '1000 × 1000 RGB48 frame size?', options: ['3 MB', '4.5 MB', '6 MB', '8 MB'], answer: 2, explanation: '6 bytes per pixel.' },
    { q: '1 MiB equals…', options: ['1 000 000 B', '1 024 000 B', '1 048 576 B', '1 073 741 824 B'], answer: 2, explanation: '2^20 bytes.' },
    { q: '1600 × 720 RGB24 size?', options: ['1.152 MB', '2.304 MB', '3.456 MB', '4.608 MB'], answer: 2, explanation: '1 152 000 × 3.' },
    { q: '64.1 KB at 0.444 MP corresponds to…', options: ['28.5 KB/MP', '144.4 KB/MP', '64.1 KB/MP', '288.7 KB/MP'], answer: 1, explanation: '64.1/0.444.' },
    { q: 'A 12 MB uncompressed Mono12p buffer contains…', options: ['6 MP', '8 MP', '12 MP', '4 MP'], answer: 1, explanation: '12·10^6 / 1.5 B.' },
    { q: 'Compression ratio 20:1 equals a saving of…', options: ['5 %', '80 %', '95 %', '20 %'], answer: 2, explanation: '1 − 1/20 = 95 %.' },
    { q: '"Mb" denotes…', options: ['Megabyte', 'Megabit', 'Mebibyte', 'Mebibit'], answer: 1, explanation: 'Lower-case b = bit.' },
    { q: 'Packed RAW12 bytes per pixel?', options: ['1.25', '1.5', '2', '12'], answer: 1, explanation: '12 bits / 8.' },
  ],
  flashcards: [
    { front: 'MP', back: 'W·H / 10^6 (decimal).' },
    { front: 'MB vs MiB', back: '10^6 B vs 2^20 = 1 048 576 B.' },
    { front: 'Mb vs MB', back: 'Megabit (10^6 bits) vs megabyte (10^6 bytes); factor 8.' },
    { front: '1 Gbps in MB/s', back: '125 MB/s.' },
    { front: '1000×1000 Packed RAW10', back: '1.25 MB.' },
    { front: '1000×1000 RAW12 in 16-bit', back: '2 MB.' },
    { front: 'Compression ratio', back: 'Uncompressed size ÷ compressed size.' },
    { front: 'KB/MP', back: 'Compressed size per megapixel; content-dependent planning metric.' },
    { front: 'PayloadSize', back: 'GenICam feature giving bytes per transferred frame, including padding/chunks.' },
    { front: '1 TB in TiB', back: '0.9095 TiB.' },
  ],
  glossary: [
    { term: 'Megapixel', definition: 'One million (10^6) pixels.' },
    { term: 'MiB', definition: 'Mebibyte, 2^20 bytes (IEC binary prefix).' },
    { term: 'MB', definition: 'Megabyte, 10^6 bytes (SI decimal prefix).' },
    { term: 'Mb', definition: 'Megabit, 10^6 bits.' },
    { term: 'Compression ratio', definition: 'Ratio of uncompressed to compressed data size.' },
    { term: 'Space saving', definition: 'Fraction of size removed by compression, 1 − Sc/Su.' },
    { term: 'Bits per pixel (compressed)', definition: '8 × file bytes / pixel count; codec efficiency metric.' },
    { term: 'Frame size', definition: 'Number of bytes required to store one image in a given format.' },
  ],
  references: [
    { title: 'NIST: Prefixes for binary multiples (IEC 80000-13)', url: 'https://physics.nist.gov/cuu/Units/binary.html', kind: 'standard' },
    { title: 'IEC 80000-13:2008 Quantities and units — Information science and technology', url: 'https://www.iso.org/standard/31898.html', kind: 'standard' },
    { title: 'GenICam PFNC 2.4', url: 'https://www.emva.org/wp-content/uploads/GenICam_PFNC_2_4.pdf', kind: 'standard' },
    { title: 'GenICam SFNC (PayloadSize, Width increments)', url: 'https://www.emva.org/standards-technology/genicam/genicam-downloads/', kind: 'standard' },
    { title: 'ITU-T T.81 JPEG', url: 'https://www.w3.org/Graphics/JPEG/itu-t81.pdf', kind: 'standard' },
  ],
};

export default chapter;
