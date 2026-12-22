import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm12',
  module: 12,
  title: 'Image Formats and Compression',
  description:
    'Pixel formats (Mono8…Mono16, BayerRG8…16 and packed variants, RGB/BGR, YCbCr, Depth Z16) versus file formats (BMP, PNG, TIFF, JPEG, WebP, RAW); lossy vs lossless compression; JPEG and PNG internals; selection for industrial use.',
  domain: 'Colour & Image Data',
  difficulty: 'Intermediate',
  readingMinutes: 50,
  prerequisites: ['m10', 'm11'],
  related: ['m13', 'm15', 'm16', 'm09'],
  calculators: ['raw-size', 'packed-unpacked', 'compression-ratio', 'compression-percent', 'kb-per-mp', 'jpeg-estimate'],
  simulators: ['memory', 'playground'],
  summary: String.raw`Two different questions hide behind the phrase "image format":

1. **Pixel format.** How samples are represented in a buffer on the wire or in RAM, e.g. \`BayerRG12p\`, \`Mono8\`, \`RGB8\`. It is defined in machine vision by the GenICam **PFNC**.
2. **File format.** How a buffer is wrapped, possibly compressed, and stored, e.g. PNG, TIFF, JPEG.

**Bit packing** removes unused bits and is lossless and exact. **Compression** exploits redundancy (lossless) or perceptual irrelevance (lossy). This chapter details both and opens up the JPEG and PNG encoders step by step. The result tells you which representation to use for inspection, measurement, debugging, archiving and streaming.`,
  sections: [
    {
      id: 'pixel-vs-file',
      title: 'Pixel format vs file format',
      body: String.raw`| Question | Pixel format | File format |
|---|---|---|
| Defined by | GenICam PFNC, MIPI, V4L2 FourCC | ISO/ITU/W3C/vendor specs |
| Describes | Bits per sample, channel order, packing, CFA | Header, compression, metadata, chunking |
| Exists in | Camera, cable, DMA buffer, RAM | Disk, network transfer as a file |
| Example | \`BayerRG12p\`: 12-bit Bayer, LSB-first packed | TIFF: header + IFD + strips, optional LZW |

**Data path:** sensor → pixel format on the link → host buffer (maybe converted) → encoder → file format → disk.

> [!MISCONCEPTION]
> "The camera outputs JPEG." Most industrial cameras output uncompressed pixel formats. JPEG is something your software does when saving. (Some cameras do offer on-board JPEG or JPEG XS compression; check the datasheet.)`,
    },
    {
      id: 'pfnc-formats',
      title: 'Industrial pixel formats in detail',
      body: String.raw`| PFNC name | Channels | Valid bits | Storage bits/px | Packing | Bytes for 1000×1000 |
|---|---|---|---|---|---|
| Mono8 | 1 | 8 | 8 | – | 1 000 000 |
| Mono10 | 1 | 10 | 16 | LSB-aligned in 16-bit | 2 000 000 |
| Mono10p | 1 | 10 | 10 | LSB-first packed | 1 250 000 |
| Mono12 | 1 | 12 | 16 | LSB-aligned in 16-bit | 2 000 000 |
| Mono12p | 1 | 12 | 12 | LSB-first packed | 1 500 000 |
| Mono16 | 1 | 16 | 16 | – | 2 000 000 |
| BayerRG8 | 1 (CFA) | 8 | 8 | – | 1 000 000 |
| BayerRG10 | 1 | 10 | 16 | unpacked | 2 000 000 |
| BayerRG10p | 1 | 10 | 10 | LSB-first packed | 1 250 000 |
| BayerRG12 | 1 | 12 | 16 | unpacked | 2 000 000 |
| BayerRG12p | 1 | 12 | 12 | LSB-first packed | 1 500 000 |
| BayerRG16 | 1 | 16 | 16 | – | 2 000 000 |
| RGB8 (RGB24) | 3 | 8 | 24 | interleaved | 3 000 000 |
| BGR8 (BGR24) | 3 | 8 | 24 | interleaved | 3 000 000 |
| RGB16 (RGB48) | 3 | ≤16 | 48 | interleaved | 6 000 000 |
| YCbCr422_8 | 2 avg | 8 | 16 | 4:2:2 | 2 000 000 |
| YCbCr8 (4:4:4) | 3 | 8 | 24 | – | 3 000 000 |
| Coord3D_C16 / Depth Z16 | 1 | 16 | 16 | – | 2 000 000 |

> [!ASSUMPTION]
> The sizes assume no row padding, no chunk metadata and an image width that is a multiple of the packing group (4 for 10p, 2 for 12p).

**Depth Z16** (Intel RealSense) stores one unsigned 16-bit integer per pixel. Distance = value × *depth scale* (a device property, read it from the SDK, e.g. \`get_depth_scale()\`). Value 0 means "no valid depth".

> [!WARNING]
> Packed layouts differ between ecosystems: PFNC "p" formats (LSB-first), legacy GigE Vision "Packed" formats, and MIPI CSI-2 RAW10/RAW12 all use different bit orders (see Module 11). Check the exact name or code.`,
    },
    {
      id: 'packing-vs-compression',
      title: 'Bit packing vs compression; valid bits vs allocated storage',
      body: String.raw`| | Bit packing | Lossless compression | Lossy compression |
|---|---|---|---|
| Idea | Remove unused container bits | Remove statistical redundancy | Remove perceptually less important information |
| Size reduction | Fixed and predictable (e.g. 16→12 bits = 25 %) | Data-dependent (≈1.5–3× for natural images) | Data-dependent and tunable (≈5–50×) |
| Exact reconstruction | Yes | Yes | No |
| CPU cost | Very low | Medium | Medium–high |
| Constant bitrate | Yes | No | No (unless rate-controlled) |

**Raw sensor data vs processed images.** RAW data is linear, mosaic, sensor-native, and needs metadata to interpret. Processed data has been demosaiced, balanced, gamma-encoded and possibly sharpened, and is ready for display but has lost information irreversibly.

> [!PRINCIPLE]
> Packing is a representation; compression is an encoding. A 12-bit sample packed into 12 bits has no redundancy removed. A PNG of the same data may be smaller or larger depending on content.`,
    },
    {
      id: 'file-formats',
      title: 'BMP, PNG, TIFF, JPEG, WebP and RAW files',
      body: String.raw`| Format | Compression | Bit depth | Channels | Metadata | Notes |
|---|---|---|---|---|---|
| BMP | None (RLE optional) | 1–32 bpp | Grey palette, RGB, BGRA | Minimal | Rows padded to 4 B, usually bottom-up; fast, large |
| PNG | Lossless (filter + DEFLATE) | 1–16 bit/ch | Grey, RGB, alpha, palette | Text chunks, gAMA, iCCP | 16-bit stored big-endian |
| TIFF | None, LZW, Deflate, PackBits, JPEG… | 1–32 bit/ch, float | Arbitrary, multi-page | Rich tags | Industry/science archive standard; very flexible |
| JPEG | Lossy DCT (baseline 8-bit) | 8 bit (12 in extended) | Grey, YCbCr | EXIF, JFIF | Very small, artefacts, not for measurement |
| WebP | Lossy (VP8) or lossless | 8 bit/ch | RGB(A) | EXIF/XMP | Good web efficiency; limited industrial tooling |
| RAW (.raw/.bin) | None | Any | Any | None | Needs external description |

> [!VERIFIED]
> BMP rows are padded to a multiple of 4 bytes (Microsoft BITMAPINFOHEADER documentation). PNG multi-byte samples are big-endian (W3C PNG spec). Baseline JPEG uses 8-bit samples (ITU-T T.81).`,
    },
    {
      id: 'jpeg-pipeline',
      title: 'JPEG internals I — colour transform, subsampling, blocks, DCT',
      body: String.raw`**Step 1: RGB → YCbCr** (JFIF full-range BT.601, see Module 10). This separates luma from chroma.

**Step 2: chroma subsampling.** Typically 4:2:0: Cb and Cr are averaged over 2×2 blocks, halving the data before any frequency processing.

**Step 3: block division.** Each plane is split into **8×8 blocks**. Edges are padded by replication to a multiple of 8 (16 for 4:2:0 MCUs).

**Step 4: level shift.** Samples 0–255 become −128…127 by subtracting 128.

**Step 5: 2-D DCT-II** for each block:

$$
F(u,v) = \frac14\,C(u)\,C(v)\sum_{x=0}^{7}\sum_{y=0}^{7} f(x,y)\cos\frac{(2x+1)u\pi}{16}\cos\frac{(2y+1)v\pi}{16}
$$

$$ C(k) = \begin{cases}1/\sqrt2 & k=0\\ 1 & k>0\end{cases} $$

$F(0,0)$ is the **DC coefficient**, equal to $8\times$ the block mean of the shifted values. The other 63 are **AC coefficients** for increasing horizontal ($u$) and vertical ($v$) spatial frequencies.

> [!PRINCIPLE]
> The DCT itself is lossless (apart from rounding). It only concentrates the energy of smooth image content into a few low-frequency coefficients, which makes the next step effective.`,
    },
    {
      id: 'jpeg-quant-entropy',
      title: 'JPEG internals II — quantization, zigzag, entropy coding, reconstruction',
      body: String.raw`**Step 6: quantization (the only intentionally lossy step).**

$$ F_q(u,v) = \operatorname{round}\!\left(\frac{F(u,v)}{Q(u,v)}\right) $$

The example luminance table from ITU-T T.81 Annex K (corresponding to quality ≈ 50 in the IJG scaling):

| | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| **0** | 16 | 11 | 10 | 16 | 24 | 40 | 51 | 61 |
| **1** | 12 | 12 | 14 | 19 | 26 | 58 | 60 | 55 |
| **2** | 14 | 13 | 16 | 24 | 40 | 57 | 69 | 56 |
| **3** | 14 | 17 | 22 | 29 | 51 | 87 | 80 | 62 |
| **4** | 18 | 22 | 37 | 56 | 68 | 109 | 103 | 77 |
| **5** | 24 | 35 | 55 | 64 | 81 | 104 | 113 | 92 |
| **6** | 49 | 64 | 78 | 87 | 103 | 121 | 120 | 101 |
| **7** | 72 | 92 | 95 | 98 | 112 | 100 | 103 | 99 |

High frequencies get larger divisors, so most of them round to 0. The *quality* setting scales this table: quality 100 sets every entry to 1, which is still not lossless because of rounding and chroma subsampling.

**Step 7: zigzag scan.** The 64 quantized coefficients are read diagonally from low to high frequency, so trailing zeros cluster at the end.

**Step 8: entropy coding.**
- The **DC** coefficient is coded as the difference from the previous block's DC (DPCM).
- **AC** coefficients are coded as (run-of-zeros, size) symbols plus amplitude bits. An **EOB** (end-of-block) symbol replaces all remaining zeros.
- Symbols are **Huffman**-coded (or arithmetic-coded, which is rarely supported).

**Reconstruction (decoding):** Huffman decode → de-zigzag → multiply by $Q$ → inverse DCT → +128 → upsample chroma → YCbCr→RGB → clamp to 0–255.

> [!CALCULATED]
> A uniform block of value 100: shifted to −28; $F(0,0) = \tfrac14·\tfrac12·64·(-28) = -224$; quantized $-224/16 = -14$. All AC coefficients are 0, so the block codes as just a DC difference plus EOB, a few bits for 64 pixels.`,
    },
    {
      id: 'jpeg-artifacts',
      title: 'JPEG compression artefacts and their effect on measurement',
      body: String.raw`| Artefact | Cause | Effect on inspection |
|---|---|---|
| Blocking | Independent quantization of 8×8 blocks | False edges on an 8-pixel grid |
| Ringing / mosquito noise | Truncated high-frequency coefficients near sharp edges | Shifted, noisy sub-pixel edge locations |
| Blurring | Loss of high frequencies | Lower effective MTF |
| Colour bleeding | 4:2:0 chroma subsampling | Coloured defects smeared over 2 px |
| Banding | Quantized DC in smooth gradients | False contours in thresholding |
| Generation loss | Repeated decode/re-encode | Cumulative degradation |

> [!WARNING]
> Never perform dimensional measurement, defect detection on fine textures, or algorithm validation on JPEG images. Artefacts are content-dependent and non-stationary, so they cannot be calibrated out.`,
    },
    {
      id: 'png-internals',
      title: 'PNG internals — filtering and DEFLATE',
      body: String.raw`PNG is lossless. It works in two stages: **per-row prediction filters**, then **DEFLATE**.

**Filtering.** Each scanline is prefixed with a filter type byte. Let $x$ be the current byte, $a$ the corresponding byte of the pixel to the left, $b$ the byte above, and $c$ the byte above-left. The filter stores a residual (mod 256):

| Type | Name | Stored value |
|---|---|---|
| 0 | None | $x$ |
| 1 | Sub | $x - a$ |
| 2 | Up | $x - b$ |
| 3 | Average | $x - \lfloor (a+b)/2 \rfloor$ |
| 4 | Paeth | $x - \text{Paeth}(a,b,c)$ |

**Paeth predictor:** $p = a + b - c$; $p_a = |p-a|$, $p_b = |p-b|$, $p_c = |p-c|$. Return $a$ if $p_a\le p_b$ and $p_a\le p_c$, else $b$ if $p_b\le p_c$, else $c$.

On smooth images residuals cluster near 0, which DEFLATE compresses well.

**DEFLATE** = **LZ77** (replace repeated byte sequences with (distance, length) back-references within a 32 KiB window) + **Huffman coding** of literals, lengths and distances. It is decoded by zlib.

> [!PRINCIPLE]
> PNG compression ratio depends on content: a clean synthetic image can compress 10–50×, while a noisy camera image may achieve only 1.2–1.6× because sensor noise is incompressible. Increasing the compression level trades encode CPU time for size, never quality.`,
    },
    {
      id: 'lossless-lossy-theory',
      title: 'Why noise limits lossless compression',
      body: String.raw`Lossless compression is bounded by the **entropy** of the data:

$$ H = -\sum_i p_i \log_2 p_i \quad \text{bits/sample} $$

For a pixel with Gaussian temporal noise of standard deviation $\sigma$ DN, the residual after perfect prediction still has entropy of roughly $\log_2(\sigma\sqrt{2\pi e})$ bits. With $\sigma = 4$ DN this is $\approx 4.05$ bits per pixel, so a lossless coder cannot go below about 4 bits per 8-bit pixel (≈ 2:1) even with an ideal predictor.

> [!ESTIMATE]
> Typical lossless ratios: synthetic graphics 10–100×; low-noise industrial images 2–3×; high-gain noisy images 1.1–1.5×.`,
    },
    {
      id: 'use-cases',
      title: 'Format recommendations by use case',
      body: String.raw`| Use case | Recommended | Avoid | Reason |
|---|---|---|---|
| Industrial inspection (online) | Native pixel format in RAM; no file | JPEG | Lossless, no latency |
| Dimensional measurement / calibration images | TIFF or PNG 16-bit, or RAW + metadata | JPEG, WebP lossy | Exactness, bit depth |
| Debugging acquisition problems | RAW dump with sidecar JSON (W, H, stride, PFNC, timestamp) | Any converted format | Shows exactly what came off the wire |
| Long-term archiving of failures | PNG (8/16 bit) or TIFF+Deflate; RAW for colour | BMP (size) | Lossless and self-describing |
| Archive of good parts / statistics | JPEG quality 90+ or thumbnails | – | Storage cost |
| Real-time transmission to HMI | JPEG / H.264 / WebP | RAW over WAN | Bandwidth |
| Dataset for deep learning | PNG, or high-quality JPEG matching deployment | Mixed formats | Train and deploy on the same artefacts |`,
    },
  ],
  keyFormulas: [
    { label: '2-D DCT-II (8×8)', tex: String.raw`F(u,v)=\tfrac14 C(u)C(v)\sum_{x,y} f(x,y)\cos\tfrac{(2x+1)u\pi}{16}\cos\tfrac{(2y+1)v\pi}{16}` },
    { label: 'JPEG quantization', tex: String.raw`F_q(u,v)=\operatorname{round}(F(u,v)/Q(u,v))` },
    { label: 'Paeth predictor', tex: String.raw`p=a+b-c,\ \text{choose nearest of } a,b,c \text{ to } p` },
    { label: 'Compression ratio', tex: String.raw`CR = S_\text{uncompressed}/S_\text{compressed}` },
    { label: 'Space saving', tex: String.raw`\text{saving}=1-S_c/S_u` },
    { label: 'Shannon entropy', tex: String.raw`H=-\sum p_i\log_2 p_i` },
  ],
  workedExamples: [
    {
      title: 'PNG Paeth filtering of one byte',
      problem: String.raw`Neighbour bytes are a = 120 (left), b = 130 (up), c = 118 (up-left). The current byte is x = 133. Compute the Paeth residual.`,
      solution: String.raw`$p = 120 + 130 - 118 = 132$
$p_a = |132-120| = 12$, $p_b = |132-130| = 2$, $p_c = |132-118| = 14$
Smallest is $p_b$, so the predictor is $b = 130$.
Residual $= 133 - 130 = 3$ (mod 256). A small value like this compresses well.`,
    },
    {
      title: 'Compression ratio of a saved image',
      problem: String.raw`A 2448 × 2048 Mono8 image saves as a 1.62 MB PNG and a 0.41 MB JPEG (Q = 90). Compute ratios and savings (MB = 10^6 B).`,
      solution: String.raw`Uncompressed: $2448·2048 = 5\,013\,504$ B = 5.014 MB.
PNG: $CR = 5.014/1.62 = 3.09$; saving $= 1 - 1.62/5.014 = 67.7\%$.
JPEG: $CR = 5.014/0.41 = 12.2$; saving $= 91.8\%$.

> [!CALCULATED]
> These numbers describe this image only. A noisier image of the same size would compress less.`,
    },
  ],
  revisionQuestions: [
    { q: 'Distinguish pixel format and file format with one example each.', a: 'Pixel format: in-buffer sample representation, e.g. BayerRG12p. File format: storage container with header and optional compression, e.g. TIFF.' },
    { q: 'Which JPEG step is lossy by design, and which others lose information?', a: 'Quantization is the designed lossy step. Chroma subsampling also discards information, and rounding in colour conversion/DCT adds small errors.' },
    { q: 'Why does a noisy image compress poorly losslessly?', a: 'Noise is random with high entropy; predictors cannot anticipate it, so residuals stay large.' },
    { q: 'Explain the PNG Paeth predictor.', a: 'It estimates p = a + b − c (a planar gradient) and picks whichever of left, up or up-left is closest to p as the prediction.' },
    { q: 'Why is JPEG unsuitable for sub-pixel edge measurement?', a: 'Quantization of DCT coefficients causes ringing, blocking and blurring that move edge positions in a content-dependent, non-calibratable way.' },
    { q: 'What does Z16 depth value 0 mean in RealSense data?', a: 'Invalid or unknown depth (no match / out of range).' },
  ],
  exercises: [
    {
      title: 'Quality sweep',
      task: String.raw`In the Image Playground, convert one of your inspection images to JPEG at quality 95, 75, 50 and 20. Record file size, KB/MP and compression ratio, and view the difference image. Plot size vs quality and note where artefacts become visible.`,
    },
    {
      title: 'Choose an archive format',
      task: String.raw`Your line produces 60 fps of 5 MP Mono8 images. NOK images (0.5 %) must be stored losslessly for 1 year; OK images as previews for 30 days. Propose formats and estimate storage, using the Storage calculator.`,
    },
  ],
  quiz: [
    { q: 'Mono12p 1000×1000 frame size?', options: ['1.0 MB', '1.25 MB', '1.5 MB', '2.0 MB'], answer: 2, explanation: '12 bits = 1.5 B/px.' },
    { q: 'Which is lossless?', options: ['JPEG baseline', 'PNG', 'WebP lossy', 'JPEG quality 100'], answer: 1, explanation: 'PNG is lossless; JPEG at Q100 still subsamples and rounds.' },
    { q: 'The JPEG DC coefficient represents…', options: ['Highest frequency', 'Block mean (scaled)', 'Edge direction', 'Chroma'], answer: 1, explanation: 'F(0,0) = 8 × mean of the level-shifted block.' },
    { q: 'PNG filter type 2 (Up) stores…', options: ['x − a', 'x − b', 'x − (a+b)/2', 'x'], answer: 1, explanation: 'Up subtracts the byte above.' },
    { q: 'DEFLATE combines…', options: ['DCT + Huffman', 'LZ77 + Huffman', 'RLE + arithmetic', 'Wavelet + LZW'], answer: 1, explanation: 'LZ77 back-references with Huffman coding.' },
    { q: 'Bit packing 16-bit containers to 12 bits saves…', options: ['12.5 %', '25 %', '33 %', '50 %'], answer: 1, explanation: '4 of 16 bits.' },
    { q: 'Best format for debugging an acquisition fault?', options: ['JPEG', 'WebP', 'RAW dump with metadata', 'BMP 8-bit grey'], answer: 2, explanation: 'Shows exactly what arrived from the camera.' },
    { q: 'PNG 16-bit samples are stored…', options: ['Little-endian', 'Big-endian', 'Host order', 'Packed 12-bit'], answer: 1, explanation: 'PNG uses network byte order.' },
  ],
  flashcards: [
    { front: 'PFNC', back: 'GenICam Pixel Format Naming Convention: names and codes for pixel formats.' },
    { front: 'Packing vs compression', back: 'Packing removes unused bits (fixed, exact); compression removes redundancy (variable).' },
    { front: 'JPEG lossy step', back: 'Quantization of DCT coefficients (plus chroma subsampling).' },
    { front: 'Zigzag scan', back: 'Orders 8×8 coefficients from low to high frequency to group zeros.' },
    { front: 'EOB', back: 'End-of-block symbol: all remaining AC coefficients are zero.' },
    { front: 'PNG filters', back: 'None, Sub, Up, Average, Paeth.' },
    { front: 'DEFLATE', back: 'LZ77 + Huffman, used in PNG, zlib, ZIP.' },
    { front: 'Depth Z16', back: '16-bit depth per pixel; distance = value × depth scale; 0 = invalid.' },
    { front: 'TIFF strengths', back: 'Flexible tags, high bit depth, multipage, lossless options.' },
    { front: 'Generation loss', back: 'Degradation from repeated lossy re-encoding.' },
  ],
  glossary: [
    { term: 'Pixel format', definition: 'Specification of how pixel samples are encoded in a buffer.' },
    { term: 'File format', definition: 'Specification of how image data and metadata are stored in a file.' },
    { term: 'DCT', definition: 'Discrete Cosine Transform; JPEG uses the 8×8 2-D DCT-II.' },
    { term: 'Quantization table', definition: 'Per-coefficient divisors controlling JPEG precision.' },
    { term: 'Huffman coding', definition: 'Variable-length prefix coding assigning short codes to frequent symbols.' },
    { term: 'LZ77', definition: 'Dictionary compression that replaces repeats with back-references.' },
    { term: 'Paeth predictor', definition: 'PNG predictor choosing among left, up and up-left neighbours.' },
    { term: 'Lossless', definition: 'Compression with bit-exact reconstruction.' },
    { term: 'Lossy', definition: 'Compression that discards information for higher ratios.' },
    { term: 'MCU', definition: 'Minimum Coded Unit; a group of blocks (e.g. 16×16 luma with 4:2:0) coded together in JPEG.' },
  ],
  references: [
    { title: 'ITU-T T.81 (ISO/IEC 10918-1) JPEG standard', url: 'https://www.w3.org/Graphics/JPEG/itu-t81.pdf', kind: 'standard' },
    { title: 'W3C Portable Network Graphics (PNG) Specification, Third Edition', url: 'https://www.w3.org/TR/png-3/', kind: 'standard' },
    { title: 'RFC 1951 DEFLATE Compressed Data Format', url: 'https://www.rfc-editor.org/rfc/rfc1951', kind: 'standard' },
    { title: 'GenICam PFNC 2.4', url: 'https://www.emva.org/wp-content/uploads/GenICam_PFNC_2_4.pdf', kind: 'standard' },
    { title: 'TIFF Revision 6.0 specification (Adobe)', url: 'https://www.itu.int/itudoc/itu-t/com16/tiff-fx/docs/tiff6.pdf', kind: 'standard' },
    { title: 'WebP container and compression (Google developers)', url: 'https://developers.google.com/speed/webp/docs/compression', kind: 'documentation' },
    { title: 'Intel RealSense: depth stream formats and depth scale', url: 'https://dev.intelrealsense.com/docs/projection-in-intel-realsense-sdk-20', kind: 'documentation' },
  ],
};

export default chapter;
