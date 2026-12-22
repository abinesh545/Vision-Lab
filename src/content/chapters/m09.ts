import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm09',
  module: 9,
  title: 'Image Signal Processor and Demosaicing',
  description:
    'How a RAW Bayer mosaic becomes a usable RGB or grayscale image: black level, defect correction, white balance, demosaicing, colour correction, gamma, noise reduction and sharpening, and where each stage runs.',
  domain: 'Colour & Image Data',
  difficulty: 'Intermediate',
  readingMinutes: 40,
  prerequisites: ['m06', 'm07', 'm08'],
  related: ['m10', 'm11', 'm12', 'm17', 'm24'],
  calculators: ['raw-size', 'packed-unpacked', 'bandwidth'],
  simulators: ['bayer', 'sensor', 'playground'],
  summary: String.raw`A colour machine-vision sensor delivers one measured value per photosite, each filtered through a red, green or blue dye. That data, called the **RAW Bayer mosaic**, is not yet an RGB image. The **Image Signal Processor (ISP)** is a chain of numerical stages that turns it into one. The chain subtracts the dark offset, repairs defective pixels, corrects lens shading, balances the channel gains, interpolates the two missing colours at every photosite (**demosaicing**), maps camera colour to a standard colour space, applies a tone curve, and optionally denoises and sharpens.

Each stage changes the numbers you later measure. For colour fidelity you want the full chain, but for **metrology** you often want as little of it as possible. Demosaicing interpolation, sharpening and gamma all move edges and change intensity linearity. Knowing which stages run in the camera (FPGA/ISP) and which run on the host is essential for reproducible inspection.`,
  sections: [
    {
      id: 'why-isp',
      title: 'Why an ISP exists',
      body: String.raw`**What is it?** An ISP is a fixed sequence of per-pixel and neighbourhood operations applied to RAW sensor data to produce a display- or analysis-ready image.

**Why is it needed?** The sensor output is not a faithful picture for four reasons:

1. **Offsets.** Each pixel adds a dark offset (black level) plus dark current, so "zero light" is not code 0.
2. **Imperfections.** There are hot or dead pixels, row and column fixed-pattern noise, and lens shading (vignetting plus pixel-angle response).
3. **Incomplete colour sampling.** Behind a colour filter array, each photosite has measured only one of R, G or B.
4. **Non-standard colour response.** The camera's spectral sensitivities are not the CIE colour-matching functions, so raw "R" is not sRGB red.

**Input representation:** an integer 2-D array, typically 8–16 valid bits per sample, in a CFA pattern (RGGB, BGGR, GBRG or GRBG).
**Output representation:** 3-channel RGB (or YCbCr, or grayscale), usually 8 or 16 bits per channel, often gamma-encoded.

> [!PRINCIPLE]
> Every ISP stage is a mathematical transform. Linear stages (black level, gains, CCM) keep intensities proportional to photon count. Non-linear stages (gamma, tone mapping, sharpening, adaptive denoising) do not. Photometric and metrology algorithms should run on linear data.`,
    },
    {
      id: 'isp-pipeline',
      title: 'The ISP pipeline, stage by stage',
      body: String.raw`The order below is the typical and physically motivated one. Vendors differ, so check the camera's feature tree (GenICam SFNC features such as \`BlackLevel\`, \`BalanceRatio\`, \`Gamma\`, \`ColorTransformationValue\`).

| # | Stage | Domain | Linear? | Why it sits here |
|---|---|---|---|---|
| 1 | Black-level subtraction | RAW mosaic | Yes (offset) | All later gains must act on signal, not offset |
| 2 | Defective pixel correction | RAW mosaic | Local | Must happen before interpolation spreads the defect |
| 3 | Lens shading correction | RAW mosaic | Yes (per-pixel gain) | Gains differ per CFA channel |
| 4 | White balance | RAW mosaic | Yes (per-channel gain) | Demosaicing works better on balanced channels |
| 5 | Demosaicing | RAW → RGB | Interpolation | Produces 3 values per pixel |
| 6 | Colour correction matrix | RGB | Yes (3×3) | Maps camera RGB to a standard space |
| 7 | Noise reduction | RGB or YCbCr | Usually no | Often done on chroma separately |
| 8 | Gamma / tone curve | RGB | No | Perceptual encoding for display and 8-bit storage |
| 9 | Sharpening | Luma | No | Restores perceived detail after smoothing |
| 10 | Colour space conversion / output formatting | RGB → YCbCr / Mono | Linear (matrix) | Feeds the transport format |

\`\`\`
Sensor ─► [Black level] ─► [Defect corr.] ─► [Shading] ─► [WB gains]
      ─► [Demosaic] ─► [CCM] ─► [Denoise] ─► [Gamma] ─► [Sharpen] ─► [Format/pack] ─► Interface
\`\`\`

> [!MODEL]
> This is a simplified reference pipeline. Real ISPs add auto-exposure/auto-white-balance statistics collection, tone mapping, HDR merging, false-colour suppression, and they may fuse stages (for example, joint demosaic + denoise).`,
    },
    {
      id: 'black-level',
      title: 'Black-level correction',
      body: String.raw`**Physical cause.** The ADC input is biased slightly above zero so that negative noise excursions are not clipped. In addition, dark current adds thermally generated electrons. The output for zero light is therefore a positive **pedestal**, for example ~64 DN at 10-bit or ~256 DN at 12-bit.

Correction subtracts the pedestal, clamps at zero and optionally rescales to restore full range:

$$
I' = \max\left(0,\ I - B\right)\cdot \frac{2^{N}-1}{(2^{N}-1) - B}
$$

where $B$ is the black level (DN) and $N$ the bit depth. Many sensors measure $B$ continuously from **optically black (masked) rows/columns** at the array edge.

> [!MISCONCEPTION]
> "Black level is just brightness." It is not. If you remove black level, ratios such as white-balance gains and reflectance measurements become correct. If you leave it in, every ratio is biased toward 1.

> [!TROUBLESHOOT]
> Dark images that look grey or noisy, or colour casts in shadows, usually mean a black level that is wrong or applied twice (once in the camera, once in host software).`,
    },
    {
      id: 'defect-correction',
      title: 'Defective pixel correction',
      body: String.raw`Sensors ship with a small number of **hot pixels** (high dark current), **dead pixels** (no response) and **stuck pixels**. Two strategies exist:

- **Static correction.** The factory or a user calibration stores a defect map in camera flash. The FPGA replaces each listed pixel with the median or mean of its **same-colour** neighbours. In a Bayer mosaic those neighbours are 2 pixels away, not 1.
- **Dynamic correction.** Each pixel is compared with its same-colour neighbourhood. If it deviates by more than a threshold, it is replaced. This is risky for metrology: a genuine single-pixel feature (a small bright particle) can be erased.

> [!WARNING]
> In defect detection (scratches, particles) dynamic defect correction can remove the very defect you are inspecting. Prefer a static map, and verify with a known target.`,
    },
    {
      id: 'lens-shading',
      title: 'Lens shading correction',
      body: String.raw`Image corners receive less light. The causes are the $\cos^4\theta$ falloff, mechanical vignetting by the lens barrel, and the reduced acceptance of microlenses at high chief-ray angles. Because the falloff can differ per colour channel (colour shading), the correction is a **per-pixel, per-channel gain map**:

$$ I'(x,y) = I(x,y)\cdot G_c(x,y) $$

The map is calibrated by imaging a uniform diffuse target (flat-field) at the working aperture and focus. Flat-field correction (FFC) in machine-vision cameras also cancels pixel response non-uniformity (PRNU) and illumination non-uniformity.

> [!TROUBLESHOOT]
> A shading map is only valid for the aperture, focus position and lens it was taught with. If you change the f-number and the corners brighten or darken unevenly, re-teach the FFC.`,
    },
    {
      id: 'white-balance',
      title: 'White balance',
      body: String.raw`Under a given illuminant a neutral grey surface produces unequal raw R, G and B responses. White balance multiplies each channel by a gain so that neutral surfaces give $R=G=B$:

$$ R' = k_R R,\quad G' = k_G G,\quad B' = k_B B,\qquad k_G = 1,\ k_R = \frac{\bar G}{\bar R},\ k_B = \frac{\bar G}{\bar B} $$

where $\bar R, \bar G, \bar B$ are averages over a known neutral patch, measured **after** black-level subtraction. In GenICam the gains are the \`BalanceRatio\` values selected by \`BalanceRatioSelector\`. \`BalanceWhiteAuto=Once\` computes them once from the current scene.

> [!WARNING]
> Gains above 1 push bright pixels toward clipping. A channel that is saturated before balancing cannot be recovered: highlights turn magenta or cyan.

In industrial setups fix the white balance after a one-time teach. Continuous auto white balance makes colour classification thresholds drift.`,
    },
    {
      id: 'demosaicing-nearest',
      title: 'Demosaicing I — nearest-neighbour',
      body: String.raw`At every photosite two of the three colours are missing. **Nearest-neighbour (pixel replication)** copies each missing value from the closest photosite of that colour, usually within the same 2×2 RGGB cell.

For an RGGB cell with values $R, G_1, G_2, B$, every pixel of the cell receives:

$$ (R,\ \tfrac{G_1+G_2}{2}\ \text{or}\ G_\text{local},\ B) $$

**Properties.**
- It is very cheap and exact at the measured positions.
- It effectively halves the colour resolution in each direction.
- It produces blocky "zipper" edges and strong colour fringes on high-contrast edges.

Use the VisionLab **Bayer simulator** to see these fringes on a black/white edge.`,
    },
    {
      id: 'demosaicing-bilinear',
      title: 'Demosaicing II — bilinear interpolation',
      body: String.raw`Bilinear demosaicing estimates each missing sample as the average of the nearest same-colour neighbours.

**Green at a red or blue site** (4 orthogonal neighbours):
$$ \hat G(x,y) = \tfrac14\left[G(x-1,y)+G(x+1,y)+G(x,y-1)+G(x,y+1)\right] $$

**Red at a blue site** (4 diagonal neighbours):
$$ \hat R(x,y) = \tfrac14\left[R(x-1,y-1)+R(x+1,y-1)+R(x-1,y+1)+R(x+1,y+1)\right] $$

**Red at a green site in a red row** (2 horizontal neighbours):
$$ \hat R(x,y) = \tfrac12\left[R(x-1,y)+R(x+1,y)\right] $$

The same expressions are 3×3 convolutions applied to each sparse channel plane:

$$ K_G = \tfrac14\begin{bmatrix}0&1&0\\1&4&1\\0&1&0\end{bmatrix},\qquad K_{R,B} = \tfrac14\begin{bmatrix}1&2&1\\2&4&2\\1&2&1\end{bmatrix} $$

Here each kernel is applied to a plane in which missing samples are zero.

**Failure modes.** Interpolation across an edge mixes the two sides. This causes **colour fringing (false colour)** and a slight blur. It also produces **zipper artefacts** at pixel-period alternation.

> [!PRINCIPLE]
> Bilinear demosaicing is a low-pass filter on each colour plane, so it reduces the system MTF. Edge positions extracted from interpolated colour images carry a channel-dependent bias.`,
    },
    {
      id: 'demosaicing-edge-aware',
      title: 'Demosaicing III — edge-aware methods',
      body: String.raw`Edge-aware algorithms interpolate **along** edges, never across them.

**Gradient-directed green (Hamilton–Adams style).** At a red site compute horizontal and vertical gradients, using second differences of the same channel as a correction term:

$$ \Delta_H = |G_{x-1}-G_{x+1}| + |2R_x - R_{x-2} - R_{x+2}| $$
$$ \Delta_V = |G_{y-1}-G_{y+1}| + |2R_y - R_{y-2} - R_{y+2}| $$

If $\Delta_H < \Delta_V$, interpolate horizontally; if $\Delta_V < \Delta_H$, vertically; otherwise average both.

**Colour-difference interpolation.** Interpolate $R-G$ and $B-G$, which vary slowly inside objects, instead of R and B directly. Then add the green back.

OpenCV provides \`COLOR_Bayer*2BGR\` (bilinear), \`COLOR_Bayer*2BGR_VNG\` (variable number of gradients) and \`COLOR_Bayer*2BGR_EA\` (edge-aware).

| Method | Cost | Sharpness | False colour | Typical use |
|---|---|---|---|---|
| Nearest | Very low | Low | High | FPGA preview, binning-like speed |
| Bilinear | Low | Medium | Medium | Default in many cameras |
| Edge-aware / VNG | Medium | High | Low | Quality colour inspection |
| Learning-based | High | Highest | Lowest | Offline, consumer photography |`,
    },
    {
      id: 'ccm',
      title: 'Colour correction matrix (CCM)',
      body: String.raw`After demosaicing the RGB values are expressed in the **camera's own primaries**. A 3×3 matrix maps them to a standard space such as linear sRGB:

$$
\begin{bmatrix}R_s\\G_s\\B_s\end{bmatrix} =
\begin{bmatrix}m_{11}&m_{12}&m_{13}\\m_{21}&m_{22}&m_{23}\\m_{31}&m_{32}&m_{33}\end{bmatrix}
\begin{bmatrix}R_c\\G_c\\B_c\end{bmatrix}
$$

Each row usually sums to 1, which preserves neutrals after white balance. Off-diagonal terms are often negative because they subtract channel crosstalk caused by overlapping filter spectra. The CCM is fitted by least squares against a colour chart (e.g. a 24-patch chart) under the actual illuminant.

> [!WARNING]
> Large negative off-diagonal terms amplify noise. A strong CCM improves hue accuracy but lowers SNR.`,
    },
    {
      id: 'gamma',
      title: 'Gamma correction and tone curves',
      body: String.raw`The sensor is linear in photon count, but human lightness perception is roughly logarithmic. Gamma encoding spends more code values on the shadows:

$$ V_\text{out} = V_\text{in}^{1/\gamma},\qquad V\in[0,1],\ \gamma\approx 2.2 $$

The sRGB standard uses a piecewise curve (a linear segment near black, then a 2.4 power):

$$ V = \begin{cases} 12.92\,L & L\le 0.0031308\\ 1.055\,L^{1/2.4}-0.055 & L>0.0031308\end{cases} $$

> [!MISCONCEPTION]
> "Gamma improves the image." Gamma only redistributes code values. For thresholding it is harmless, but for photometric measurement, flat-field maths, averaging and sub-pixel edge fitting it introduces bias. Set \`Gamma = 1.0\` (or disable it) for measurement.`,
    },
    {
      id: 'noise-sharpen',
      title: 'Noise reduction and sharpening',
      body: String.raw`**Noise reduction.** Common approaches are spatial filters (Gaussian, bilateral, non-local means), temporal averaging for static scenes, and chroma-only filtering in YCbCr. Chroma-only filtering suppresses colour speckle while keeping luma detail.

**Sharpening (unsharp mask):**
$$ I_s = I + \alpha\,(I - I * G_\sigma) $$
The term $I - I*G_\sigma$ is a high-pass "detail" image. Sharpening produces **overshoot and undershoot halos** at edges.

> [!WARNING]
> For dimensional measurement disable sharpening and adaptive denoising in the camera. Halos shift the apparent edge location found by gradient-based or sub-pixel edge detectors, and adaptive filters behave differently in different parts of the image.`,
    },
    {
      id: 'raw-to-gray',
      title: 'From RAW Bayer to grayscale',
      body: String.raw`There are three ways to get a monochrome image from a colour sensor:

1. **Demosaic, then compute luma.** $Y = 0.299R + 0.587G + 0.114B$ (BT.601) or $0.2126R+0.7152G+0.0722B$ (BT.709 / sRGB linear). This is what OpenCV \`COLOR_BayerRG2GRAY\` does.
2. **Use only the green channel.** It has the highest sampling density and SNR.
3. **Use the raw mosaic as grey.** This is wrong unless the target is neutral and white balance makes the channels equal: the CFA pattern then appears as a 2×2 checkerboard texture.

> [!PRINCIPLE]
> A colour camera configured to output \`Mono8\` still has the CFA dyes on its pixels. Each photosite has lost roughly 1/2–2/3 of the light to the filter, and the luma value is interpolated. A **native monochrome sensor** has no CFA, so it achieves higher quantum efficiency, true per-pixel resolution and no interpolation bias. Choose monochrome for metrology unless colour is part of the inspection.`,
    },
    {
      id: 'where-it-runs',
      title: 'Camera ISP vs host-side processing; FPGA, DSP and vision processors',
      body: String.raw`| Location | Implementation | Advantages | Disadvantages |
|---|---|---|---|
| In-camera FPGA | Pipelined logic, line buffers (BRAM), one pixel or a few pixels per clock | Deterministic, zero host CPU, reduced bandwidth if output is 8-bit | Fixed algorithms, firmware-defined, less transparency |
| In-camera SoC / ISP block | Hard ISP in an SoC (mobile-class) | Powerful, low power | Tuned for photography, often non-linear |
| Vision processor (e.g. depth ASIC) | Dedicated silicon | Very high throughput for one task | Narrow purpose |
| Host CPU | OpenCV / vendor SDK | Full control, reproducible, linear options | Costs CPU, transfers 3× data if RGB is sent |
| Host GPU | CUDA/OpenCL shaders | Massive parallelism | Copy overhead, complexity |

**Bandwidth consequence.** Transmitting **BayerRG8** sends 1 byte per pixel and demosaics on the host. Transmitting **RGB8** (RGB24) sends 3 bytes per pixel. A camera whose link is the bottleneck can therefore reach about 3× the frame rate with Bayer transport plus host demosaicing.

**FPGA streaming detail.** A 3×3 demosaic needs two previous lines held in on-chip **line buffers**. A 5×5 edge-aware kernel needs four. This is why in-camera algorithms are usually small-kernel.

> [!TROUBLESHOOT]
> If colours look wrong only in host software but not in the vendor viewer, check: (1) the Bayer pattern used for conversion (RGGB vs BGGR after a \`ReverseX\`/\`ReverseY\` flip or ROI offset by an odd row or column); (2) BGR vs RGB channel order in OpenCV; (3) double white balance.`,
    },
    {
      id: 'isp-engineering',
      title: 'Selecting and configuring the ISP for industrial work',
      body: String.raw`**Decision guide.**

- **Dimensional measurement:** monochrome camera, or colour camera with RAW transport and host demosaicing under your control. Disable gamma, sharpening and dynamic defect correction.
- **Colour inspection (classification, sorting):** fixed WB after teach, calibrated CCM, linear or known gamma, stable illumination with a known spectrum.
- **Human-viewed monitoring:** in-camera ISP with gamma is fine.
- **High frame rate over limited bandwidth:** Bayer8 transport, demosaic on GPU.

**Troubleshooting checklist**

1. Capture a RAW frame with the lens cap on. The mean should equal the black level and the standard deviation the read noise.
2. Capture a flat white target. Check the per-channel means and the corner-to-centre ratio.
3. Capture a slanted edge. Compare edge position between R, G and B (lateral chromatic aberration plus demosaicing bias).
4. Toggle each ISP stage and record its numerical effect on a test ROI.`,
    },
  ],
  keyFormulas: [
    { label: 'Black-level correction', tex: String.raw`I' = \max(0, I - B)\,\frac{2^N-1}{2^N-1-B}` },
    { label: 'White-balance gains', tex: String.raw`k_R = \bar G/\bar R,\quad k_B = \bar G/\bar B` },
    { label: 'Bilinear green at R/B site', tex: String.raw`\hat G = \tfrac14(G_N+G_S+G_E+G_W)` },
    { label: 'Colour correction', tex: String.raw`\mathbf{c}_s = \mathbf{M}\,\mathbf{c}_c` },
    { label: 'Gamma encoding', tex: String.raw`V_\text{out}=V_\text{in}^{1/\gamma}` },
    { label: 'Unsharp mask', tex: String.raw`I_s = I + \alpha (I - I*G_\sigma)` },
  ],
  workedExamples: [
    {
      title: 'Bilinear reconstruction of a single RGGB neighbourhood',
      problem: String.raw`A 12-bit RGGB sensor returns this 3×3 neighbourhood, centred on a **blue** photosite at (1,1). Black level 0 is assumed.

| | x=0 | x=1 | x=2 |
|---|---|---|---|
| y=0 | R 800 | G 1200 | R 820 |
| y=1 | G 1180 | **B 400** | G 1220 |
| y=2 | R 790 | G 1210 | R 810 |

Compute the bilinear RGB at the centre and its BT.601 luma.`,
      solution: String.raw`**Measured:** $B = 400$.

**Green** (4 orthogonal neighbours):
$\hat G = (1200+1180+1220+1210)/4 = 4810/4 = 1202.5$

**Red** (4 diagonal neighbours):
$\hat R = (800+820+790+810)/4 = 3220/4 = 805$

**Result:** $(R,G,B) = (805,\ 1202.5,\ 400)$ in 12-bit DN.

**Luma (BT.601):**
$Y = 0.299(805) + 0.587(1202.5) + 0.114(400) = 240.695 + 705.8675 + 45.6 = 992.16$ DN

In 8 bits (divide by 16, i.e. $>>4$): $992.16/16 = 62.0$.

> [!CALCULATED]
> Only B = 400 was measured at this pixel. R and G are estimates whose error depends on how fast the scene changes within ±1 pixel.`,
    },
    {
      title: 'White-balance gains from a grey card',
      problem: String.raw`A grey card gives mean raw values R = 1450, G = 2210, B = 1630 (12-bit). The black level is 240 DN. Compute the gains.`,
      solution: String.raw`Subtract the black level first: $R=1210$, $G=1970$, $B=1390$.

$k_R = 1970/1210 = 1.628$, $k_B = 1970/1390 = 1.417$, $k_G = 1$.

If we had forgotten the black level: $k_R = 2210/1450 = 1.524$. That is **6.4 % too low**, and greys would appear cyan-green.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why must black-level subtraction precede white balance?', a: 'White-balance gains multiply the signal. If the offset is still present it is multiplied too, biasing the ratios and introducing a colour cast that depends on brightness.' },
    { q: 'Why does defect correction in a Bayer mosaic use neighbours two pixels away?', a: 'The nearest neighbours carry different colour filters. For R and B, the nearest same-colour neighbours sit 2 pixels away horizontally and vertically. Green sites also have same-colour neighbours on the diagonals at (±1, ±1).' },
    { q: 'What is the effect of bilinear demosaicing on a sharp black/white edge?', a: 'The edge is blurred slightly and, because the R, G and B planes are sampled at different positions, coloured fringes (false colour) appear along it.' },
    { q: 'Name three ISP stages you should disable for sub-pixel measurement and why.', a: 'Gamma (non-linear intensity), sharpening (halos shift gradient peaks) and adaptive/dynamic denoise or defect correction (spatially varying alteration of real detail).' },
    { q: 'How can transmitting Bayer instead of RGB increase achievable frame rate?', a: 'BayerRG8 carries 1 byte per pixel versus 3 bytes for RGB8. On a link-limited system the frame rate can increase up to 3× if host demosaicing keeps up.' },
    { q: 'What does a CCM correct that white balance cannot?', a: 'White balance only scales channels. The CCM mixes channels to undo spectral crosstalk and map camera primaries to standard primaries, correcting hue and saturation.' },
  ],
  exercises: [
    {
      title: 'Measure the ISP',
      task: String.raw`With your camera, grab (a) a lens-capped frame and (b) a uniformly lit grey target, both in a RAW Bayer format and in the camera's RGB8 format. For each, compute per-channel mean and standard deviation over a 100×100 ROI. Explain each difference in terms of the pipeline stages.`,
      hint: String.raw`Expect the RAW dark mean ≈ black level. In RGB8 the dark mean may be 0 (black clamped) and noise may be lower (denoise) or the grey will be lifted (gamma).`,
    },
    {
      title: 'Demosaic comparison',
      task: String.raw`In the Bayer simulator, create a vertical black/white edge. Compare nearest and bilinear reconstructions and record the maximum false-colour difference |R−G| next to the edge.`,
    },
  ],
  quiz: [
    { q: 'Which ISP stage converts a 1-value-per-pixel mosaic into 3 values per pixel?', options: ['White balance', 'Demosaicing', 'Colour correction matrix', 'Gamma'], answer: 1, explanation: 'Demosaicing interpolates the two missing colour samples at each photosite.' },
    { q: 'A green value at a red photosite in bilinear demosaicing is the average of…', options: ['2 horizontal greens', '4 diagonal greens', '4 orthogonal greens', '8 neighbours'], answer: 2, explanation: 'In RGGB each R or B site is surrounded orthogonally by four G sites.' },
    { q: 'Which stage is non-linear?', options: ['Black level', 'White balance', 'CCM', 'Gamma'], answer: 3, explanation: 'Gamma applies a power law to intensities.' },
    { q: 'Why are CCM off-diagonal terms often negative?', options: ['To brighten the image', 'To subtract spectral crosstalk between channels', 'To compensate gamma', 'Because of Bayer green duplication'], answer: 1, explanation: 'Overlapping filter spectra mix colours; negative terms un-mix them.' },
    { q: 'Dynamic defect correction is risky in inspection because…', options: ['It is slow', 'It can remove genuine single-pixel defects', 'It changes the Bayer pattern', 'It requires gamma'], answer: 1, explanation: 'A small real feature looks like an outlier and gets replaced.' },
    { q: 'Black level is measured continuously using…', options: ['The first frame', 'Optically masked rows/columns', 'The histogram peak', 'The white balance patch'], answer: 1, explanation: 'Masked (dark) reference pixels give the current pedestal.' },
    { q: 'Which OpenCV conversion code gives edge-aware demosaicing?', options: ['COLOR_BayerRG2BGR', 'COLOR_BayerRG2BGR_EA', 'COLOR_BGR2GRAY', 'COLOR_RGB2YCrCb'], answer: 1, explanation: 'The _EA suffix denotes edge-aware demosaicing.' },
  ],
  flashcards: [
    { front: 'ISP', back: 'Image Signal Processor: chain of stages converting RAW sensor data into a usable image.' },
    { front: 'Black level', back: 'Dark-signal pedestal (DN) present at zero light; subtract before gains.' },
    { front: 'Demosaicing', back: 'Interpolation of missing colour samples in a CFA mosaic.' },
    { front: 'Bilinear demosaic kernel for G', back: '¼·[0 1 0; 1 4 1; 0 1 0] on the sparse green plane.' },
    { front: 'False colour / zipper', back: 'Demosaicing artefacts at edges caused by interpolating across them.' },
    { front: 'CCM', back: '3×3 matrix mapping camera RGB to a standard colour space; rows usually sum to 1.' },
    { front: 'Flat-field correction', back: 'Per-pixel gain map from a uniform target, correcting shading and PRNU.' },
    { front: 'Gamma for metrology', back: 'Set to 1.0 — measurement needs linear intensities.' },
    { front: 'Bayer vs RGB transport', back: '1 B/px vs 3 B/px; Bayer saves link bandwidth, host does demosaicing.' },
    { front: 'Line buffer', back: 'On-chip memory storing previous image rows so an FPGA can apply k×k kernels on streaming pixels.' },
  ],
  glossary: [
    { term: 'ISP', definition: 'Image Signal Processor; the processing chain between RAW sensor data and a finished image.' },
    { term: 'Demosaicing', definition: 'Reconstruction of full RGB per pixel from a colour filter array mosaic.' },
    { term: 'Black level', definition: 'Offset in digital numbers corresponding to zero incident light.' },
    { term: 'Colour correction matrix', definition: 'Linear 3×3 transform from camera RGB to a reference colour space.' },
    { term: 'White balance', definition: 'Per-channel gains that render neutral surfaces with equal R, G and B.' },
    { term: 'Lens shading', definition: 'Spatial falloff of response toward the image corners, possibly colour-dependent.' },
    { term: 'Unsharp mask', definition: 'Sharpening by adding a scaled high-pass (original minus blurred) image.' },
    { term: 'VNG', definition: 'Variable Number of Gradients demosaicing, an edge-directed interpolation method.' },
  ],
  references: [
    { title: 'OpenCV: Color conversions (Bayer → RGB, VNG, EA)', url: 'https://docs.opencv.org/4.x/de/d25/imgproc_color_conversions.html', kind: 'documentation' },
    { title: 'GenICam Standard Features Naming Convention (SFNC)', url: 'https://www.emva.org/standards-technology/genicam/genicam-downloads/', kind: 'standard' },
    { title: 'IEC 61966-2-1 sRGB colour space (overview, W3C)', url: 'https://www.w3.org/Graphics/Color/sRGB.html', kind: 'standard' },
    { title: 'Malvar, He, Cutler — High-quality linear interpolation for demosaicing of Bayer-patterned color images (ICASSP 2004)', url: 'https://www.microsoft.com/en-us/research/publication/high-quality-linear-interpolation-for-demosaicing-of-bayer-patterned-color-images/', kind: 'article' },
    { title: 'EMVA 1288 Standard for characterisation of image sensors and cameras', url: 'https://www.emva.org/standards-technology/emva-1288/', kind: 'standard' },
  ],
};

export default chapter;
