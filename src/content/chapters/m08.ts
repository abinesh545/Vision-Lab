import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm08',
  module: 8,
  title: 'Colour Filter Arrays and Bayer Image Formation',
  description:
    'How a colour sensor sees colour with one filtered measurement per photosite: CFA physics, RGGB/BGGR/GBRG/GRBG, BayerRG8–16, packing, and what demosaicing has to reconstruct.',
  domain: 'Colour & Image Data',
  difficulty: 'Foundational',
  readingMinutes: 35,
  prerequisites: ['m06', 'm07'],
  related: ['m09', 'm10', 'm11', 'm12'],
  calculators: ['raw-size', 'packed-unpacked', 'mp-mb'],
  simulators: ['bayer', 'memory'],
  summary: String.raw`Silicon photodiodes are **colour-blind**: they count electrons, not wavelengths. A colour camera places a mosaic of tiny **colour filters** (the colour filter array, CFA) over the photodiodes, so that **each photosite measures only one band**: red, green **or** blue. The most common mosaic is the **Bayer pattern**, a repeating 2 × 2 tile with two greens, one red and one blue.

The camera's RAW output (e.g. **BayerRG12**) is therefore a single-channel image: one integer per pixel, whose colour meaning depends on its position. Full RGB at every pixel only exists **after demosaicing**, which estimates the two missing colours from neighbours (Module 9).`,
  sections: [
    {
      id: 'mono-vs-colour',
      title: 'Native monochrome vs colour sensors',
      body: String.raw`A **native monochrome** sensor has no CFA. Every photosite receives the full spectrum (subject to the sensor's QE curve and any optical filter) and reports a luminance-like value. A **colour** sensor is usually the **same silicon die** with a CFA deposited on top.

| Property | Native mono | Bayer colour |
|---|---|---|
| Light per pixel | All wavelengths the silicon responds to | Only one band (~⅓ of visible) |
| Sensitivity | Higher (no filter losses) | Lower |
| Spatial resolution of luminance | Full pixel grid | Reduced and interpolated |
| NIR use | Possible (no IR-cut filter, often NIR-enhanced) | Usually an IR-cut filter is fitted |
| Typical use | Metrology, OCR, barcode, defect detection, NIR | Colour sorting, colour verification, human-viewed images |

> [!VERIFIED]
> The Baumer VCXU.2-57**C** uses the colour version of the Sony IMX548; the VCXU.2-57**M** is the monochrome variant of the same series (Baumer product pages and datasheets).`,
    },
    {
      id: 'cfa-physics',
      title: 'Physical positioning of the CFA',
      body: String.raw`The colour filters are thin layers of **pigmented or dye-doped photoresist**, patterned lithographically **directly on the sensor wafer**. Each filter is exactly one pixel in size and aligned with its photodiode.

From the light side:

1. **Microlens** (one per pixel)
2. **Colour filter** (R, G or B)
3. Planarisation layer
4. (FSI sensors: metal wiring)
5. **Photodiode** in silicon

The filters are not perfect bandpass filters. Their transmission curves **overlap**: green leaks some blue and red, and all three dyes typically transmit **near-infrared**. That is why colour cameras use an **IR-cut filter** (often in the camera's front glass or the lens mount), otherwise colours shift strongly under halogen or sunlight.

> [!PRINCIPLE]
> Because the filter sits **inside** the sensor stack, colour separation happens **optically, before** the photoelectric conversion. Downstream electronics (ADC, interface, driver) see only numbers. Nothing in the electrical signal tells them which colour a value represents. That knowledge is carried by the **pixel format name** (e.g. BayerRG) and the pixel's **coordinates**.`,
    },
    {
      id: 'patterns',
      title: 'RGGB, BGGR, GBRG and GRBG',
      body: String.raw`The four Bayer variants are the **same checkerboard**, named after the 2 × 2 tile starting at the **top-left pixel (0, 0)**, read row by row:

| Name | Row 0 | Row 1 | PFNC base name |
|---|---|---|---|
| **RGGB** | R G | G B | BayerRG |
| **BGGR** | B G | G R | BayerBG |
| **GBRG** | G B | R G | BayerGB |
| **GRBG** | G R | B G | BayerGR |

For pattern RGGB, the colour of pixel $(x, y)$ is:

$$\text{colour}(x,y) = \begin{cases} R & x \text{ even},\ y \text{ even} \\ B & x \text{ odd},\ y \text{ odd} \\ G & \text{otherwise} \end{cases}$$

**Why the name changes on the same sensor:**

- **ROI offset:** starting the readout window at an **odd** \`OffsetX\` turns RGGB into GRBG; an odd \`OffsetY\` turns it into GBRG; both odd turn it into BGGR.
- **Mirroring:** \`ReverseX\` on RGGB (even width) gives GRBG; \`ReverseY\` gives GBRG.

Many cameras restrict offsets to even values, or update the reported \`PixelFormat\` automatically. Always read the pattern from the camera rather than assuming it.

> [!TROUBLESHOOT]
> **Image has a magenta/green or blue/orange cast, or a fine "zipper" checkerboard on edges.** The demosaicer is using the wrong Bayer phase. Swapping R↔B (RGGB vs BGGR) gives a blue/orange swap. Swapping G↔R/B (RGGB vs GRBG) gives strong magenta/green artefacts. Check \`PixelFormat\`, \`OffsetX/Y\`, \`ReverseX/Y\` and the conversion flag in your code. OpenCV's legacy codes are named after the **second row, second and third columns** of the pattern, so RGGB data needs \`COLOR_BayerBG2BGR\`. Recent OpenCV 4.x releases add unambiguous aliases such as \`COLOR_BayerRGGB2BGR\`. Check your version's documentation.`,
    },
    {
      id: 'why-green',
      title: 'Why there are twice as many green samples',
      body: String.raw`Bryce Bayer (Eastman Kodak, US patent 3,971,065, 1976) assigned half the sites to green because:

1. **Human luminance perception peaks in green.** The photopic luminosity function $V(\lambda)$ peaks at 555 nm. In Rec. 709 luma, green contributes about 71.5 % (vs 21.3 % R, 7.2 % B). Sampling green densely preserves perceived sharpness.
2. **Green forms a quincunx (checkerboard) lattice.** It has twice the sampling density of R or B and can be interpolated more accurately. The R and B planes then use the better-sampled green as a guide (colour-difference interpolation).
3. **Silicon QE and typical illuminants** make green the channel with the best SNR in most scenes.

| Channel | Fraction of sites | Effective sampling pitch |
|---|---|---|
| G | 50 % | $\sqrt2\,p$ (diagonal lattice) |
| R | 25 % | $2p$ |
| B | 25 % | $2p$ |`,
    },
    {
      id: 'one-measurement',
      title: 'One colour-filtered measurement per photosite',
      body: String.raw`> [!MISCONCEPTION]
> "A 5 MP colour camera captures 5 million RGB pixels = 15 million colour values." **It does not.** It captures **5 million single values**: about 2.5 M green, 1.25 M red and 1.25 M blue measurements. The other 10 million values in the final RGB image are **estimated** by demosaicing.

**Example 4 × 4 RGGB mosaic** (12-bit values, a scene that is pure orange on the left and grey on the right):

| | x=0 | x=1 | x=2 | x=3 |
|---|---|---|---|---|
| **y=0** | R 3600 | G 1800 | R 2000 | G 2000 |
| **y=1** | G 1820 | B 300 | G 2010 | B 1990 |
| **y=2** | R 3580 | G 1790 | R 2005 | G 1995 |
| **y=3** | G 1810 | B 310 | G 2000 | B 2000 |

Pixel (1, 1) reports **300**. That number is the blue-filtered response only. To display that pixel, demosaicing must estimate its R (≈ average of the four diagonal R neighbours) and G (≈ average of the four edge G neighbours). At colour edges, such as the transition between x = 1 and x = 2, these estimates are wrong, producing **colour fringing** and **zipper** artefacts.

Open the **Bayer simulator** to click individual photosites and see their decimal, binary and hexadecimal values.`,
    },
    {
      id: 'raw-bayer',
      title: 'RAW Bayer representation and BayerRG8 / 10 / 12 / 16',
      body: String.raw`A RAW Bayer frame is stored exactly like a monochrome frame: a 2D array of one integer per pixel. Only the **format name** distinguishes it.

| PFNC format | Valid bits | Container | Bytes / pixel | 1000 × 1000 frame |
|---|---|---|---|---|
| BayerRG8 | 8 | 8 bit | 1 | 1.000 MB |
| BayerRG10 | 10 | 16 bit, LSB-aligned | 2 | 2.000 MB |
| BayerRG10p | 10 | packed bit stream | 1.25 | 1.250 MB |
| BayerRG12 | 12 | 16 bit, LSB-aligned | 2 | 2.000 MB |
| BayerRG12p | 12 | packed bit stream | 1.5 | 1.500 MB |
| BayerRG16 | 16 (or fewer, MSB-aligned) | 16 bit | 2 | 2.000 MB |

(MB = 10⁶ bytes; payload only, no row padding, no chunk or metadata.)

**Packed vs unpacked.**

- **Unpacked** (BayerRG10, BayerRG12): each value occupies a 16-bit little-endian word with the unused upper bits zero. This is easy to process (\`uint16_t*\`), but wastes 37.5 % (10-bit) or 25 % (12-bit) of the bandwidth.
- **Packed** (BayerRG10p, BayerRG12p, or the legacy GigE Vision "Packed" variants and MIPI RAW10/RAW12): the bits are concatenated with no padding. This saves bandwidth and storage, but software must unpack before processing. **The packing layouts differ between standards** (see Module 7 and the Memory inspector).

> [!VERIFIED]
> The VCXU.2-57C offers BayerRG8, BayerRG10, BayerRG12 and BayerRG12 Packed, plus on-camera debayered RGB8/BGR8 and Mono8/10/12 outputs (Baumer datasheet). The colour pattern is **RG** (RGGB at the default origin).

**Why stream RAW Bayer instead of RGB?** BayerRG8 is **1 byte/pixel**, whereas RGB8 is **3 bytes/pixel**. Streaming RAW and demosaicing on the host triples the achievable frame rate on a bandwidth-limited link (USB3, GigE). The host also gets to choose the demosaicing algorithm and keeps access to the unprocessed data.`,
    },
    {
      id: 'bayer-adc',
      title: 'Relationship between the Bayer filter and the ADC',
      body: String.raw`The chain for one photosite is identical to a mono sensor: photons → electrons → voltage → **ADC** → code. The ADC converts every column with the **same** transfer function, regardless of colour. Consequences:

- **Different channel sensitivities show up as different codes.** Under a white (e.g. 5000 K) light, green pixels typically read higher than red and blue. White balance (Module 9) multiplies R and B by gains to equalise them, ideally applied as **analog per-channel gain** in the sensor if available, otherwise digitally.
- **Saturation per channel.** Green usually saturates first. If G saturates while R and B do not, highlights turn **magenta** after white balance. Expose for the brightest channel.
- **Bit depth applies per sample.** BayerRG12 gives 12 bits per site, not per RGB triplet.
- **Black level** is subtracted per site (sometimes per channel) before white balance. Otherwise WB gains also scale the offset and tint the shadows.`,
    },
    {
      id: 'before-after',
      title: 'Before and after demosaicing',
      body: String.raw`| | RAW Bayer | After demosaicing (RGB) |
|---|---|---|
| Channels per pixel | 1 | 3 |
| Data size (8-bit) | $W \cdot H$ bytes | $3\,W H$ bytes |
| Values measured | 100 % | 33 % (others interpolated) |
| Appearance if displayed directly as grey | Fine checkerboard "screen door" texture; coloured regions show a regular pattern | Natural colour image |
| Suitable for | Archiving, custom ISP, photometric work per channel | Display, colour analysis, standard CV |

**Getting a grey image from a colour camera.** Options, in decreasing quality:

1. Demosaic → compute luma $Y = 0.299R + 0.587G + 0.114B$ (or Rec. 709 weights). Full resolution, but interpolated.
2. Use the camera's **Mono8 / Mono12** output from a colour sensor. This is computed in the camera's FPGA from the Bayer data (by demosaicing or a 2×2 combination). It is **not** equivalent to a native monochrome sensor.
3. Treat the raw Bayer data as grey (only valid under narrow-band light where all channels respond equally, which is rare).
4. Use only the green sites or 2×2 binned "super-pixels" (half resolution, no interpolation).

> [!MISCONCEPTION]
> "Selecting Mono8 on a colour camera turns it into a monochrome camera." The colour filters are physically still there. Sensitivity, spatial resolution and NIR response remain those of the colour sensor. For metrology or NIR, buy the mono model.`,
    },
    {
      id: 'other-cfas',
      title: 'Beyond Bayer: other CFAs and limitations',
      body: String.raw`- **RGBW / RGB-IR:** some pixels unfiltered (W) or NIR-only. Higher sensitivity, or simultaneous visible + IR (e.g. in-cabin automotive sensors).
- **Quad Bayer (tetracell / 2×2 OCL):** each colour covers a 2×2 group. Remosaic to Bayer for full resolution, or bin for low light.
- **Polarisation sensors** (e.g. Sony Polarsens) apply a similar mosaic idea with micro-polarisers at 0/45/90/135°, optionally combined with a Bayer CFA.
- **3-CCD / prism cameras:** a dichroic prism splits light onto three sensors, giving full RGB per pixel (used in high-end colour measurement).
- **Multispectral mosaic sensors:** 3×3, 4×4 or 5×5 narrow-band filter mosaics.

**Limitations of Bayer:** aliasing / moiré on fine periodic patterns (optical low-pass filters are often omitted in machine vision for sharpness); colour fringing at edges; lower sensitivity; metamerism (filter curves differ from the human eye's, so colour accuracy needs a colour correction matrix).`,
    },
    {
      id: 'bayer-industrial',
      title: 'Selection, troubleshooting and industrial use',
      body: String.raw`**Choose colour when** the decision really depends on hue: wire colour sequence, LED colour, food ripeness, label verification, colour sorting. **Choose mono plus coloured illumination when** colour only provides contrast (e.g. red light to make red print disappear or stand out). This often gives better contrast and resolution than a colour camera.

**Configuration checklist:**

1. Pixel format: BayerRG8 for bandwidth, BayerRG12(p) for HDR or precise WB.
2. Confirm the pattern after any ROI, flip or binning setting.
3. Set white balance against a neutral grey target under the production light.
4. Disable in-camera colour processing if the host ISP will do it (avoid double processing).

> [!TROUBLESHOOT]
> **Checkerboard texture on a grey image.** Bayer data is being displayed or processed as mono. Apply demosaicing or select a debayered output format.
>
> **Correct colours but half-resolution blockiness.** A "super-pixel" (2×2 binning) demosaic is in use; switch to bilinear or edge-aware.
>
> **Colour cast changes with ROI.** Odd ROI offsets shift the Bayer phase, but the software kept the old pattern.`,
    },
  ],
  keyFormulas: [
    { label: 'RGGB colour at (x, y)', tex: String.raw`R: (x,y)\ \text{even,even};\ B: \text{odd,odd};\ G: \text{otherwise}` },
    { label: 'Sample counts', tex: String.raw`N_G = \tfrac{N}{2},\ N_R = N_B = \tfrac{N}{4}` },
    { label: 'RAW frame size', tex: String.raw`S = W \cdot H \cdot \frac{b_{container}}{8}` },
    { label: 'Packed RAW size', tex: String.raw`S_{packed} = \frac{W \cdot H \cdot b}{8}` },
    { label: 'Luma (BT.601)', tex: String.raw`Y = 0.299R + 0.587G + 0.114B` },
  ],
  workedExamples: [
    {
      title: 'Sample counts for the VCXU.2-57C',
      problem: String.raw`How many R, G and B measurements does one 2464 × 2048 BayerRG frame contain, and how large is it in BayerRG8, BayerRG12 (unpacked) and BayerRG12p?`,
      solution: String.raw`1. Total $N = 2464 \times 2048 = 5\,046\,272$ px.
2. G: $N/2 = 2\,523\,136$; R and B: $N/4 = 1\,261\,568$ each.
3. BayerRG8: 5 046 272 B = 5.046 MB (4.81 MiB).
4. BayerRG12 (16-bit container): 10 092 544 B = 10.09 MB.
5. BayerRG12p: $5\,046\,272 \times 1.5 = 7\,569\,408$ B = 7.57 MB.`,
    },
    {
      title: 'Bayer phase after an ROI offset',
      problem: String.raw`A sensor's full frame is RGGB. You set OffsetX = 101, OffsetY = 50. Which pattern does the ROI start with?`,
      solution: String.raw`OffsetX is odd, so the first column is a G/B column: row 0 becomes G R and row 1 becomes B G. OffsetY is even, so the rows are not swapped. The pattern is **GRBG** (PFNC BayerGR).`,
    },
    {
      title: 'Bilinear estimate of a missing value',
      problem: String.raw`In the 4 × 4 mosaic of the "one measurement" section, estimate R and G at pixel (1, 1) (blue site, value 300) by bilinear interpolation.`,
      solution: String.raw`1. R at (1, 1) = mean of the diagonal R sites (0,0), (2,0), (0,2), (2,2): $(3600 + 2000 + 3580 + 2005)/4 = 2796.25$.
2. G at (1, 1) = mean of (1,0), (0,1), (2,1), (1,2): $(1800 + 1820 + 2010 + 1790)/4 = 1855$.
3. The resulting RGB (2796, 1855, 300) mixes the orange left and grey right regions: a typical edge artefact.`,
    },
  ],
  revisionQuestions: [
    { q: 'What does one photosite of a Bayer sensor measure?', a: 'The charge produced by light passing one colour filter: a single scalar value for one band.' },
    { q: 'Why does BayerRG8 need a third of the bandwidth of RGB8?', a: 'It carries one byte per pixel instead of three; the missing two colours are interpolated later.' },
    { q: 'Name the four Bayer phases and what defines the name.', a: 'RGGB, BGGR, GBRG, GRBG, named by the 2×2 tile at pixel (0,0) read row-wise.' },
    { q: 'Why does a colour camera usually need an IR-cut filter?', a: 'Dye filters all transmit NIR, which adds to every channel and distorts colours.' },
    { q: 'How does a colour camera produce Mono8 output?', a: 'Its FPGA/ISP computes a luminance value from the Bayer data (demosaic + weighted sum, or 2×2 combination). The sensor is still filtered.' },
    { q: 'What is the difference between BayerRG12 and BayerRG12p?', a: 'BayerRG12 stores each value in a 16-bit word (2 B/px). BayerRG12p packs two values into 3 bytes (1.5 B/px).' },
  ],
  exercises: [
    {
      title: 'Identify the Bayer phase from data',
      task: 'Using the Bayer simulator (or a real raw frame of a red object), compute the mean of each of the four 2×2 phase positions over a red region. Determine which position is R and name the pattern.',
      hint: 'The phase with the highest mean over a saturated red patch is R; the diagonal opposite is B.',
    },
    {
      title: 'Colour vs mono decision',
      task: 'For three applications from your plant (e.g. connector pin presence, cable colour order, label print quality), decide between a mono camera with coloured light and a colour camera. Justify with sensitivity, resolution and required colour discrimination.',
    },
  ],
  quiz: [
    { q: 'In an RGGB mosaic the pixel at (x odd, y odd) is:', options: ['Red', 'Green', 'Blue', 'White'], answer: 2, explanation: 'The bottom-right of the 2×2 tile is blue.' },
    { q: 'Fraction of green sites in a Bayer CFA:', options: ['25 %', '33 %', '50 %', '66 %'], answer: 2, explanation: 'Two of four sites are green.' },
    { q: 'A 1000 × 1000 BayerRG12p frame is:', options: ['1 MB', '1.5 MB', '2 MB', '3 MB'], answer: 1, explanation: '10⁶ × 12 bits / 8 = 1.5 × 10⁶ B.' },
    { q: 'Shifting the ROI by one column on an RGGB sensor yields:', options: ['BGGR', 'GRBG', 'GBRG', 'RGGB'], answer: 1, explanation: 'Row 0 becomes G R, row 1 becomes B G.' },
    { q: 'Where is the CFA physically located?', options: ['In the lens', 'In the camera front glass', 'On the sensor, between microlens and photodiode', 'In the FPGA'], answer: 2, explanation: 'It is patterned directly onto the sensor wafer.' },
    { q: 'A grey image with a fine checkerboard pattern usually means:', options: ['Lens defect', 'Bayer data not demosaiced', 'Rolling shutter', 'JPEG artefact'], answer: 1, explanation: 'Raw Bayer values are displayed as greyscale.' },
    { q: 'Why stream BayerRG8 rather than RGB8 over USB3?', options: ['Better colour', 'One third of the bandwidth', 'Lower latency in the sensor', 'Required by USB3 Vision'], answer: 1, explanation: '1 byte vs 3 bytes per pixel.' },
  ],
  flashcards: [
    { front: 'CFA', back: 'Colour filter array: per-pixel R/G/B filters on the sensor' },
    { front: 'Bayer tile name', back: 'Pattern of the 2×2 tile at (0,0), read row by row' },
    { front: 'Why 2× green?', back: 'Eye luminance sensitivity peaks in green; denser sampling preserves sharpness' },
    { front: 'BayerRG8 size', back: '1 byte per pixel' },
    { front: 'BayerRG12 vs BayerRG12p', back: '2 B/px (16-bit LSB-aligned) vs 1.5 B/px (packed)' },
    { front: 'Odd OffsetX on RGGB', back: 'Becomes GRBG' },
    { front: 'Colour camera Mono8', back: 'Computed luminance; filters still present, not a native mono' },
    { front: 'IR-cut filter', back: 'Blocks NIR that all colour dyes pass, preserving colour fidelity' },
    { front: 'Bayer patent', back: 'Bryce Bayer, Eastman Kodak, US 3,971,065 (1976)' },
  ],
  glossary: [
    { term: 'Bayer pattern', definition: '2×2 repeating CFA with two green, one red and one blue filter.' },
    { term: 'Photosite', definition: 'A single light-sensitive element (pixel) of the sensor.' },
    { term: 'Demosaicing', definition: 'Interpolating the missing colour values at each photosite to form a full RGB image.' },
    { term: 'Bayer phase', definition: 'Which of the four patterns (RGGB, BGGR, GBRG, GRBG) applies at the image origin.' },
    { term: 'Packed format', definition: 'Pixel format whose values are concatenated bitwise without padding.' },
    { term: 'Unpacked format', definition: 'Pixel format storing each value in a whole-byte container with unused bits zero.' },
    { term: 'Zipper artefact', definition: 'Alternating on/off pattern along edges caused by poor demosaicing.' },
    { term: 'Moiré', definition: 'Low-frequency false pattern from aliasing of fine periodic detail; worse in colour on Bayer sensors.' },
    { term: 'IR-cut filter', definition: 'Optical filter blocking wavelengths above about 650–700 nm.' },
  ],
  references: [
    { title: 'GenICam PFNC 2.4 — Pixel Format Naming Convention', url: 'https://www.emva.org/wp-content/uploads/GenICam_PFNC_2_4.pdf', kind: 'standard' },
    { title: 'B. E. Bayer, "Color imaging array", US Patent 3,971,065 (1976)', url: 'https://patents.google.com/patent/US3971065A/en', kind: 'reference' },
    { title: 'Basler documentation — Pixel Format', url: 'https://docs.baslerweb.com/pixel-format', kind: 'documentation' },
    { title: 'Baumer VCXU.2-57C datasheet', url: 'https://media.baumer.com/Baumer_VCXU.2-57C_EN_20250722_DS.pdf', kind: 'datasheet' },
    { title: 'OpenCV — Color conversions (Bayer → RGB)', url: 'https://docs.opencv.org/4.x/de/d25/imgproc_color_conversions.html', kind: 'documentation' },
    { title: 'R. Ramanath et al., "Demosaicking methods for Bayer color arrays", J. Electronic Imaging 11(3), 2002', url: 'https://doi.org/10.1117/1.1484495', kind: 'article' },
  ],
};

export default chapter;
