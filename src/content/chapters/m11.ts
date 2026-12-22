import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm11',
  module: 11,
  title: 'Digital Image Memory Architecture',
  description:
    'How images live in RAM: coordinates, resolution, bit and byte depth, channels, pixel buffers, stride, row alignment, padding, endianness, packed vs unpacked layouts, metadata, and raw buffers vs file containers.',
  domain: 'Colour & Image Data',
  difficulty: 'Intermediate',
  readingMinutes: 40,
  prerequisites: ['m07', 'm08', 'm10'],
  related: ['m12', 'm13', 'm23', 'm15'],
  calculators: ['pixel-count', 'res-mp', 'raw-size', 'packed-unpacked', 'mp-mb'],
  simulators: ['memory', 'bayer'],
  summary: String.raw`To software, an image is a **contiguous (or strided) block of bytes plus a descriptor**: width, height, pixel format, stride and origin. Every bug of the kind "image looks sheared", "image is shifted by a few pixels per row", "colours wrong", or "image almost black" comes from a mismatch between the descriptor and the actual bytes.

This chapter builds the memory model from the bit up. It shows how a pixel's value becomes bits, how bits pack into bytes, how bytes form rows, how rows are padded to an aligned **stride**, and how the whole buffer is wrapped in metadata (a GenTL buffer, an OpenCV \`Mat\` header, or a file container such as TIFF). Use the **Memory Inspector** simulator alongside this chapter.`,
  sections: [
    {
      id: 'coordinates',
      title: 'Pixel coordinates and resolution',
      body: String.raw`**Coordinate convention.** In almost all image libraries the origin $(0,0)$ is the **top-left** pixel. $x$ (column) increases to the right and $y$ (row) increases downward. OpenCV indexes \`mat.at<T>(row, col)\`, i.e. $(y, x)$, but \`cv::Point\` is $(x, y)$. This is a classic source of transposition bugs.

**Pixel centre vs corner.** Is pixel $(0,0)$ centred at $(0,0)$ or at $(0.5, 0.5)$? OpenCV geometry uses integer pixel centres. Some graphics APIs use corner-based conventions. For sub-pixel metrology the convention must be documented: a mismatch is a systematic 0.5-pixel error.

**Resolution** is $W \times H$ pixels. **Megapixels** are $W·H/10^6$:

$$ \text{MP} = \frac{W\cdot H}{10^6} $$

Example: 2448 × 2048 = 5 013 504 pixels = 5.01 MP.

> [!MISCONCEPTION]
> "Resolution" in optics means the smallest resolvable detail (lp/mm). In imaging software it means pixel count. A 5 MP camera with a poor lens can resolve less detail than a 2 MP camera with an excellent lens.`,
    },
    {
      id: 'bits-bytes-channels',
      title: 'Bits per channel, channels, bits per pixel, bytes per pixel',
      body: String.raw`| Term | Definition | Example (RGB8) | Example (Mono12 packed) |
|---|---|---|---|
| Bits per channel | Valid bits of one sample | 8 | 12 |
| Channels | Samples per pixel | 3 | 1 |
| Bits per pixel (bpp) | Bits per channel × channels (as stored) | 24 | 12 |
| Bytes per pixel | bpp / 8 (may be fractional when packed) | 3 | 1.5 |
| Container | Storage unit per sample | 8-bit | none (bit-packed) |

**Pixel intensity.** An $N$-bit sample can hold $2^N$ levels, from $0$ to $2^N-1$. Normalized intensity is $v/(2^N-1)$.

> [!PRINCIPLE]
> **Valid bits ≠ allocated bits.** Mono12 stored in a 16-bit container (PFNC \`Mono12\`) has 12 valid bits and 16 allocated bits, so 4 bits per pixel are wasted. Mono12p packs 2 pixels into 3 bytes and wastes nothing, at the cost of unpacking work.`,
    },
    {
      id: 'pixel-buffers',
      title: 'Pixel buffers',
      body: String.raw`A **pixel buffer** is a block of memory holding pixel data, together with a descriptor. In a machine-vision acquisition chain several buffers exist at different places:

1. **Sensor / FPGA line buffers.** A few rows of SRAM inside the camera.
2. **Camera frame buffer.** DRAM in the camera, holding one or more complete frames (helps with burst capture and resends).
3. **Host DMA buffers.** Pinned (page-locked) memory that the USB host controller or NIC writes into directly. With GenTL these are *announced* to the transport layer and *queued* for acquisition.
4. **Application buffers.** \`cv::Mat\`, NumPy array or .NET \`Bitmap\` that your code processes.

A descriptor typically contains:

\`\`\`c
struct ImageBuffer {
    uint8_t*  data;        // pointer to first byte of pixel (0,0)
    uint32_t  width;       // pixels
    uint32_t  height;      // rows
    uint32_t  pixelFormat; // e.g. PFNC Mono8 = 0x01080001
    size_t    stride;      // bytes from start of row y to start of row y+1
    size_t    size;        // total bytes, >= stride * height
    uint64_t  timestamp;   // camera clock ticks
    uint64_t  frameId;     // block ID
};
\`\`\`

> [!PRINCIPLE]
> **Zero-copy** means the application processes the DMA buffer directly instead of copying it. It is fast, but the buffer must not be re-queued to the driver while the application is still reading it (buffer ownership; see Module 23).

**Address of a pixel (single-channel, byte-aligned format):**
$$ \text{addr}(x,y) = \text{base} + y\cdot\text{stride} + x\cdot B_{px} $$
where $B_{px}$ is bytes per pixel.`,
    },
    {
      id: 'stride-padding',
      title: 'Image stride, row alignment and memory padding',
      body: String.raw`**Stride** (also *pitch*, *step*, *bytes per line*) is the distance in bytes between the starts of two consecutive rows. Usually:

$$ \text{stride} = \left\lceil \frac{W\cdot B_{px}}{A} \right\rceil \cdot A $$

where $A$ is the required alignment (1, 4, 16, 32, 64 bytes…). **Padding** is $\text{stride} - W\cdot B_{px}$ bytes per row, which carry no pixel data.

**Why align?**
- SIMD instructions (SSE/AVX/NEON) load 16/32/64 bytes at a time and are fastest on aligned addresses.
- DMA engines and GPUs often require aligned row starts.
- Some file formats require it: **BMP rows are padded to a multiple of 4 bytes**.

> [!CALCULATED]
> RGB24 image 1001 px wide: row data = 1001 × 3 = 3003 B. BMP stride = ⌈3003/4⌉·4 = **3004 B** (1 padding byte per row). For 1000 rows the pixel array is 3 004 000 B, not 3 003 000 B.

> [!TROUBLESHOOT]
> **A diagonally sheared ("slanted") image** is the signature of a stride mismatch. If the reader assumes stride = W·B but the real stride is larger, each row starts a little too early, and the error accumulates row by row. Fix: pass the true stride (\`cv::Mat(h, w, type, ptr, stride)\`; .NET \`BitmapData.Stride\`; NumPy \`as_strided\` or slicing \`arr.reshape(h, stride)[:, :w*bpp]\`).

**Negative stride.** Bottom-up DIBs (Windows BMP with positive height) store the bottom row first. Some APIs express this as a negative stride from the top row.`,
    },
    {
      id: 'endianness',
      title: 'Endianness',
      body: String.raw`When a sample needs more than one byte (16-bit containers, 32-bit floats, depth Z16), the **byte order** matters.

- **Little-endian (LE):** least significant byte at the lowest address. x86, ARM in its usual mode, USB3 Vision and PFNC default.
- **Big-endian (BE):** most significant byte first. "Network byte order"; used in GVCP headers, TIFF "MM" files and PNG 16-bit samples.

> [!CALCULATED]
> Value 3000 (12-bit) in a 16-bit container is 0x0BB8.
> - LE bytes: \`B8 0B\`
> - BE bytes: \`0B B8\`
> If LE data is read as BE you get 0xB80B = 47115: random-looking bright noise.

**PNG stores 16-bit samples big-endian**, so a 16-bit PNG written directly from an x86 buffer without byte swapping looks like noise. Libraries such as libpng/OpenCV handle the swap for you.`,
    },
    {
      id: 'packed-unpacked',
      title: 'Packed vs unpacked pixel layouts',
      body: String.raw`**Unpacked:** each sample occupies a whole container (8, 16 or 32 bits). The unused bits are zero, and the data is typically **LSB-aligned**. Simple addressing, wasted bandwidth.

**Packed:** samples are concatenated at bit level with no unused bits. The packing convention must be known exactly.

**GenICam PFNC "p" formats (e.g. Mono10p, Mono12p, BayerRG12p): LSB-first bit packing.** Bits fill each byte from bit 0 upward; a pixel's least significant bits come first.

Mono12p, 2 pixels → 3 bytes:

| Byte | Bits 7..4 | Bits 3..0 |
|---|---|---|
| 0 | P0[7:4] | P0[3:0] |
| 1 | P1[3:0] | P0[11:8] |
| 2 | P1[11:8] | P1[7:4] |

Mono10p, 4 pixels → 5 bytes: byte0 = P0[7:0]; byte1 = P1[5:0]·P0[9:8] (P0 high bits in bits 1:0); byte2 = P2[3:0]·P1[9:6]; byte3 = P3[1:0]·P2[9:4]; byte4 = P3[9:2].

**Legacy GigE Vision "Mono12Packed":** byte0 = P0[11:4], byte1 = P1[3:0]<<4 | P0[3:0], byte2 = P1[11:4]. The same 1.5 B/px, but a **different bit order**.

**MIPI CSI-2 RAW10:** 4 pixels → 5 bytes. Bytes 0–3 hold the **8 MSBs** of P0..P3, and byte 4 holds the 2 LSBs of each (P0 in bits 1:0 … P3 in bits 7:6). **RAW12:** 2 pixels → 3 bytes, with MSBs in bytes 0–1 and LSB nibbles in byte 2.

> [!WARNING]
> Three conventions with the same size give three different images from the same bytes. Never assume "10-bit packed" means one specific layout. Read the camera's PFNC pixel-format code or the sensor/bridge datasheet, and test with a known gradient pattern.`,
    },
    {
      id: 'unpacking-code',
      title: 'Unpacking in code',
      body: String.raw`**Mono12p → uint16 (C, little-endian PFNC):**

\`\`\`c
for (size_t i = 0, o = 0; i + 2 < n_bytes; i += 3, o += 2) {
    uint8_t b0 = in[i], b1 = in[i+1], b2 = in[i+2];
    out[o]   = (uint16_t)( b0        | ((b1 & 0x0F) << 8));
    out[o+1] = (uint16_t)((b1 >> 4)  |  (b2 << 4));
}
\`\`\`

**MIPI RAW10 → uint16:**

\`\`\`c
for (size_t i = 0, o = 0; i + 4 < n_bytes; i += 5, o += 4) {
    uint8_t l = in[i+4];
    for (int k = 0; k < 4; ++k)
        out[o+k] = (uint16_t)((in[i+k] << 2) | ((l >> (2*k)) & 0x3));
}
\`\`\`

> [!TROUBLESHOOT]
> Signs of a wrong unpacker: a correct-looking image with fine periodic stripes every 2 or 4 pixels, or a "posterized" look (MSBs and LSBs swapped). Feed a horizontal ramp test pattern (many cameras have \`TestPattern = GreyHorizontalRamp\`) and verify monotonic output.`,
    },
    {
      id: 'metadata',
      title: 'Image metadata',
      body: String.raw`Pixels alone are not enough to interpret or reproduce an image. Typical metadata:

| Category | Examples | Where it lives |
|---|---|---|
| Geometry | width, height, offset X/Y, stride, binning, reverse X/Y | Buffer descriptor, GenICam features |
| Format | PFNC code, CFA pattern, bit depth, alignment | Buffer descriptor (GenTL \`BUFFER_INFO_PIXELFORMAT\`) |
| Acquisition | timestamp, frame ID, exposure, gain, trigger count | Chunk data, GenTL buffer info |
| Optics/calibration | intrinsics, distortion, pixel size | Your application, TIFF/EXIF tags |
| Device | serial number, firmware version | Device features |

**Chunk data** (GigE Vision / USB3 Vision) appends tagged metadata blocks after the pixel payload in the same buffer, so exposure and timestamp are bound to the exact frame.

> [!PRINCIPLE]
> For traceable measurement archive at least: timestamp, frame ID, exposure, gain, pixel format, black level, device serial and calibration ID with every stored image.`,
    },
    {
      id: 'raw-vs-container',
      title: 'Raw pixel data vs image file containers',
      body: String.raw`| Aspect | Raw buffer (\`.raw\`, \`.bin\`) | File container (BMP, PNG, TIFF, JPEG) |
|---|---|---|
| Header | None | Yes: dimensions, format, colour, compression |
| Self-describing | No; width/height/format must be known externally | Yes |
| Compression | None | Optional (PNG/TIFF lossless, JPEG lossy) |
| Size | Exactly stride × H | Header + (compressed) data (+ padding) |
| Speed to write | Fastest (single memcpy/write) | Slower (encode) |

A raw dump of a 1000×1000 Mono8 frame is exactly 1 000 000 bytes. The same image as a BMP is $1\,000\,000 + 1078$ bytes (54-byte header + 1024-byte grey palette).

> [!TROUBLESHOOT]
> Opening a raw file in a viewer: if you know the file size $S$ and pixel format but not the width, test divisors of $S/B_{px}$ until the image is no longer sheared. That gives you the stride.`,
    },
    {
      id: 'memory-4x4',
      title: 'Walk-through: a 4×4 Mono8 image in memory',
      body: String.raw`Pixels (decimal), row-major, stride 4, base address 0x1000:

| y \ x | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 0 | 0 | 64 | 128 | 255 |
| 1 | 16 | 80 | 144 | 240 |
| 2 | 32 | 96 | 160 | 224 |
| 3 | 48 | 112 | 176 | 208 |

Pixel (2, 1) = 144 = \`0x90\` = \`0b10010000\`, at address $0x1000 + 1·4 + 2 = 0x1006$.

Raw byte buffer (hex):
\`\`\`
0x1000: 00 40 80 FF  10 50 90 F0  20 60 A0 E0  30 70 B0 D0
\`\`\`

If the stride were 8 (4 padding bytes per row), pixel (2, 1) would be at 0x1000 + 8 + 2 = 0x100A, and the total buffer 32 bytes for 16 pixels.`,
    },
  ],
  keyFormulas: [
    { label: 'Megapixels', tex: String.raw`\text{MP} = W H / 10^6` },
    { label: 'Aligned stride', tex: String.raw`\text{stride} = \lceil W B_{px} / A \rceil \, A` },
    { label: 'Pixel address', tex: String.raw`\text{addr} = \text{base} + y\,\text{stride} + x\,B_{px}` },
    { label: 'Buffer size', tex: String.raw`S = \text{stride}\cdot H` },
    { label: 'Packed bytes per pixel', tex: String.raw`B_{px} = N_\text{bits}\cdot C / 8` },
  ],
  workedExamples: [
    {
      title: 'Stride and buffer size with 64-byte alignment',
      problem: String.raw`A 1278 × 960 Mono12 (16-bit container) image is allocated with 64-byte row alignment. Compute stride, padding and buffer size.`,
      solution: String.raw`Row data: $1278 × 2 = 2556$ B.
$2556 / 64 = 39.94$, rounded up to 40, so stride $= 40 × 64 = 2560$ B.
Padding: $2560 - 2556 = 4$ B per row.
Buffer: $2560 × 960 = 2\,457\,600$ B, versus $2\,453\,760$ B unpadded (+3840 B, 0.16 %).`,
    },
    {
      title: 'Decoding two Mono12p pixels',
      problem: String.raw`A Mono12p stream contains bytes \`0xB8 0x4B 0x2A\`. Decode both pixels. Then decode the same bytes as legacy Mono12Packed.`,
      solution: String.raw`**PFNC Mono12p (LSB-first):**
P0 = b0 | (b1 & 0x0F) << 8 = 0xB8 | 0xB00 = 0xBB8 = **3000**
P1 = (b1 >> 4) | (b2 << 4) = 0x4 | 0x2A0 = 0x2A4 = **676**

**Legacy Mono12Packed:**
P0 = (b0 << 4) | (b1 & 0x0F) = 0xB80 | 0xB = 0xB8B = **2955**
P1 = (b2 << 4) | (b1 >> 4) = 0x2A0 | 0x4 = 0x2A4 = **676**

The same bytes give a different P0, which demonstrates why the layout must be known.`,
    },
  ],
  revisionQuestions: [
    { q: 'What is stride and why can it differ from width × bytes-per-pixel?', a: 'Stride is the byte distance between row starts. It can exceed W·Bpx due to alignment padding required by SIMD, DMA, GPU or file format (BMP 4-byte rule), or because the image is a sub-view (ROI) of a larger buffer.' },
    { q: 'What visual symptom indicates a stride mismatch?', a: 'A sheared/slanted image with rows progressively offset, often with a diagonal seam.' },
    { q: 'Why does a 16-bit PNG written from an x86 buffer look like noise if bytes are copied directly?', a: 'PNG stores 16-bit samples big-endian while x86 is little-endian, so the high and low bytes are swapped.' },
    { q: 'Compare PFNC Mono12p and MIPI RAW12 for the same two pixels.', a: 'Both use 3 bytes. PFNC packs LSB-first (P0 low byte, then nibbles shared, then P1 high byte). MIPI puts both pixels\' 8 MSBs in bytes 0–1 and their 4 LSBs together in byte 2.' },
    { q: 'What is chunk data used for?', a: 'Attaching per-frame metadata (timestamp, exposure, frame counter, etc.) to the image payload so it is unambiguously bound to that frame.' },
    { q: 'What is the difference between valid bits and allocated bits?', a: 'Valid bits carry information (e.g. 12); allocated bits are storage used per sample (e.g. 16 in an unpacked container).' },
  ],
  exercises: [
    {
      title: 'Inspect real memory',
      task: String.raw`In the Memory Inspector, select Packed RAW12, set row padding to 4-byte alignment for a 5-pixel-wide image and determine stride and wasted bytes. Then verify your hand calculation.`,
      hint: String.raw`5 pixels × 1.5 B = 7.5 B. This needs care: most formats require an even pixel count per row or pad up to whole bytes first (8 B), then align to 4 (8 B).`,
    },
    {
      title: 'Write an unpacker and test it',
      task: String.raw`Implement Mono10p → uint16 in your language of choice. Generate test bytes from a known ramp 0..1023, pack them, unpack, and assert equality.`,
    },
  ],
  quiz: [
    { q: 'Image origin (0,0) in OpenCV is…', options: ['Bottom-left', 'Top-left', 'Centre', 'Top-right'], answer: 1, explanation: 'Row 0 is the top row; column 0 the left column.' },
    { q: 'BMP stride for an RGB24 image 101 px wide?', options: ['303', '304', '306', '320'], answer: 1, explanation: '303 rounded up to a multiple of 4 = 304.' },
    { q: 'Value 0x0BB8 stored little-endian appears in memory as…', options: ['0B B8', 'B8 0B', 'BB 08', '08 BB'], answer: 1, explanation: 'The least significant byte comes first.' },
    { q: 'Mono10p stores 4 pixels in…', options: ['4 bytes', '5 bytes', '6 bytes', '8 bytes'], answer: 1, explanation: '40 bits = 5 bytes.' },
    { q: 'Which format is NOT self-describing?', options: ['PNG', 'TIFF', 'Raw .bin dump', 'BMP'], answer: 2, explanation: 'A raw dump has no header.' },
    { q: 'Total buffer size with stride 2560 and 960 rows?', options: ['2 453 760', '2 457 600', '1 228 800', '2 560 960'], answer: 1, explanation: '2560 × 960 = 2 457 600 B.' },
    { q: 'Zero-copy acquisition risk:', options: ['Higher bandwidth', 'Buffer re-queued while still in use', 'Endianness swap', 'More padding'], answer: 1, explanation: 'Ownership must be respected so the driver does not overwrite data being processed.' },
  ],
  flashcards: [
    { front: 'Stride', back: 'Bytes between the starts of consecutive rows (≥ W·Bpx).' },
    { front: 'Padding', back: 'Unused bytes at row end to satisfy alignment.' },
    { front: 'Little-endian', back: 'Least significant byte at the lowest address.' },
    { front: 'PFNC Mono12p', back: '2 px → 3 B, LSB-first: P0[7:0] | P1[3:0]P0[11:8] | P1[11:4].' },
    { front: 'Legacy Mono12Packed', back: '2 px → 3 B: P0[11:4] | P1[3:0]P0[3:0] | P1[11:4].' },
    { front: 'MIPI RAW10', back: '4 px → 5 B: four MSB bytes + one byte of 2-bit LSBs.' },
    { front: 'Sheared image', back: 'Symptom of stride mismatch.' },
    { front: 'Chunk data', back: 'Per-frame metadata appended to the image payload.' },
    { front: 'Pixel address', back: 'base + y·stride + x·Bpx' },
    { front: 'Valid vs allocated bits', back: 'Information bits vs storage bits per sample (12 vs 16 for Mono12).' },
  ],
  glossary: [
    { term: 'Stride', definition: 'Number of bytes from one row start to the next; also called pitch or step.' },
    { term: 'Pixel buffer', definition: 'Memory region holding the pixel data of an image, with an associated descriptor.' },
    { term: 'Endianness', definition: 'Byte ordering of multi-byte values in memory.' },
    { term: 'Bit packing', definition: 'Storing samples back-to-back at bit granularity without unused bits.' },
    { term: 'LSB-aligned', definition: 'Valid bits occupy the low end of a larger container.' },
    { term: 'MSB-aligned', definition: 'Valid bits occupy the high end of a larger container; low bits are zero.' },
    { term: 'Chunk data', definition: 'GenICam mechanism to transmit tagged metadata with each image.' },
    { term: 'DMA buffer', definition: 'Host memory written directly by a peripheral without CPU copying.' },
  ],
  references: [
    { title: 'GenICam PFNC 2.4 (pixel format bit layouts)', url: 'https://www.emva.org/wp-content/uploads/GenICam_PFNC_2_4.pdf', kind: 'standard' },
    { title: 'GenICam GenTL standard', url: 'https://www.emva.org/standards-technology/genicam/genicam-downloads/', kind: 'standard' },
    { title: 'OpenCV cv::Mat (step / stride)', url: 'https://docs.opencv.org/4.x/d3/d63/classcv_1_1Mat.html', kind: 'documentation' },
    { title: 'Linux kernel V4L2 docs: packed Bayer formats (MIPI RAW10/12 layouts)', url: 'https://docs.kernel.org/userspace-api/media/v4l/pixfmt-srggb10p.html', kind: 'documentation' },
    { title: 'Microsoft: BITMAPINFOHEADER and DIB stride', url: 'https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-bitmapinfoheader', kind: 'documentation' },
    { title: 'W3C PNG Specification (byte order)', url: 'https://www.w3.org/TR/png-3/', kind: 'standard' },
  ],
};

export default chapter;
