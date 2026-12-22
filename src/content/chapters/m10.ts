import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm10',
  module: 10,
  title: 'Digital Colour Representation',
  description:
    'RGB, BGR, grayscale, binary, YUV/YCbCr, luma and chroma, RGB24/RGB48, chroma subsampling, planar vs interleaved layouts and channel ordering.',
  domain: 'Colour & Image Data',
  difficulty: 'Foundational',
  readingMinutes: 35,
  prerequisites: ['m08', 'm09'],
  related: ['m11', 'm12', 'm13', 'm24'],
  calculators: ['raw-size', 'mp-mb', 'compression-ratio'],
  simulators: ['bayer', 'memory', 'playground'],
  summary: String.raw`A digital colour image is a set of numbers per pixel plus a **convention** that says what those numbers mean: which primaries, which order, which range, which transfer curve, and how they are laid out in memory. The same three bytes \`0x10 0x80 0xF0\` can mean a dark-blue pixel in BGR, a light-blue pixel in RGB, or a mid-grey slightly-blue pixel in YCbCr.

This chapter makes those conventions explicit. It covers RGB/BGR ordering, luma/chroma decomposition (YUV, YCbCr), the RGB-to-grey and RGB-to-YCbCr equations, chroma subsampling (4:4:4, 4:2:2, 4:2:0), and planar versus interleaved storage. It also explains why a grey image from a colour camera is not the same as a grey image from a monochrome sensor.`,
  sections: [
    {
      id: 'colour-model',
      title: 'What a colour value really is',
      body: String.raw`**Physics.** A surface reflects a spectrum $S(\lambda)$. A detector channel $c$ with spectral sensitivity $s_c(\lambda)$ under illuminant $E(\lambda)$ integrates:

$$ v_c = \int E(\lambda)\,S(\lambda)\,s_c(\lambda)\,d\lambda $$

A colour value is therefore **three weighted integrals of a spectrum**, not the spectrum itself. Different spectra can produce the same triple; this is called **metamerism**. This is why colour inspection needs a controlled illuminant.

A **colour space** fixes three things:
1. **Primaries.** Which red, green and blue the numbers refer to (e.g. sRGB/BT.709 primaries).
2. **White point.** Which neutral the triple (1,1,1) represents (e.g. D65).
3. **Transfer function.** Whether the numbers are linear or gamma-encoded.

> [!PRINCIPLE]
> A file or buffer rarely carries this information explicitly. Industrial pixel formats (PFNC \`RGB8\`) state the channel order and bit depth, but not the primaries or gamma. Those depend on the camera's ISP settings.`,
    },
    {
      id: 'rgb-bgr',
      title: 'RGB, BGR and channel ordering',
      body: String.raw`**RGB** stores red first in memory; **BGR** stores blue first. The pixel is identical; only the byte order differs.

| Format | Byte 0 | Byte 1 | Byte 2 | Byte 3 | Typical user |
|---|---|---|---|---|---|
| RGB8 (RGB24) | R | G | B | – | GenICam \`RGB8\`, PNG, most web APIs |
| BGR8 (BGR24) | B | G | R | – | OpenCV \`Mat\` default, Windows DIB/BMP |
| RGBA8 | R | G | B | A | HTML Canvas \`ImageData\` |
| BGRA8 | B | G | R | A | Windows \`Format32bppArgb\` in memory (little-endian) |

**Why OpenCV uses BGR.** It is a historical choice from early Windows camera and BMP conventions. \`cv::imread\` returns BGR, while \`cv::cvtColor(src, dst, COLOR_BGR2RGB)\` swaps channels.

> [!TROUBLESHOOT]
> Faces blue, sky orange, yellow objects cyan: you have swapped R and B. Check the camera \`PixelFormat\` (RGB8 vs BGR8) against what the processing library expects.

> [!MISCONCEPTION]
> "Endianness swaps RGB to BGR." Not for 8-bit channels: each channel is one byte, and endianness only matters for multi-byte words. A 32-bit packed integer \`0xAARRGGBB\` stored little-endian *does* appear as \`BB GG RR AA\` in memory, which is why the Windows "ARGB" format is BGRA in bytes.`,
    },
    {
      id: 'grayscale-binary',
      title: 'Grayscale and binary images',
      body: String.raw`**Grayscale** stores one intensity per pixel: \`Mono8\` (0–255), or 10/12/16-bit (\`Mono16\` 0–65535 container).

**Binary** images hold two values (0 or 1). In practice they are usually stored as 8-bit with values 0 and 255 (OpenCV \`threshold\` output). True 1-bit packing (8 pixels per byte) is used in TIFF/PBM files and some FPGA masks.

| Representation | Bits/pixel stored | Values | Example use |
|---|---|---|---|
| Binary packed | 1 | 0/1 | Fax, TIFF G4, masks in FPGA |
| Binary in Mono8 | 8 | 0/255 | OpenCV thresholds, blob analysis |
| Mono8 | 8 | 0–255 | Most inspection |
| Mono12 in 16-bit | 16 | 0–4095 | High dynamic range, metrology |`,
    },
    {
      id: 'rgb-to-gray',
      title: 'RGB-to-grayscale conversion',
      body: String.raw`Grey is a **weighted sum** that approximates perceived luminance. The weights come from the luminance contribution of each primary.

**BT.601 (SD video, OpenCV \`COLOR_BGR2GRAY\`, JPEG):**
$$ Y = 0.299\,R + 0.587\,G + 0.114\,B $$

**BT.709 / sRGB (HD video; physically correct only on linear values):**
$$ Y = 0.2126\,R + 0.7152\,G + 0.0722\,B $$

A **simple average** $(R+G+B)/3$ is also used. It treats all channels equally and is not perceptual.

> [!CALCULATED]
> Pure yellow (255, 255, 0): BT.601 gives $0.299·255 + 0.587·255 = 225.9$, about 226. BT.709 gives $0.9278·255 = 236.6$. The mean gives 170. The same pixel can produce three different "grey" values, so document the formula.

> [!WARNING]
> Applying luma weights to gamma-encoded RGB (as BT.601 does) gives "luma" $Y'$, not true luminance $Y$. For radiometric work, linearize first.`,
    },
    {
      id: 'colour-vs-mono-sensor',
      title: 'Monochrome output from a colour camera vs a native monochrome sensor',
      body: String.raw`A colour camera can output \`Mono8\` in two ways. Its ISP may demosaic and then compute luma, or (less commonly) it may send the green-only channel. Either way, physically:

| Property | Native mono sensor | Colour sensor → Mono output |
|---|---|---|
| Filter over each pixel | None (or clear glass) | R, G or B dye |
| Light reaching photodiode | 100 % of the band | Roughly ⅓–½ (dye absorbs the rest) |
| Effective QE | Higher | Lower; sensitivity typically 2–3× worse |
| Spatial information | Measured at every pixel | Interpolated from neighbours |
| Spectral response | Broad, sensor-defined | Weighted sum of three dye curves |
| NIR response | Usually present | Often blocked by the camera's IR-cut filter |
| Edge accuracy | Best | Demosaicing bias, possible false detail |

> [!PRINCIPLE]
> A colour camera set to \`Mono8\` produces a grey image with the same pixel count, but not the same information per pixel. For high-accuracy measurement choose a native monochrome sensor and, if needed, a colour filter on the lens or coloured illumination.`,
    },
    {
      id: 'yuv-ycbcr',
      title: 'Luma, chrominance, YUV and YCbCr',
      body: String.raw`Human vision resolves brightness detail much better than colour detail. Separating an image into **luma** $Y'$ (brightness) and two **chroma** differences lets codecs keep full-resolution luma while reducing colour resolution.

- **YUV** historically names the analog PAL encoding ($U = 0.492(B'-Y')$, $V = 0.877(R'-Y')$). In software "YUV" is often used loosely for any luma/chroma format.
- **YCbCr** is the digital, scaled and offset version used in JPEG, MPEG and H.264.

**Full-range BT.601 (JFIF/JPEG, 8-bit):**

$$
\begin{aligned}
Y  &= 0.299R + 0.587G + 0.114B\\
C_b &= 128 - 0.168736R - 0.331264G + 0.5B\\
C_r &= 128 + 0.5R - 0.418688G - 0.081312B
\end{aligned}
$$

**Inverse:**
$$
\begin{aligned}
R &= Y + 1.402\,(C_r-128)\\
G &= Y - 0.344136\,(C_b-128) - 0.714136\,(C_r-128)\\
B &= Y + 1.772\,(C_b-128)
\end{aligned}
$$

**Limited ("studio" / "TV") range** maps $Y$ to 16–235 and $C_b,C_r$ to 16–240 at 8 bits. This leaves headroom and footroom for filter overshoot.

> [!TROUBLESHOOT]
> Washed-out blacks (grey instead of black) or crushed blacks after a YCbCr conversion usually indicate a full-range/limited-range mismatch between encoder and decoder.`,
    },
    {
      id: 'chroma-subsampling',
      title: 'Chroma subsampling: 4:4:4, 4:2:2, 4:2:0',
      body: String.raw`The notation $J{:}a{:}b$ describes a region $J$ pixels wide and 2 rows high. $a$ is the number of chroma samples in the first row and $b$ the number of *additional* chroma samples in the second row.

| Scheme | Chroma resolution | Samples per 2×2 block (Y+Cb+Cr) | Bytes/pixel at 8 bit | Saving vs 4:4:4 |
|---|---|---|---|---|
| 4:4:4 | Full | 4+4+4 = 12 | 3.0 | – |
| 4:2:2 | Half horizontal | 4+2+2 = 8 | 2.0 | 33 % |
| 4:2:0 | Half horizontal and vertical | 4+1+1 = 6 | 1.5 | 50 % |
| 4:1:1 | Quarter horizontal | 4+1+1 = 6 | 1.5 | 50 % |

> [!CALCULATED]
> 1920 × 1080 at 8-bit 4:2:0 is $1920·1080·1.5 = 3\,110\,400$ bytes (≈ 3.11 MB). In 4:4:4 it would be 6 220 800 bytes.

**GenICam / USB formats.** \`YUV422_8\` (YUYV/UYVY ordering) is common on USB cameras, with 2 bytes per pixel. **UYVY** stores \`U0 Y0 V0 Y1\` for two pixels, while **YUYV** stores \`Y0 U0 Y1 V0\`.

> [!WARNING]
> Subsampled chroma smears colour edges over 2 pixels. Do not use 4:2:0 or 4:2:2 data for colour-edge measurement or small coloured-defect detection.`,
    },
    {
      id: 'rgb24-rgb48',
      title: 'RGB24 and RGB48',
      body: String.raw`| Name | Bits per channel | Bytes per pixel | Range per channel | PFNC name |
|---|---|---|---|---|
| RGB24 | 8 | 3 | 0–255 | \`RGB8\` |
| RGB48 | 16 container | 6 | 0–65535 (often 10/12 valid bits) | \`RGB16\` (also \`RGB10\`, \`RGB12\` unpacked into 16) |
| RGBa32 | 8 + alpha | 4 | 0–255 | \`RGBa8\` |

**RGB48 valid bits.** A 12-bit sensor delivering RGB in a 16-bit container may place data **LSB-aligned** (values 0–4095) or **MSB-aligned** (values multiples of 16 up to 65520). PFNC "RGB12" is LSB-aligned in a 16-bit container. Always check, because displaying LSB-aligned 12-bit data as 16-bit makes the image look almost black.`,
    },
    {
      id: 'planar-interleaved',
      title: 'Planar vs interleaved (packed) layouts',
      body: String.raw`**Interleaved (chunky, packed-pixel):** all channels of one pixel are adjacent.
\`R0 G0 B0 R1 G1 B1 R2 G2 B2 ...\`

**Planar:** each channel is a separate contiguous plane.
\`R0 R1 R2 ... | G0 G1 G2 ... | B0 B1 B2 ...\`

**Semi-planar (NV12):** a full Y plane followed by one interleaved CbCr plane at quarter resolution, giving 4:2:0.

| Layout | Address of channel c of pixel (x, y), W×H, 1 byte/channel, no padding |
|---|---|
| Interleaved | $(y·W + x)·3 + c$ |
| Planar | $c·W·H + y·W + x$ |

**Engineering trade-offs.**
- Interleaved is natural for display and per-pixel colour operations. It is OpenCV's \`Mat\` default.
- Planar is natural for per-channel filters, SIMD/GPU processing and codecs. Deep-learning frameworks use planar CHW tensors (PyTorch).
- The conversion between them costs a full memory pass, which is significant at high frame rates.`,
    },
    {
      id: 'colour-engineering',
      title: 'Selecting a colour representation and troubleshooting',
      body: String.raw`**Selection guide.**
- **Measurement on grey features:** native Mono8 or Mono12/16.
- **Colour classification:** RGB8 or, better, a perceptually uniform or hue-separating space computed on the host (HSV, CIELAB) from linear RGB.
- **Bandwidth-limited streaming for viewing:** YUV422_8.
- **Archive for later colour re-processing:** RAW Bayer, plus metadata (black level, WB gains, CFA pattern).

**Troubleshooting matrix.**

| Symptom | Likely cause |
|---|---|
| Red and blue swapped | RGB/BGR mismatch |
| Strong green or magenta cast | Wrong Bayer pattern, or YUV U/V swapped |
| Faint colour checkerboard on grey | Mosaic displayed as grey without demosaicing |
| Grey blacks / clipped whites | Limited/full range mismatch |
| Image almost black | 12-bit LSB-aligned data displayed as 16-bit |`,
    },
  ],
  keyFormulas: [
    { label: 'Luma (BT.601)', tex: String.raw`Y = 0.299R + 0.587G + 0.114B` },
    { label: 'Luma (BT.709)', tex: String.raw`Y = 0.2126R + 0.7152G + 0.0722B` },
    { label: 'Cb (JFIF full range)', tex: String.raw`C_b = 128 - 0.168736R - 0.331264G + 0.5B` },
    { label: 'Cr (JFIF full range)', tex: String.raw`C_r = 128 + 0.5R - 0.418688G - 0.081312B` },
    { label: 'Interleaved offset', tex: String.raw`\text{off} = (yW + x)\,C + c` },
    { label: 'Planar offset', tex: String.raw`\text{off} = c\,WH + yW + x` },
  ],
  workedExamples: [
    {
      title: 'Converting a pixel to YCbCr and back',
      problem: String.raw`Convert RGB (200, 100, 50) to full-range BT.601 YCbCr and back.`,
      solution: String.raw`$Y = 0.299·200 + 0.587·100 + 0.114·50 = 59.8 + 58.7 + 5.7 = 124.2$

$C_b = 128 - 0.168736·200 - 0.331264·100 + 0.5·50 = 128 - 33.747 - 33.126 + 25 = 86.127$

$C_r = 128 + 0.5·200 - 0.418688·100 - 0.081312·50 = 128 + 100 - 41.869 - 4.066 = 182.065$

Rounded to 8-bit integers: (124, 86, 182).

**Inverse using the rounded values:**
$R = 124 + 1.402·54 = 199.7$
$G = 124 - 0.344136·(-42) - 0.714136·54 = 124 + 14.454 - 38.563 = 99.9$
$B = 124 + 1.772·(-42) = 49.6$

Rounded: (200, 100, 50). Integer rounding caused at most ±0.4 error here, but repeated conversions can accumulate a few DN of drift.`,
    },
    {
      title: 'Frame size under different subsampling',
      problem: String.raw`A 2448 × 2048 colour camera. Compute 8-bit frame sizes for RGB8, YUV422_8 and YUV420 (NV12).`,
      solution: String.raw`Pixels: $2448·2048 = 5\,013\,504$.

- RGB8: $×3 = 15\,040\,512$ B ≈ 15.04 MB (14.34 MiB)
- YUV422_8: $×2 = 10\,027\,008$ B ≈ 10.03 MB
- NV12: $×1.5 = 7\,520\,256$ B ≈ 7.52 MB

For comparison, BayerRG8 is 5 013 504 B, the smallest, and still carries full (mosaic) information.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does OpenCV display an RGB8 camera image with swapped colours?', a: 'OpenCV assumes BGR interleaved order. Bytes in R,G,B order are interpreted as B,G,R. Use cvtColor(COLOR_RGB2BGR) or request BGR8 from the camera.' },
    { q: 'What do the three numbers in 4:2:0 mean?', a: 'In a 4-pixel-wide, 2-row block there are 2 chroma samples in the first row and 0 additional ones in the second row. Chroma is halved horizontally and vertically.' },
    { q: 'Explain metamerism and its consequence for colour inspection.', a: 'Different spectra can give identical RGB triples under one illuminant but differ under another. Colour inspection must fix the illuminant, and the camera may not distinguish some physically different colours.' },
    { q: 'Give the memory offset of the G channel of pixel (10, 3) in a 640-wide interleaved RGB8 image without padding.', a: '(3·640 + 10)·3 + 1 = 1930·3 + 1 = 5791.' },
    { q: 'Why is a native monochrome sensor preferred for metrology?', a: 'No CFA losses (higher QE and SNR) and every pixel is measured rather than interpolated, so there is no demosaicing bias at edges.' },
  ],
  exercises: [
    {
      title: 'Channel order detective',
      task: String.raw`Load a photo in the Image Playground and view each channel. Then deliberately swap R and B with the BGR/RGB option and describe which objects change most and why.`,
    },
    {
      title: 'Subsampling damage',
      task: String.raw`Create a test image with 1-pixel-wide red lines on a blue background. Save it as JPEG at quality 95 (which normally uses 4:2:0) and inspect the line colour profile. Explain what you see in terms of chroma subsampling.`,
      hint: String.raw`The red/blue transition is a pure chroma edge. With 4:2:0 its colour gets averaged over 2×2 pixels, while luma stays sharp.`,
    },
  ],
  quiz: [
    { q: 'OpenCV Mat default channel order is…', options: ['RGB', 'BGR', 'RGBA', 'YUV'], answer: 1, explanation: 'imread returns BGR.' },
    { q: 'Bytes per pixel of 8-bit YCbCr 4:2:0?', options: ['1', '1.5', '2', '3'], answer: 1, explanation: '4 Y + 1 Cb + 1 Cr per 4 pixels = 6/4.' },
    { q: 'In full-range JFIF, the Cb of a neutral grey is…', options: ['0', '16', '128', '255'], answer: 2, explanation: 'Chroma is offset by 128; neutrals have zero chroma difference.' },
    { q: 'Which layout stores all red values contiguously?', options: ['Interleaved', 'Planar', 'Bayer', 'YUYV'], answer: 1, explanation: 'Planar stores each channel as its own plane.' },
    { q: 'BT.601 luma weight for green is…', options: ['0.114', '0.299', '0.587', '0.7152'], answer: 2, explanation: 'Y = 0.299R + 0.587G + 0.114B.' },
    { q: 'Limited-range 8-bit luma spans…', options: ['0–255', '16–235', '16–240', '1–254'], answer: 1, explanation: 'Studio range luma is 16–235; chroma is 16–240.' },
    { q: 'An RGB48 12-bit image looks nearly black. Likely cause?', options: ['Wrong gamma', 'LSB-aligned 12-bit data shown as 16-bit', 'BGR swap', '4:2:0 subsampling'], answer: 1, explanation: 'Max value 4095 out of 65535 displays at ~6 % brightness.' },
  ],
  flashcards: [
    { front: 'RGB vs BGR', back: 'Same data, different byte order in memory; OpenCV defaults to BGR.' },
    { front: 'Luma', back: 'Weighted sum of (gamma-encoded) R′G′B′ representing brightness, Y′.' },
    { front: 'Chroma', back: 'Colour-difference components (Cb = B−Y scaled, Cr = R−Y scaled).' },
    { front: '4:2:2', back: 'Chroma halved horizontally; 2 bytes/pixel at 8 bit.' },
    { front: '4:2:0', back: 'Chroma halved horizontally and vertically; 1.5 bytes/pixel at 8 bit.' },
    { front: 'Planar', back: 'Each channel stored as a separate contiguous plane.' },
    { front: 'Interleaved', back: 'Channels of a pixel stored adjacently (RGBRGB…).' },
    { front: 'RGB48', back: '3 channels × 16-bit container = 6 bytes/pixel.' },
    { front: 'Metamerism', back: 'Different spectra producing the same colour response.' },
    { front: 'NV12', back: 'Semi-planar 4:2:0: full Y plane, then interleaved CbCr plane.' },
  ],
  glossary: [
    { term: 'YCbCr', definition: 'Digital luma/chroma colour encoding with offset chroma components.' },
    { term: 'YUV', definition: 'Analog luma/chroma encoding; loosely used for digital luma/chroma formats.' },
    { term: 'Chroma subsampling', definition: 'Storing colour-difference channels at lower spatial resolution than luma.' },
    { term: 'Planar', definition: 'Memory layout with one contiguous block per channel.' },
    { term: 'Interleaved', definition: 'Memory layout with channels of each pixel stored together.' },
    { term: 'Metamerism', definition: 'Phenomenon whereby spectrally different stimuli produce identical colour responses.' },
    { term: 'Full range / limited range', definition: 'Whether 8-bit video codes use 0–255 or 16–235 (luma) / 16–240 (chroma).' },
  ],
  references: [
    { title: 'ITU-R BT.601 Studio encoding parameters of digital television', url: 'https://www.itu.int/rec/R-REC-BT.601', kind: 'standard' },
    { title: 'ITU-R BT.709 Parameter values for HDTV', url: 'https://www.itu.int/rec/R-REC-BT.709', kind: 'standard' },
    { title: 'JPEG File Interchange Format (JFIF), ITU-T T.871', url: 'https://www.itu.int/rec/T-REC-T.871', kind: 'standard' },
    { title: 'OpenCV: Color conversions', url: 'https://docs.opencv.org/4.x/de/d25/imgproc_color_conversions.html', kind: 'documentation' },
    { title: 'GenICam Pixel Format Naming Convention (PFNC) 2.4', url: 'https://www.emva.org/wp-content/uploads/GenICam_PFNC_2_4.pdf', kind: 'standard' },
  ],
};

export default chapter;
