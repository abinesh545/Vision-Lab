import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm05',
  module: 5,
  title: 'Camera and Lens Engineering Calculations',
  description:
    'Sensor geometry, FOV, magnification, working distance, focal length, pixel scale and why sampling is not accuracy, with a full 15 × 15 mm / ±5 µm case study.',
  domain: 'Optics',
  difficulty: 'Intermediate',
  readingMinutes: 45,
  prerequisites: ['m03', 'm04'],
  related: ['m06', 'm24', 'm25', 'm03'],
  calculators: [
    'fov',
    'magnification',
    'focal-length',
    'working-distance',
    'pixel-mm',
    'spatial-sampling',
    'uncertainty-budget',
    'motion-blur',
  ],
  simulators: ['optical-bench'],
  summary: String.raw`Every vision measurement starts with geometry: **how many sensor pixels land on one millimetre of the object**. That number comes from the sensor's pixel pitch and the optical magnification. Magnification in turn depends on focal length and working distance. This chapter derives each of those quantities from first principles. It then works a real feasibility study: a **15 × 15 mm field of view**, **±5 µm** target accuracy, a **Baumer VCXU.2-57C** camera and a **12 mm lens**, at working distances of **20 mm** and **100 mm**.

The central lesson is that the pixel scale (mm per pixel) is **spatial sampling**, not measurement **accuracy**. Accuracy is set by a whole uncertainty budget: edge detection, optics, calibration, mechanics, temperature and part presentation.`,
  sections: [
    {
      id: 'sensor-dimensions',
      title: 'Sensor dimensions from pixel count and pixel pitch',
      body: String.raw`**What it is.** The active area of an image sensor is a rectangle of photosites. Its physical width and height follow directly from the number of active pixels and the pixel pitch (the centre-to-centre spacing of photosites):

$$W_s = N_x \cdot p, \qquad H_s = N_y \cdot p, \qquad D_s = \sqrt{W_s^2 + H_s^2}$$

**Why it matters.** The sensor's physical size, not the camera's pixel count, determines which lenses it can use (the image circle must cover $D_s$). Together with the magnification, it also sets the field of view.

**Inch-type formats are not dimensions.** Names such as 1/1.8", 2/3" and 1" come from the outer diameter of 1950s vidicon camera tubes. The usable diagonal is roughly two thirds of the nominal inch value. Always compute the real active area from the datasheet's pixel count and pitch.

| Nominal format | Typical diagonal (approx.) | Typical active area (approx.) |
|---|---|---|
| 1/2.9" | 6.2 mm | 5.0 × 3.7 mm |
| 1/1.8" | 8.9 mm | 7.2 × 5.3 mm |
| 2/3" | 11 mm | 8.8 × 6.6 mm |
| 1/1.1" | 14.2 mm | 11.3 × 8.5 mm (varies) |
| 1" | 16 mm | 12.8 × 9.6 mm (varies) |

> [!MISCONCEPTION]
> "A 2/3-inch sensor is 2/3 of an inch (16.9 mm) across." It is not. A 2/3" sensor has a diagonal of about 11 mm. The format name is a historical label for an image-circle class, not a measurement.

> [!PRINCIPLE]
> Modern sensors with the same inch label can have different aspect ratios and active areas. For example, Sony Pregius 5 MP sensors with 3.45 µm pixels are 2/3"-class, while those with 2.74 µm pixels are 1/1.8"-class. The datasheet values $N_x$, $N_y$ and $p$ are authoritative; the inch label is only a hint.`,
    },
    {
      id: 'pixel-pitch',
      title: 'Pixel pitch and what it implies',
      body: String.raw`Pixel pitch $p$ is usually quoted in micrometres (µm) for square pixels. It fixes three things:

1. **Image-side sampling frequency.** The image-side sampling frequency is $f_s = 1/p$. The Nyquist limit is $f_N = 1/(2p)$, in line pairs per millimetre (lp/mm) when $p$ is in mm. For $p = 2.74$ µm: $f_N = 1/(2 \times 0.00274) \approx 182.5$ lp/mm.
2. **Lens resolution requirement.** A lens whose MTF has collapsed well before $f_N$ will blur the image across several pixels. Extra pixels then add data but not information.
3. **Light and noise per pixel.** A smaller pixel collects fewer photons at the same irradiance, so the full-well capacity and shot-noise-limited SNR fall (see Module 6).

> [!PRINCIPLE]
> A lens "megapixel rating" is really a statement about the smallest pixel pitch, over a given image circle, for which the lens still delivers useful contrast. A "5 MP, 2/3-inch" lens was most likely specified for about 3.45 µm pixels ($f_N \approx 145$ lp/mm). On a 2.74 µm sensor ($f_N \approx 182$ lp/mm) the same lens may give lower edge contrast near Nyquist. Compare MTF curves; don't rely on marketing megapixels.`,
    },
    {
      id: 'fov',
      title: 'Horizontal and vertical field of view',
      body: String.raw`The **field of view** (FOV) is the object-side area imaged onto the sensor. With optical magnification $m$ (image size ÷ object size):

$$FOV_H = \frac{W_s}{m}, \qquad FOV_V = \frac{H_s}{m}$$

For a lens focused at infinity or at a long distance, the **angular** field of view is:

$$\theta_H = 2\arctan\!\left(\frac{W_s}{2f}\right)$$

and at an object distance $u \gg f$, $FOV_H \approx W_s\,u/f$.

**Choosing which axis limits the FOV.** If the inspection area is square, for example 15 × 15 mm, but the sensor is 6.75 × 5.61 mm, the **shorter sensor side** must cover 15 mm. The longer side then sees more than 15 mm. That surplus is extra margin, not wasted pixels: it absorbs part placement tolerance.

> [!TROUBLESHOOT]
> If the measured FOV differs from the calculated one by more than a few percent, check three things. Is the real working distance measured from the right reference? Has the lens focus ring changed the magnification (focus breathing)? Is the lens the focal length you think it is (many lenses are 5–10 % off nominal)?`,
    },
    {
      id: 'magnification',
      title: 'Optical magnification',
      body: String.raw`**Primary magnification** (PMAG) is the ratio of image size to object size:

$$m = \frac{h_i}{h_o} = \frac{\text{sensor dimension}}{\text{FOV dimension}} = \frac{v}{u}$$

where $u$ is the object distance and $v$ the image distance, both measured from the corresponding principal planes (thin-lens model: from the lens itself).

| Magnification | Typical regime |
|---|---|
| $m < 0.05$ | Wide-area inspection, robot guidance |
| $0.05 - 0.3$ | General inspection with standard C-mount lenses |
| $0.3 - 1$ | Close-up / macro; needs extension tubes or macro lenses |
| $\geq 1$ | Microscopy-like; macro or telecentric optics |

> [!WARNING]
> A standard C-mount lens designed for objects about 100 mm to infinity away is optimised (aberration-corrected) for small magnifications. Forcing it to $m \approx 0.4$ with a long extension tube works geometrically, but sharpness, distortion and field flatness can degrade, sometimes badly at the image corners.`,
    },
    {
      id: 'thin-lens-wd',
      title: 'Working distance and focal-length estimation (thin-lens model)',
      body: String.raw`The Gaussian thin-lens equation links focal length $f$, object distance $u$ and image distance $v$:

$$\frac{1}{f} = \frac{1}{u} + \frac{1}{v}, \qquad m = \frac{v}{u}$$

Eliminating $v$ gives the three design equations used in every lens-selection calculator:

$$f = \frac{u\,m}{1+m}, \qquad u = f\,\frac{1+m}{m}, \qquad v = f\,(1+m)$$

The lens must be moved **away** from the sensor by $\Delta = v - f = f\,m$ compared with its infinity-focus position. This extension is what the focus helicoid or an extension tube provides.

> [!MODEL]
> **Limits of the thin-lens model.**
> - Real lenses are thick: $u$ and $v$ are measured from the front and rear **principal planes**, which can be many millimetres inside (or even outside) the lens body. The **working distance** quoted on datasheets is usually measured from the front of the lens barrel or mechanical flange, so the thin-lens $u$ is larger than the physical WD by an unknown offset.
> - The model ignores aberrations, distortion and focus breathing.
> - The result is a **first estimate** for choosing a candidate lens. Confirm the final FOV with the manufacturer's lens calculator, or by imaging a calibration target.

**Minimum object distance (MOD).** Every fixed-focal-length lens has a closest focus distance. Closer focus requires more extension than the helicoid provides. Extension tubes (spacers between lens and camera) add $\Delta$ beyond the helicoid range, at the cost of losing infinity focus and degrading off-axis performance.

| Need | Practical solution |
|---|---|
| Slightly closer than MOD | Extension tube 0.5–5 mm |
| $m \approx 0.2 - 1$ with good corner sharpness | Dedicated macro lens or fixed-magnification lens |
| Magnification independent of height; low perspective error | **Object-side telecentric lens** |`,
    },
    {
      id: 'pixel-scale',
      title: 'Pixels per millimetre, millimetres and micrometres per pixel',
      body: String.raw`The object-side pixel scale is the pixel pitch projected through the lens:

$$s = \frac{p}{m} \;[\text{µm/px}], \qquad \text{pixels per mm} = \frac{1000}{s} = \frac{N}{FOV}$$

Equivalently $s = FOV / N$ along an axis. The two expressions agree only if the FOV was itself computed from the same sensor dimension.

> [!MISCONCEPTION]
> "7.3 µm/px means I can measure to ±7.3 µm" or "…to ±3.65 µm (half a pixel)". Neither follows. The pixel scale is the **sampling interval**. Edge-based subpixel algorithms can locate a well-lit, sharp, high-contrast edge to a fraction of a pixel. The result is still only as good as the optics, calibration, mechanics and the physical edge itself.

**Colour sensors.** With a Bayer CFA, each colour channel samples at twice the pitch, and the edge position depends on demosaicing (Module 9). For metrology, a **monochrome** variant of the same camera is strongly preferred. It gives full-resolution luminance and higher sensitivity (no colour filters).`,
    },
    {
      id: 'sampling-vs-accuracy',
      title: 'Spatial sampling vs actual measurement accuracy',
      body: String.raw`| Term | Meaning | Set by |
|---|---|---|
| **Spatial sampling / resolution** | Distance on the object between adjacent pixel centres | $p/m$ |
| **Optical resolution** | Smallest detail the lens can separate with useful contrast | MTF, f-number, diffraction, aberrations |
| **Repeatability (precision)** | Spread of repeated measurements of the same part | Noise, vibration, illumination stability, algorithm |
| **Accuracy (trueness + precision)** | Closeness of measurement to the true value | All of the above **plus** calibration, distortion, perspective, temperature, reference standard |

**Rules of thumb used in industry.**

- **Tolerance-to-uncertainty ratio:** measurement uncertainty should be 1/10 of the tolerance band (10:1, "gauge maker's rule"). A ratio of 4:1 is often accepted as a minimum.
- **Pixels across the tolerance band:** many integrators want ≥ 3–10 pixels per tolerance band for pixel-level algorithms. With robust subpixel edge fitting, 1–2 pixels can suffice, *if* the rest of the budget is controlled.
- **Achievable subpixel repeatability:** about 0.05–0.1 px on clean, back-lit edges with good SNR; 0.2–0.5 px on front-lit, textured or burred edges.

> [!PRINCIPLE]
> Accuracy cannot exceed the quality of the **calibration reference**. To claim ±5 µm you need a calibration artefact certified to ≤ ±1 µm, plus a method (e.g., gauge R&R) that demonstrates the system's uncertainty on real parts.`,
    },
    {
      id: 'subpixel',
      title: 'Subpixel measurement',
      body: String.raw`An optical edge is not a step on the sensor. The lens PSF blurs it into a ramp several pixels wide. Because the ramp is sampled at several pixels, its centre can be estimated with sub-pixel resolution:

- **Gradient-peak interpolation:** fit a parabola to the three gradient samples around the maximum; the vertex gives the edge.
- **Moment / centroid methods** over the gradient profile.
- **Model fitting:** fit an error function (integrated Gaussian) or a line/circle model to many edge points (least squares). Averaging $n$ independent points reduces random error roughly by $1/\sqrt{n}$.

Subpixel accuracy depends on **SNR**, **blur width** (too sharp a step gives aliasing; too blurred a step gives low slope), **linearity** of the sensor response, **uniform illumination** and the absence of **systematic** errors. Systematic errors such as distortion, perspective and the edge-position bias of front lighting are not reduced by averaging.`,
    },
    {
      id: 'uncertainty',
      title: 'Measurement uncertainty budget',
      body: String.raw`The GUM (JCGM 100) approach combines independent standard uncertainties $u_i$ by root-sum-of-squares and expands with a coverage factor $k$ (≈95 % for $k = 2$):

$$u_c = \sqrt{\sum_i u_i^2}, \qquad U = k\,u_c$$

A uniform (rectangular) error of half-width $a$ contributes $u = a/\sqrt{3}$. Typical contributors for a 2D dimensional system:

| Contributor | Typical treatment |
|---|---|
| Edge localisation (noise) | Measured repeatability σ in px × scale |
| Pixel quantisation (no subpixel) | $s/\sqrt{12}$ per edge |
| Calibration reference | Certificate uncertainty |
| Residual lens distortion after calibration | Calibration residual RMS |
| Perspective (height variation $\Delta z$) | $L\,\Delta z / u$ for entocentric lenses |
| Thermal expansion | $L\,\alpha\,\Delta T$ |
| Vibration / motion blur | Measured or modelled |
| Part presentation / tilt | $L(1-\cos\phi)$ |

> [!CALCULATED]
> Perspective example: an entocentric lens at $u = 44$ mm imaging a 15 mm feature whose surface height varies by $\Delta z = 0.1$ mm. The size error is $15 \times 0.1 / 44 \approx 0.034$ mm = **34 µm**. That is seven times the whole ±5 µm target. This is why precision gauging uses telecentric optics.`,
    },
    {
      id: 'calibration-tolerance',
      title: 'Calibration and optical / mechanical tolerance',
      body: String.raw`**Calibration** maps pixel coordinates to world units and removes systematic errors:

1. **Scale calibration:** image a certified gauge (glass scale, dot grid) and derive µm/px. This assumes the part sits in the same plane.
2. **Intrinsic calibration:** estimate focal length, principal point and distortion coefficients (Zhang's method, OpenCV \`calibrateCamera\`).
3. **Extrinsic / plane calibration:** relate the camera to the measurement plane (homography) or to the machine coordinate system.

**Tolerances that move the result after calibration:**

- Focus ring or iris moved (changes magnification and distortion). Lock the screws and use lenses with locking rings.
- WD change from fixture wear or part thickness; in entocentric systems the scale changes by $\Delta u/u$.
- Lens–sensor tilt (Scheimpflug effect, keystone).
- Temperature: steel grows by about 11.5 µm/m/K, aluminium by about 23 µm/m/K. For a 100 mm aluminium mount, a 5 K change gives 11.5 µm.

> [!TROUBLESHOOT]
> Measurements drift during the morning warm-up? Log camera temperature and the measured value of a fixed reference artefact over several hours. A monotonic drift correlated with temperature points to thermal expansion of the mount or lens, not the algorithm.`,
    },
    {
      id: 'case-study-specs',
      title: 'Case study, part 1: verified hardware specifications',
      body: String.raw`**Task:** FOV 15 × 15 mm; working-distance scenarios 20 mm and 100 mm; target accuracy ±5 µm; candidate camera Baumer VCXU.2-57C; candidate lens OPT 12 mm 1:1.8, C-mount, 2/3", 5 MP.

> [!VERIFIED]
> **Baumer VCXU.2-57C** (Baumer datasheet, 2025-07-22 revision):
> - Sensor: Sony **IMX548** (Pregius S, Gen 4), colour, **global shutter**, CMOS, **1/1.8"** format
> - Resolution: **2464 × 2048 px**; pixel size **2.74 × 2.74 µm**
> - Up to **75 fps** at full resolution; interface **USB 3.0 (5 Gbit/s)**, Micro-B connector; **C-mount**
> - Pixel formats include BayerRG8/10/12, BayerRG12 Packed, Mono8/10/12, Mono12 Packed, RGB8, BGR8
>
> **EMVA 1288 report (release 3.1) for the same model**, measured in BayerRG12: QE 53.3 % at 533 nm; saturation capacity ≈ 9 690 e⁻; temporal dark noise ≈ 2.57 e⁻; dynamic range ≈ 69.6 dB; SNRmax ≈ 39.9 dB; system gain K ≈ 0.404 DN/e⁻.

> [!CALCULATED]
> Active area: $W_s = 2464 \times 2.74\ \text{µm} = 6.751$ mm; $H_s = 2048 \times 2.74\ \text{µm} = 5.612$ mm; diagonal $D_s = \sqrt{6.751^2 + 5.612^2} = 8.779$ mm.

> [!ASSUMPTION]
> The exact OPT catalogue number (e.g. an OPT-C1218-5M-type part) was not supplied, so its minimum object distance, MTF and distortion are **unverified** here. Values below that depend on them are marked as assumptions. Read them from the specific OPT datasheet before purchase.

**Image-circle compatibility.** A lens designed for 2/3" covers an image circle of about 11 mm. That exceeds the 8.78 mm diagonal of the IMX548, so the lens **covers** this sensor without vignetting from the image circle. The 1/1.8" sensor uses only the central part of the lens field, which is usually its best region. Resolution compatibility is a separate question: see the next section.`,
    },
    {
      id: 'case-study-geometry',
      title: 'Case study, part 2: geometry at 20 mm and 100 mm',
      body: String.raw`**Step 1 — required magnification.** The short sensor side (5.612 mm) must cover 15 mm:

$$m = \frac{5.612}{15} = 0.3741$$

The long side then sees $6.751/0.3741 = 18.05$ mm, giving an 18.05 × 15.0 mm FOV.

**Step 2 — pixel scale.** $s = p/m = 2.74/0.3741 = 7.32$ µm/px (check: $15\ \text{mm} / 2048 = 7.32$ µm). That is about 136.5 px/mm.

**Step 3 — focal length for each working distance** (thin lens, with $u \approx$ WD):

| Scenario | $f = u\,m/(1+m)$ | Image distance $v = m u$ | Extension $f m$ |
|---|---|---|---|
| WD 20 mm | $20 \times 0.3741/1.3741 = $ **5.45 mm** | 7.48 mm | 2.04 mm |
| WD 100 mm | $100 \times 0.3741/1.3741 = $ **27.2 mm** | 37.4 mm | 10.2 mm |

**Step 4 — what the 12 mm lens actually does.**

| Distance | Result with $f = 12$ mm |
|---|---|
| For $m = 0.3741$ | $u = 12 \times 1.3741/0.3741 = $ **44.1 mm**, $v = 16.49$ mm, extension 4.49 mm |
| At $u = 100$ mm | $m = 12/(100-12) = 0.136$; FOV ≈ **49.5 × 41.2 mm**; 20.1 µm/px |
| At $u = 20$ mm | $v = 30$ mm, $m = 1.5$; FOV ≈ **4.5 × 3.7 mm**; extension 18 mm |

> [!CALCULATED]
> - **WD 20 mm:** a 5.45 mm C-mount lens physically focusing at 20 mm from its principal plane, at $m \approx 0.37$, is impractical. Wide-angle C-mount lenses have retrofocus designs with principal planes far from the barrel, so the barrel would nearly touch the part, and distortion is high. The 12 mm lens at 20 mm gives the wrong magnification (1.5×) and needs 18 mm of extension. **Not feasible with standard optics.** A 20 mm working distance points to a macro or telecentric lens specified for that WD, or a coaxial-illuminated microscope-type objective.
> - **WD 100 mm:** about a 25–27 mm lens fits ($f = 25$ mm gives $m = 25/75 = 0.333$, FOV 20.3 × 16.8 mm, 8.2 µm/px, with about 8.3 mm of extension). The 12 mm lens at 100 mm gives about 49 × 41 mm and 20 µm/px: **3× too coarse**.
> - **The 12 mm lens works only near u ≈ 44 mm**, with about 4.5 mm of extension. This assumes the lens MOD allows it or a spacer is added (**unverified**).

**Step 5 — lens resolution check.** The sensor Nyquist frequency is $1/(2 \times 0.00274) = 182.5$ lp/mm. A lens marketed as "5 MP 2/3"" was presumably designed for about 3.45 µm pixels (Nyquist 145 lp/mm). Its MTF near 180 lp/mm is unknown without the datasheet, and it degrades further when the lens is used at $m = 0.37$ with extension. **Diffraction:** the working f-number is $N_w = N(1+m)$. At f/4, $N_w = 5.5$ and the Airy disc diameter is $2.44 \times 0.55 \times 5.5 = 7.4$ µm ≈ 2.7 px. This is acceptable for edge fitting, but it also shows that stopping down for depth of field will soon limit resolution.`,
    },
    {
      id: 'case-study-accuracy',
      title: 'Case study, part 3: is ±5 µm achievable?',
      body: String.raw`The tolerance band is 10 µm (±5 µm), or $10/7.32 = 1.37$ px at the computed scale.

| Criterion | Requirement | This setup |
|---|---|---|
| 10:1 rule | $U \le 1$ µm ≈ 0.14 px | Needs ~0.1 px systematic + random accuracy: at the edge of what is possible even with telecentric back-lighting |
| 4:1 minimum | $U \le 2.5$ µm ≈ 0.34 px | Possible only with telecentric optics, back-light, mono sensor, careful calibration and thermal control |
| Perspective error (entocentric, $u ≈ 44$ mm) | — | 0.1 mm height change → 34 µm error (see Uncertainty section). **Dominant.** |
| Bayer colour sensor | — | Effective luminance sampling is degraded; demosaicing adds edge bias. Prefer VCXU.2-57M (mono) |

> [!ESTIMATE]
> **Conclusion.** With the VCXU.2-57C plus a standard 12 mm entocentric lens, **±5 µm accuracy over a 15 mm field is not a credible specification**. Repeatability of a few µm on a perfectly presented, back-lit part is plausible. Accuracy (including part height variation, distortion residuals and temperature) is not. Recommended direction:
> 1. Monochrome sensor of the same family (or more pixels, e.g. 12–24 MP, to reach ≤ 3 µm/px).
> 2. **Object-side telecentric lens** with $m \approx 0.37$ (or 0.5 with a smaller FOV), specified for 2/3" or 1/1.8" sensors.
> 3. Telecentric (collimated) back-light for outer contours; coaxial light for flat features.
> 4. Calibration against a certified glass dot-grid, with distortion correction; then verify with a gauge R&R study on real parts.
> 5. Thermal and mechanical stability: rigid mount, temperature logging.
> 6. If ±5 µm is required only on a few features, consider several smaller FOVs at higher magnification rather than one 15 mm field.

These conclusions use the thin-lens model and published camera data; lens-dependent values must be confirmed with the specific lens datasheet and a measured validation.`,
    },
  ],
  keyFormulas: [
    { label: 'Sensor size', tex: String.raw`W_s = N_x\,p,\; H_s = N_y\,p` },
    { label: 'Magnification', tex: String.raw`m = \frac{\text{sensor size}}{FOV} = \frac{v}{u}` },
    { label: 'Thin lens', tex: String.raw`\frac{1}{f} = \frac{1}{u} + \frac{1}{v}` },
    { label: 'Focal length for a WD', tex: String.raw`f = \frac{u\,m}{1+m}` },
    { label: 'Object distance', tex: String.raw`u = f\,\frac{1+m}{m}` },
    { label: 'Pixel scale', tex: String.raw`s = \frac{p}{m} = \frac{FOV}{N}` },
    { label: 'Nyquist frequency', tex: String.raw`f_N = \frac{1}{2p}` },
    { label: 'Combined uncertainty', tex: String.raw`U = k\sqrt{\textstyle\sum u_i^2}` },
  ],
  workedExamples: [
    {
      title: 'FOV for a 25 mm lens at 300 mm on a 5 MP 3.45 µm sensor',
      problem: String.raw`A 2448 × 2048 sensor with 3.45 µm pixels uses a 25 mm lens at an object distance of 300 mm (thin lens). Find the magnification, FOV and pixel scale.`,
      solution: String.raw`1. Sensor: $W_s = 2448 \times 3.45\ \text{µm} = 8.446$ mm; $H_s = 2048 \times 3.45\ \text{µm} = 7.066$ mm.
2. $m = f/(u - f) = 25/275 = 0.0909$.
3. $FOV_H = 8.446/0.0909 = 92.9$ mm; $FOV_V = 7.066/0.0909 = 77.7$ mm.
4. $s = 3.45/0.0909 = 37.95$ µm/px ≈ 0.038 mm/px (check: $92.9/2448 = 0.0380$ mm).`,
    },
    {
      title: 'Required focal length for a 15 mm FOV at 100 mm (VCXU.2-57C)',
      problem: String.raw`The VCXU.2-57C has a 5.612 mm short side. What focal length images a 15 mm field at $u = 100$ mm, and how much extension is required?`,
      solution: String.raw`1. $m = 5.612/15 = 0.3741$.
2. $f = u\,m/(1+m) = 100 \times 0.3741/1.3741 = 27.23$ mm.
3. $v = m u = 37.41$ mm; extension beyond infinity focus $= v - f = 10.18$ mm (equivalently $f m = 27.23 \times 0.3741 = 10.19$ mm).
4. The closest standard focal length is 25 mm: $m = 25/(100-25) = 0.333$ gives a short-side FOV of $5.612/0.333 = 16.8$ mm (slightly larger than required, which is acceptable), at 8.2 µm/px.`,
    },
    {
      title: 'Uncertainty budget for a 10 mm gap measurement',
      problem: String.raw`Scale 7.32 µm/px. Contributors: edge repeatability 0.1 px per edge (2 edges); calibration reference ±1 µm (rectangular); residual distortion 1.5 µm (standard); thermal ±2 µm (rectangular). Find $U$ ($k=2$).`,
      solution: String.raw`1. Edge: $0.1 \times 7.32 = 0.732$ µm per edge; two independent edges give $0.732\sqrt2 = 1.035$ µm.
2. Calibration: $1/\sqrt3 = 0.577$ µm.
3. Distortion: 1.5 µm.
4. Thermal: $2/\sqrt3 = 1.155$ µm.
5. $u_c = \sqrt{1.035^2 + 0.577^2 + 1.5^2 + 1.155^2} = \sqrt{1.071 + 0.333 + 2.25 + 1.334} = \sqrt{4.988} = 2.233$ µm.
6. $U = 2 \times 2.233 = 4.47$ µm. This barely fits inside ±5 µm, with no allowance for perspective or part presentation. It fails the 4:1 rule (which needs $U \le 2.5$ µm).`,
    },
  ],
  revisionQuestions: [
    { q: 'Why is the "2/3 inch" label not the diagonal of the sensor?', a: 'It is a legacy vidicon-tube size class. The usable diagonal is about 2/3 of the nominal value: 2/3" ≈ 11 mm.' },
    { q: 'Derive the focal length needed for magnification m at object distance u.', a: String.raw`From $1/f = 1/u + 1/v$ and $v = m u$: $1/f = (1+m)/(m u)$, so $f = u m/(1+m)$.` },
    { q: 'Why must the shorter sensor side cover a square FOV?', a: 'Otherwise the shorter side would see less than the required dimension. The longer side automatically sees more.' },
    { q: 'What is the difference between mm/pixel and measurement accuracy?', a: 'mm/pixel is the sampling interval. Accuracy is the deviation from the true value, including calibration, optics, mechanics, thermal and algorithmic errors.' },
    { q: 'Why do telecentric lenses help precision gauging?', a: 'Their magnification is (nearly) independent of object distance within the telecentric depth, which removes perspective error from height and position variation.' },
    { q: 'What sets the minimum object distance of a lens?', a: 'The maximum extension of its focusing mechanism. Closer focus needs more lens-to-sensor distance (v = f(1+m)).' },
    { q: 'Why prefer a mono sensor for metrology?', a: 'Every pixel samples luminance at full resolution with no CFA, interpolation bias or colour-filter light loss.' },
  ],
  exercises: [
    {
      title: 'Redesign the ±5 µm system',
      task: String.raw`Using the calculators (FOV, magnification, pixel-mm, uncertainty budget), propose a camera and lens combination that reaches **U ≤ 2.5 µm** for a 15 mm feature. State the sensor, pixel pitch, magnification, pixel scale, and every budget term with its source (verified/assumed/estimated).`,
      hint: 'Try a 20+ MP mono sensor with ~2.5 µm pixels and an object-side telecentric lens. Halving the pixel scale halves the edge-noise term, but distortion and thermal terms remain.',
    },
    {
      title: 'Measure your real magnification',
      task: 'Image a steel ruler at your normal working distance. Measure the pixel distance between two millimetre marks 10 mm apart at the image centre and at the image corner. Compute µm/px at both positions and explain the difference.',
      hint: 'The difference reveals distortion and/or tilt. A 1 % difference over 10 mm is 100 µm!',
    },
  ],
  quiz: [
    { q: 'A 2464 × 2048 sensor with 2.74 µm pixels has an active width of:', options: ['5.61 mm', '6.75 mm', '8.78 mm', '11 mm'], answer: 1, explanation: '2464 × 2.74 µm = 6751 µm = 6.75 mm.' },
    { q: 'Magnification needed to image 15 mm onto 5.612 mm:', options: ['0.267', '0.374', '2.67', '1.37'], answer: 1, explanation: '5.612 / 15 = 0.3741.' },
    { q: 'For m = 0.374 and u = 100 mm (thin lens), f ≈', options: ['37.4 mm', '27.2 mm', '12 mm', '73 mm'], answer: 1, explanation: 'f = u·m/(1+m) = 37.41/1.3741 = 27.2 mm.' },
    { q: 'A 12 mm lens focused at u = 100 mm gives m ≈', options: ['0.12', '0.136', '0.374', '1.5'], answer: 1, explanation: 'm = f/(u−f) = 12/88 = 0.136.' },
    { q: 'Nyquist frequency of a 2.74 µm pixel:', options: ['91 lp/mm', '145 lp/mm', '182 lp/mm', '365 lp/mm'], answer: 2, explanation: '1/(2 × 0.00274 mm) = 182.5 lp/mm.' },
    { q: 'A rectangular error of half-width a has standard uncertainty:', options: ['a', 'a/2', 'a/√3', 'a/√12'], answer: 2, explanation: 'Uniform distribution: σ = a/√3 (or width/√12).' },
    { q: 'Which change removes perspective error caused by part height variation?', options: ['Higher resolution sensor', 'Object-side telecentric lens', 'Smaller f-number', 'Colour sensor'], answer: 1, explanation: 'Telecentric optics keep magnification constant over the telecentric depth.' },
    { q: 'Does a 2/3" lens cover a 1/1.8" sensor?', options: ['Yes, the image circle (~11 mm) exceeds the 8.8 mm diagonal', 'No, the formats are incompatible', 'Only with an adapter', 'Only for mono sensors'], answer: 0, explanation: 'A larger-format lens covers a smaller sensor; the reverse causes vignetting.' },
  ],
  flashcards: [
    { front: 'Pixel scale formula', back: 's = p / m = FOV / N' },
    { front: 'Thin-lens focal length for given u and m', back: 'f = u·m / (1+m)' },
    { front: 'Image distance', back: 'v = f(1+m)' },
    { front: 'Extension required beyond infinity focus', back: 'Δ = v − f = f·m' },
    { front: 'VCXU.2-57C sensor', back: 'Sony IMX548, 2464×2048, 2.74 µm, 1/1.8", global shutter (verified, Baumer datasheet)' },
    { front: 'Gauge maker’s rule', back: 'Measurement uncertainty ≤ 1/10 of tolerance (4:1 often the accepted minimum)' },
    { front: 'Working f-number', back: 'N_w = N(1+m) for a symmetric lens' },
    { front: 'Perspective size error (entocentric)', back: 'ΔL ≈ L·Δz/u' },
    { front: 'Airy disk diameter', back: '2.44·λ·N_w' },
    { front: 'Why colour sensors are poor for metrology', back: 'CFA sampling + demosaicing bias the edge location and reduce effective luminance resolution' },
  ],
  glossary: [
    { term: 'Primary magnification (PMAG)', definition: 'Ratio of image size on the sensor to object size.' },
    { term: 'Working distance (WD)', definition: 'Distance from the front of the lens (mechanical reference) to the object; differs from the thin-lens object distance.' },
    { term: 'Minimum object distance (MOD)', definition: 'Closest object distance at which a lens can focus without accessories.' },
    { term: 'Extension tube', definition: 'Spacer between lens and camera that increases the image distance to allow closer focus and higher magnification.' },
    { term: 'Telecentric lens', definition: 'Lens whose chief rays are parallel to the optical axis in object space, giving magnification independent of object distance.' },
    { term: 'Pixel scale', definition: 'Object-space distance corresponding to one pixel pitch, e.g. µm/px.' },
    { term: 'Subpixel', definition: 'Estimating a feature location with resolution finer than one pixel by interpolating intensity or gradient profiles.' },
    { term: 'Expanded uncertainty', definition: 'U = k·u_c, an interval expected to contain the true value with a stated coverage probability.' },
    { term: 'Gauge R&R', definition: 'Repeatability and reproducibility study quantifying measurement system variation.' },
    { term: 'Optical format', definition: 'Legacy inch-based sensor size class that indicates the required image circle.' },
  ],
  references: [
    { title: 'Baumer VCXU.2-57C datasheet (2025-07-22)', url: 'https://media.baumer.com/Baumer_VCXU.2-57C_EN_20250722_DS.pdf', kind: 'datasheet' },
    { title: 'Baumer VCXU.2-57C EMVA 1288 report', url: 'https://media.baumer.com/EMVA_VCXU.2-57C_CID014003_External.pdf', kind: 'datasheet' },
    { title: 'JCGM 100:2008 — Guide to the Expression of Uncertainty in Measurement (GUM)', url: 'https://www.bipm.org/en/committees/jc/jcgm/publications', kind: 'standard' },
    { title: 'Edmund Optics — Imaging Electronics 101 / Lens selection resources', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/', kind: 'reference' },
    { title: 'OpenCV — Camera calibration tutorial', url: 'https://docs.opencv.org/4.x/dc/dbb/tutorial_py_calibration.html', kind: 'documentation' },
    { title: 'Z. Zhang, "A Flexible New Technique for Camera Calibration" (Microsoft Research, 2000)', url: 'https://www.microsoft.com/en-us/research/publication/a-flexible-new-technique-for-camera-calibration/', kind: 'article' },
  ],
};

export default chapter;
