import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm04',
  module: 4,
  title: 'Industrial Lens Specification Decoding',
  description: 'Decoding "OPT 12 mm 1:1.8 C 2/3-inch 5 MP": every marking, what it guarantees, what it does not, and how to select a lens.',
  domain: 'Optics',
  difficulty: 'Intermediate',
  readingMinutes: 40,
  prerequisites: ['m03'],
  related: ['m05', 'm06', 'm24'],
  calculators: ['fov', 'focal-length', 'working-distance', 'magnification', 'pixel-mm', 'spatial-sampling'],
  simulators: ['optical-bench'],
  summary: String.raw`The marking **"OPT 12 mm 1:1.8 C 2/3-inch 5 MP"** packs six specifications: manufacturer (OPT Machine Vision), focal length 12 mm, maximum aperture f/1.8, C-mount (flange focal distance 17.526 mm), designed image circle for sensors up to 2/3" (≈ 11 mm diagonal), and a "5 MP" resolution class. This lens matches OPT's model **OPT-C1218-5M**. The marking tells you *which sensors fit mechanically and geometrically*, but it does **not** tell you the measurement accuracy: that depends on FOV, pixel pitch, MTF at the sensor Nyquist frequency, distortion, depth of field, illumination, calibration and the algorithm.`,
  sections: [
    {
      id: 'case-study-lens',
      title: 'The case-study lens: OPT-C1218-5M',
      body: String.raw`> [!VERIFIED]
> Distributor listings for **OPT-C1218-5M** (OPT Machine Vision, China) state: focal length **12 mm**, aperture **F1.8–F16**, **C-mount**, max sensor format **2/3"**, resolution class **5 MP**, resolving power "up to **140 lp/mm**", relative distortion **below 0.55 %**, filter thread **M30.5 × P0.5**. Sources: Eureca (art. no. 06.23.0022), Machine Vision Thailand, MaxxVision product pages (see references).

> [!WARNING]
> Sources disagree on some values — record both and confirm with the official OPT datasheet (OPT-C1218-5M V3.0 PDF) before relying on them:
> - **Minimum object/working distance:** MaxxVision lists MOD **100 mm**; Eureca lists working distance **150 mm – ∞**.
> - **Weight:** Eureca lists **0.09 kg**; an OPT product page title states **0.13 kg**.
> - MaxxVision lists the lens under *discontinued lenses* (available on request) — check availability/successor models.
>
> Image circle diameter, back focal length, MTF curves, angle of view and mechanical length were **not verified** from a text source here; treat values below as calculated/typical.

| Marking | Meaning | Status |
|---|---|---|
| OPT | Manufacturer (OPT Machine Vision Tech Co., Ltd.) | Verified |
| 12 mm | Focal length | Verified |
| 1:1.8 | Maximum aperture f/1.8 (iris closes to f/16) | Verified |
| C | C-mount thread and 17.526 mm flange distance | Verified (C-mount standard) |
| 2/3-inch | Designed for sensors up to 2/3" type (≈ 11 mm diagonal) | Verified (format); circle size calculated |
| 5 MP | Resolution class (marketing designation) | Verified as label; meaning explained below |`,
    },
    {
      id: 'focal-length',
      title: 'Focal length: 12 mm',
      body: String.raw`Focal length sets the **angle of view** for a given sensor and the **magnification** at a given distance.

Angle of view at infinity focus for a nominal 2/3" sensor (8.8 × 6.6 mm, 11.0 mm diagonal):

| Direction | Size | AOV $=2\arctan(s/2f)$ |
|---|---|---|
| Horizontal | 8.8 mm | 2·arctan(0.3667) = **40.3°** |
| Vertical | 6.6 mm | 2·arctan(0.275) = **30.7°** |
| Diagonal | 11.0 mm | 2·arctan(0.4583) = **49.2°** |

> [!CALCULATED]
> These are thin-lens, infinity-focus values for the nominal format. The datasheet AOV will differ slightly because of distortion and the real sensor dimensions.

A 12 mm lens on 2/3" is a moderately wide "normal-to-wide" lens: useful for mid-size FOVs at moderate distances (e.g. ≈ 60–100 mm FOV at 100–150 mm).`,
    },
    {
      id: 'aperture',
      title: 'Maximum aperture: 1:1.8',
      body: String.raw`"1:1.8" is the ratio of entrance-pupil diameter to focal length at full opening: $D = f/N = 12/1.8 = 6.67$ mm.

- **Wide open (f/1.8):** most light → shortest exposure; shallowest DOF; most aberrations (contrast often lowest in corners).
- **Typical working range:** f/2.8–f/5.6 for good MTF and moderate DOF.
- **f/16:** maximum DOF but strong diffraction (Airy ≈ 21 µm at 550 nm ≫ pixel).

> [!MISCONCEPTION]
> "1:1.8 means the lens is sharp at f/1.8." It only states the maximum opening. Sharpness at a given aperture must be read from the MTF curves.`,
    },
    {
      id: 'mount-flange',
      title: 'Lens mount and flange focal distance',
      body: String.raw`**C-mount:** 1"-32 UN thread (25.4 mm diameter, 32 threads per inch), **flange focal distance (FFD) = 17.526 mm** (0.690") from the mounting flange to the sensor plane.

**CS-mount:** same thread, FFD **12.526 mm**.
- C lens on CS camera: add a 5 mm spacer ring.
- CS lens on C camera: **impossible** to focus (the lens would need to sit 5 mm closer than the flange allows).

| Mount | Thread | FFD | Typical formats |
|---|---|---|---|
| S (M12) | M12 × 0.5 | Not standardised | ≤ 1/1.8" |
| CS | 1"-32 UN | 12.526 mm | ≤ 1/1.8" |
| C | 1"-32 UN | 17.526 mm | ≤ 1.1" |
| TFL (M35) | M35 × 0.75 | 17.526 mm | up to APS-C |
| F-mount | Bayonet | 46.5 mm | Full frame, line scan |
| M42 | M42 × 1 | varies by vendor | Large sensors |

> [!TROUBLESHOOT]
> Cannot reach infinity focus or focus is only possible at a very short distance → check C/CS mismatch, a forgotten extension ring, or a camera with a protective glass/filter that shifts focus (a plane-parallel plate of thickness $t$ shifts the focus by about $t(1-1/n)$, ≈ $t/3$ for $n = 1.5$).

The camera's sensor must be positioned within tight tolerances (tens of µm) of the nominal FFD; otherwise the focus scale is wrong and tilt causes one-sided blur.`,
    },
    {
      id: 'sensor-format',
      title: 'Sensor format "2/3-inch" and image circle',
      body: String.raw`The "inch" format is a historical vidicon-tube designation — **not** a physical diagonal. A 2/3" sensor has a diagonal of ≈ **11 mm**, not 16.9 mm.

| Format | Typical size (mm) | Diagonal |
|---|---|---|
| 1/2.5" | 5.76 × 4.29 | 7.2 mm |
| 1/1.8" | 7.2 × 5.4 | 9.0 mm |
| 2/3" | 8.8 × 6.6 | 11.0 mm |
| 1/1.2" | ≈ 11.3 × 7.1 | ≈ 13.4 mm |
| 1" | 12.8 × 9.6 | 16.0 mm |
| 1.1" | 14.1 × 10.3 | 17.5 mm |

**Image circle:** the diameter of the usable image on the sensor plane. A lens "for 2/3"" is designed so that its image circle covers ≥ 11 mm with acceptable illumination and MTF.

**Compatibility rule:** sensor diagonal ≤ image circle. Using this lens on a 1" sensor (16 mm diagonal) → dark, blurred corners. Using it on a 1/2" sensor → fine, but you use only the central part (narrower AOV, and you pay for coverage you don't use).

> [!ASSUMPTION]
> Real 2/3"-class sensors vary: e.g. Sony IMX264 (2448 × 2048 at 3.45 µm) is ≈ 8.45 × 7.07 mm with ≈ 11.0 mm diagonal — inside the 2/3" circle, but its 5:4 aspect ratio uses more height than the nominal 4:3 format.`,
    },
    {
      id: 'resolution-rating',
      title: 'Resolution rating "5 MP" and 140 lp/mm',
      body: String.raw`"5 MP" means the manufacturer designed the lens to be suitable for **5-megapixel sensors of this format**. For a 2/3" 5 MP sensor (≈ 2448 × 2048), the pixel pitch is ≈ 3.45 µm.

Translate pixel pitch to the spatial frequency the lens must resolve:

$$\nu_{Ny} = \frac{1}{2p} = \frac{1}{2\times0.00345\,\text{mm}} = 144.9\ \text{lp/mm}$$

The verified marketing value "up to **140 lp/mm**" corresponds to a pixel of $1/(2\times140) = 3.57$ µm — consistent with a 5 MP, 3.45 µm sensor class, but:

- "Up to" usually refers to the **image centre**, at an **optimum aperture**, at an **unspecified contrast level**. Corners are lower.
- A limiting resolution without its contrast value (e.g. MTF = 10 %, 20 %, 30 %) is not comparable between manufacturers.
- It says nothing about distortion, chromatic aberration, or performance at your working distance.

> [!MISCONCEPTION]
> "A 5 MP lens works with any 5 MP camera." A 1" 5 MP sensor has larger pixels (lower demand) but a larger diagonal (image circle too small); a 1/2" 5 MP sensor has ≈ 2.2 µm pixels (Nyquist ≈ 227 lp/mm) — far beyond this lens's resolving power.`,
    },
    {
      id: 'wd-fov-mag',
      title: 'Working distance, field of view and magnification',
      body: String.raw`From the thin-lens model, magnification $m = f/(d_o - f)$; FOV = sensor size / $m$.

> [!CALCULATED]
> With an IMX264-class sensor (8.45 × 7.07 mm) and the thin-lens model:

| Object distance $d_o$ | $m$ | FOV (H × V) | mm/px (2448 px) |
|---|---|---|---|
| 100 mm | 0.1364 | 61.9 × 51.8 mm | 0.0253 |
| 150 mm | 0.0870 | 97.2 × 81.3 mm | 0.0397 |
| 300 mm | 0.0417 | 202.8 × 169.7 mm | 0.0828 |
| 500 mm | 0.0247 | 343.7 × 287.5 mm | 0.140 |

(Row 1: $m = 12/88$; FOV $= 8.45/0.13636 = 61.97$ mm, $7.07/0.13636 = 51.85$ mm.)

**Working distance** on the datasheet is usually measured from the **front of the lens** (mechanical), whereas $d_o$ in the thin-lens equation is from the front principal plane. Expect a difference of several mm.

**Minimum object distance (MOD):** closer than MOD the focus mechanism runs out of travel. For smaller FOVs, add an **extension ring** of thickness ≈ $m\,f$ (extra image distance needed beyond infinity focus).

Example: a 15 mm FOV on the 7.07 mm sensor height needs $m = 0.471$ → extension ≈ $0.471\times12 = 5.65$ mm and $d_o = f(1 + 1/m) = 37.5$ mm — well below the stated MOD, and outside the lens's optimised range (expect reduced corner MTF and increased distortion). Module 5 analyses this case in depth.`,
    },
    {
      id: 'pixel-pitch-compatibility',
      title: 'Sensor and pixel-pitch compatibility',
      body: String.raw`A complete compatibility check:

1. **Mount:** C on C (or C on CS with 5 mm spacer).
2. **Image circle ≥ sensor diagonal.**
3. **Resolving power:** lens MTF at $1/(2p)$ ≥ ~20–30 % across the used field, at your working f-number and distance.
4. **Chief ray angle (CRA):** sensors with microlenses accept a limited ray angle; short-focal-length lenses with steep rays at the edge cause colour shading/vignetting.
5. **Spectral range:** visible-optimised coatings vs. NIR/SWIR use (focus shift in NIR).
6. **Mechanics:** filter thread (M30.5 × 0.5 here), lockable rings, vibration resistance, mass on the camera.

| Pixel pitch | Nyquist | Fit with "140 lp/mm" lens |
|---|---|---|
| 5.86 µm | 85 lp/mm | Comfortable |
| 3.45 µm | 145 lp/mm | Matched (centre), check corners |
| 2.74 µm | 182 lp/mm | Lens-limited |
| 2.2 µm | 227 lp/mm | Strongly lens-limited |`,
    },
    {
      id: 'why-mp-not-accuracy',
      title: 'Why lens MP ratings are insufficient for measurement accuracy',
      body: String.raw`Measurement accuracy is a **system property**:

$$u_{\text{total}} = \sqrt{u_{\text{sampling}}^2 + u_{\text{edge}}^2 + u_{\text{distortion}}^2 + u_{\text{calibration}}^2 + u_{\text{mechanical}}^2 + u_{\text{thermal}}^2 + \cdots}$$

What a "5 MP" label does **not** cover:

1. **Object-space pixel size** — determined by FOV/pixels, not the lens label.
2. **Contrast at the edges of the part** — MTF across the field and at your aperture; low MTF makes subpixel edge location noisy.
3. **Distortion** — < 0.55 % for this lens is ≈ 6–8 px displacement at the field edges on a 5 MP sensor, unless calibrated.
4. **Perspective / height variation** — entocentric lens: size changes with distance; a 0.1 mm height change at 100 mm distance changes scale by ≈ 0.1 %.
5. **Depth of field**, focus stability, thermal drift.
6. **Illumination and edge definition** (backlight vs front light, burrs, edge radii).
7. **Calibration target quality and procedure**.
8. **Algorithm** — subpixel edge detection and fitting quality.

> [!PRINCIPLE]
> A practical rule used in metrology: the measurement system's uncertainty should be a fraction (often ≤ 1/10 and at least ≤ 1/3–1/5) of the tolerance. For ±5 µm tolerances this demands far more than a "5 MP" label — see Module 5's case study.`,
    },
    {
      id: 'selection-methodology',
      title: 'Lens selection methodology',
      body: String.raw`1. **Requirements:** FOV (with margin), smallest feature / tolerance, working distance range, part height variation, motion, space, environment.
2. **Sensor:** pixels needed $= \text{FOV}/\text{object pixel size}$; choose format and pixel pitch.
3. **Magnification:** $m = \text{sensor size}/\text{FOV}$.
4. **Focal length:** $f \approx d_o\,m/(1 + m)$; pick a standard focal length; recompute FOV and WD.
5. **Check MOD**, extension rings, telecentric need (height variation, gauging).
6. **Check image circle**, MTF at Nyquist, distortion, CRA.
7. **Aperture:** balance DOF vs diffraction vs exposure time.
8. **Verify** on the bench with a resolution target and a calibration plate; quantify repeatability.

> [!TROUBLESHOOT]
> Typical selection failures: lens image circle too small (dark corners), focus not reachable (MOD/mount), DOF too small for part height variation, unexpected height-dependent scale (needs telecentric), and MTF too low at the chosen pixel size (blurry edges, noisy measurement).`,
    },
  ],
  keyFormulas: [
    { label: 'Entrance pupil diameter', tex: String.raw`D = \frac{f}{N}` },
    { label: 'Angle of view', tex: String.raw`\text{AOV} = 2\arctan\left(\frac{s}{2f}\right)` },
    { label: 'Magnification and FOV', tex: String.raw`m = \frac{f}{d_o - f},\quad \text{FOV} = \frac{s}{m}` },
    { label: 'Pixel-pitch resolving demand', tex: String.raw`\nu_{Ny} = \frac{1}{2p}` },
    { label: 'Extension for magnification m', tex: String.raw`\Delta = m\,f` },
    { label: 'Focus shift of a glass plate', tex: String.raw`\delta \approx t\left(1 - \frac{1}{n}\right)` },
  ],
  workedExamples: [
    {
      title: 'FOV of the OPT 12 mm on a 2448 × 2048, 3.45 µm sensor at 150 mm',
      problem: String.raw`Thin-lens model, $d_o = 150$ mm. Find FOV and object-space pixel size.`,
      solution: String.raw`1. Sensor: $2448\times3.45 = 8445.6$ µm = 8.446 mm; $2048\times3.45 = 7065.6$ µm = 7.066 mm.
2. $m = 12/(150-12) = 12/138 = 0.08696$.
3. FOV: $8.446/0.08696 = 97.1$ mm; $7.066/0.08696 = 81.3$ mm.
4. Object pixel: $3.45/0.08696 = 39.7$ µm/px ≈ 0.0397 mm/px.

> [!CALCULATED]
> Thin-lens estimate; the real lens's principal plane offset changes the effective $d_o$.`,
    },
    {
      title: 'Is the lens resolution matched to the pixel?',
      problem: String.raw`Lens resolving power stated "up to 140 lp/mm". Compare with 3.45 µm and 2.2 µm pixels.`,
      solution: String.raw`1. 3.45 µm: $\nu_{Ny} = 1/(2\times0.00345) = 144.9$ lp/mm ≈ 140 → **matched** (centre).
2. 2.2 µm: $\nu_{Ny} = 1/(2\times0.0022) = 227.3$ lp/mm → lens limit is 62 % of Nyquist → images will be **lens-limited**; extra pixels give little real detail.
3. Equivalent pixel for 140 lp/mm: $1/(2\times140) = 3.57$ µm.`,
    },
    {
      title: 'Extension ring for a small FOV',
      problem: String.raw`Required vertical FOV 15 mm on a 7.066 mm-high sensor with $f = 12$ mm. Find $m$, $d_o$, extension.`,
      solution: String.raw`1. $m = 7.066/15 = 0.4711$.
2. $d_o = f(1 + 1/m) = 12\times(1 + 2.1228) = 37.47$ mm.
3. $d_i = f(1 + m) = 12 \times 1.4711 = 17.65$ mm → extension beyond infinity focus $= 17.65 - 12 = 5.65$ mm.
4. 37.5 mm is far below the listed MOD (100 or 150 mm) → need ≈ 5 mm extension ring (fine-tune with focus ring), and expect degraded optical performance. A longer focal length or macro lens is the better solution.`,
    },
  ],
  revisionQuestions: [
    { q: 'Decode "1:1.8".', a: 'Maximum aperture f/1.8 — entrance pupil diameter = 12/1.8 = 6.67 mm.' },
    { q: 'What is the flange focal distance of C-mount and why does it matter?', a: '17.526 mm. The lens is designed to form a focused image at exactly this distance from its flange; deviations shift focus range.' },
    { q: 'Why does "2/3 inch" not mean a 16.9 mm diagonal?', a: 'It is a legacy vidicon tube size; the actual image diagonal is ≈ 11 mm.' },
    { q: 'What spatial frequency must a lens resolve for a 3.45 µm pixel?', a: '1/(2×3.45 µm) = 144.9 lp/mm (Nyquist).' },
    { q: 'List four factors besides lens MP that limit measurement accuracy.', a: 'Object-space pixel size, MTF across the field, distortion and its calibration, perspective/height variation, DOF, illumination edge quality, mechanical/thermal stability, algorithm.' },
    { q: 'Can a CS-mount lens be used on a C-mount camera?', a: 'No — it would need to sit 5 mm closer to the sensor than the C flange allows; it cannot focus.' },
  ],
  exercises: [
    {
      title: 'Datasheet audit',
      task: 'Download the official OPT-C1218-5M datasheet (V3.0). Fill in: MOD, image circle, back focal length, MTF at 70 lp/mm and 140 lp/mm (centre and corner), distortion definition (optical vs TV), weight, length. Resolve the MOD (100 vs 150 mm) and weight (0.09 vs 0.13 kg) discrepancies found between distributor sites.',
      hint: 'Record the source of each value and whether it is "typical" or "guaranteed". Add a [!VERIFIED] note in your personal notes for this chapter.',
    },
    {
      title: 'Lens selection for a 40 mm FOV',
      task: 'A 2448 × 2048, 3.45 µm camera must cover a 40 mm wide FOV with ≥ 150 mm working distance. Is the 12 mm lens suitable? If not, which focal length?',
      hint: 'm = 8.446/40 = 0.2111; for f = 12, do = 12(1 + 1/0.2111) = 68.8 mm (< 150). Required f ≈ 150 × 0.2111/1.2111 = 26.1 mm → 25 mm lens.',
    },
  ],
  quiz: [
    { q: 'In "OPT 12 mm 1:1.8 C 2/3-inch 5 MP", "C" refers to:', options: ['Colour correction', 'C-mount', 'Compact', 'Coated optics'], answer: 1, explanation: 'C-mount, 1"-32 UN thread, 17.526 mm FFD.' },
    { q: 'Entrance-pupil diameter at f/1.8 for 12 mm:', options: ['1.8 mm', '6.67 mm', '12 mm', '21.6 mm'], answer: 1, explanation: '12/1.8 = 6.67 mm.' },
    { q: 'Diagonal of a 2/3" sensor is about:', options: ['8 mm', '11 mm', '16.9 mm', '21.6 mm'], answer: 1, explanation: 'Legacy designation; ≈ 11 mm diagonal.' },
    { q: 'Using a 2/3" lens on a 1" sensor causes:', options: ['Better sharpness', 'Dark/blurred corners', 'Shorter exposure', 'Nothing'], answer: 1, explanation: 'Image circle smaller than sensor diagonal.' },
    { q: 'For 2.2 µm pixels the lens must resolve about:', options: ['72 lp/mm', '145 lp/mm', '227 lp/mm', '455 lp/mm'], answer: 2, explanation: '1/(2×0.0022) = 227 lp/mm.' },
    { q: 'CS-mount flange focal distance:', options: ['12.526 mm', '17.526 mm', '46.5 mm', '5 mm'], answer: 0, explanation: '5 mm shorter than C-mount.' },
    { q: 'The best way to get a 15 mm FOV with this 12 mm lens is:', options: ['Use it as is at 100 mm', 'Use extension rings or choose a longer focal length / macro lens', 'Close the iris', 'Use a CS adapter'], answer: 1, explanation: 'Required distance is below MOD; extension or different lens.' },
  ],
  flashcards: [
    { front: '1:1.8', back: 'Max aperture f/1.8; D = f/N' },
    { front: 'C-mount FFD', back: '17.526 mm, 1"-32 UN thread' },
    { front: 'CS-mount FFD', back: '12.526 mm (C lens on CS camera needs 5 mm spacer)' },
    { front: '2/3" sensor', back: '≈ 8.8 × 6.6 mm, ≈ 11 mm diagonal' },
    { front: 'Lens MP rating', back: 'Marketing class tied to a format/pixel size; not a measurement accuracy spec' },
    { front: 'OPT-C1218-5M resolving power (listed)', back: 'Up to 140 lp/mm (≈ 3.57 µm pixel equivalent)' },
    { front: 'OPT-C1218-5M distortion (listed)', back: '< 0.55 %' },
    { front: 'Image circle rule', back: 'Image circle ≥ sensor diagonal' },
    { front: 'Extension ring thickness', back: '≈ m·f beyond infinity focus' },
    { front: 'Glass plate focus shift', back: '≈ t(1 − 1/n) ≈ t/3' },
  ],
  glossary: [
    { term: 'Flange focal distance', definition: 'Distance from the lens mount flange to the image (sensor) plane.' },
    { term: 'Image circle', definition: 'Diameter of the usable, adequately illuminated and sharp image formed by a lens.' },
    { term: 'Minimum object distance (MOD)', definition: 'Closest object distance at which the lens can focus without accessories.' },
    { term: 'Extension ring', definition: 'Spacer between lens and camera to increase image distance and allow closer focus.' },
    { term: 'Optical format', definition: 'Legacy inch designation of sensor size (e.g., 2/3" ≈ 11 mm diagonal).' },
    { term: 'Chief ray angle (CRA)', definition: 'Angle of the central ray of a light cone arriving at a sensor position.' },
    { term: 'Resolving power', definition: 'Highest spatial frequency (lp/mm) a lens can render at some stated contrast.' },
    { term: 'Filter thread', definition: 'Thread at the lens front for filters/polarisers (M30.5 × 0.5 for OPT-C1218-5M).' },
  ],
  references: [
    { title: 'Eureca — OPT 5MP Fixed Focal Length Lenses (OPT-C1218-5M)', url: 'https://www.eureca.de/651-1-OPT_5MP_Fixed_Focal_Length_Lenses_06230022.html', kind: 'datasheet' },
    { title: 'Machine Vision Thailand — OPT-C1218-5M', url: 'https://machinevision.co.th/shop/products/lens/opt-lenes/c-mount-lens-opt/5-mp-fixed-focal-length-lenses/opt-c1218-5m/', kind: 'datasheet' },
    { title: 'MaxxVision — OPT-C1218-5M (discontinued lenses)', url: 'https://www.maxxvision.com/produkte/objektive/abgekuendigte-objektive/3448/opt-c1218-5m', kind: 'datasheet' },
    { title: 'OPT Machine Vision — 5MP 12mm lens product page', url: 'https://www.opt-machinevision.com/sale-13734028-5mp-12mm-camera-lens-f1-8-f16-0-13kg-machine-vision-lens.html', kind: 'datasheet' },
    { title: 'Edmund Optics — Understanding Focal Length and Field of View', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/understanding-focal-length-and-field-of-view/', kind: 'article' },
    { title: 'Edmund Optics — Resolution (Imaging Resource Guide)', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/resolution/', kind: 'article' },
    { title: 'Edmund Optics — Sensor format and lens compatibility', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/understanding-camera-sensors-for-machine-vision-applications/', kind: 'article' },
  ],
};

export default chapter;
