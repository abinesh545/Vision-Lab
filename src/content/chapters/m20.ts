import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm20',
  module: 20,
  title: 'Stereo Vision and Triangulation',
  description:
    'Binocular geometry, disparity, epipolar rectification, stereo matching, depth and its uncertainty – with the Intel RealSense D405 as a case study.',
  domain: '3D Measurement',
  difficulty: 'Advanced',
  readingMinutes: 55,
  prerequisites: ['m03', 'm05', 'm24'],
  related: ['m17', 'm21', 'm22', 'm25'],
  calculators: ['stereo-depth', 'stereo-uncertainty', 'focal-length', 'fov', 'uncertainty-budget'],
  simulators: ['stereo'],
  summary: String.raw`A single camera maps every point along a ray to the same pixel, so **depth is lost**. Two cameras separated by a **baseline** $B$ see the same 3D point at different image columns; the difference is the **disparity** $d$. For a rectified pair:

$$Z = \frac{f_{px}\,B}{d}$$

Depth is **inversely** proportional to disparity, so depth resolution degrades with the **square** of distance:

$$\Delta Z \approx \frac{Z^2}{f_{px} B}\,\Delta d$$

Everything else in stereo – calibration (intrinsics, extrinsics, distortion), rectification, epipolar search, matching cost, sub-pixel interpolation, filtering, point-cloud generation – exists to estimate $d$ accurately and convert it to metric $X, Y, Z$. The **Intel RealSense D405** is a short-range stereo camera (ideal range ≈ 7–50 cm, 18 mm baseline, global shutter, no IR projector) whose numbers make these trade-offs very concrete.`,
  sections: [
    {
      id: 'monocular-limits',
      title: 'Monocular vision: why one camera cannot measure depth',
      body: String.raw`The pinhole model projects a 3D point $(X, Y, Z)$ in camera coordinates onto the image:

$$u = f_x \frac{X}{Z} + c_x, \qquad v = f_y \frac{Y}{Z} + c_y$$

Scaling $(X,Y,Z)$ by any $\lambda > 0$ gives the **same** $(u,v)$. All points on the ray through the optical centre are indistinguishable. A monocular system can measure metric size only if it knows $Z$ from somewhere else: a fixed, calibrated working plane (2D measurement on a conveyor), a known object size, focus/defocus cues, structured light, motion (structure-from-motion) or a learned prior.

> [!PRINCIPLE]
> 3D measurement always needs **two viewpoints** of the same point (stereo, motion), or **one viewpoint plus a known projected pattern** (laser line, structured light), or a **time measurement** (ToF/LiDAR). Module 22 compares them.`,
    },
    {
      id: 'binocular-geometry',
      title: 'Binocular geometry, baseline and disparity',
      body: String.raw`Consider two identical, parallel cameras whose optical centres are separated by the **baseline** $B$ along the x-axis (a *rectified* configuration). A point at depth $Z$ and lateral position $X$ (measured from the left camera centre) projects to:

$$x_L = f\frac{X}{Z}, \qquad x_R = f\frac{X - B}{Z}$$

Disparity is the difference:

$$d = x_L - x_R = \frac{f B}{Z} \quad\Longrightarrow\quad Z = \frac{f B}{d}$$

with $f$ and $d$ in **the same unit** – in practice both in **pixels** ($f_{px} = f_{mm} / p_{mm}$ with pixel pitch $p$), and $B$ in mm giving $Z$ in mm.

Similar triangles give the geometric intuition: the triangle formed by the two optical centres and the 3D point is similar to the triangle formed by the two image points and the point – the image "baseline" shrinks as the point moves away.

| Parameter | Increase it → |
|---|---|
| Baseline $B$ | More disparity per mm of depth ⇒ better depth resolution, but larger minimum distance and more occlusion |
| Focal length $f_{px}$ (or resolution) | Better depth resolution, narrower FOV, larger minimum distance (disparity exceeds search range) |
| Distance $Z$ | Disparity falls as 1/Z; error grows as $Z^2$ |

> [!MISCONCEPTION]
> "A higher resolution stereo camera measures further." It improves $f_{px}$ and thus precision at a given $Z$, but the matcher must search more disparities (compute cost), and the minimum distance increases because near objects exceed the disparity search range.`,
    },
    {
      id: 'epipolar-geometry',
      title: 'Epipolar geometry',
      body: String.raw`For **general** (non-parallel) camera poses, a point seen at pixel $\mathbf{x}_L$ in the left image must lie, in the right image, on a line – the **epipolar line**. The line is the projection of the left ray into the right camera.

The constraint is expressed by the **fundamental matrix** $F$ (pixels) or **essential matrix** $E$ (normalised coordinates):

$$\mathbf{x}_R^\top F\, \mathbf{x}_L = 0, \qquad E = [\mathbf{t}]_\times R, \qquad F = K_R^{-\top} E K_L^{-1}$$

where $R, \mathbf{t}$ are the rotation and translation between the cameras (extrinsics) and $K$ are the intrinsic matrices.

Why it matters: it reduces correspondence search from **2D** (whole image) to **1D** (one line), cutting computation and false matches by orders of magnitude.

All epipolar lines pass through the **epipoles** – the image of the other camera's centre.`,
    },
    {
      id: 'intrinsics-extrinsics',
      title: 'Camera intrinsics, extrinsics and distortion coefficients',
      body: String.raw`**Intrinsics** describe one camera's projection:

$$K = \begin{bmatrix} f_x & s & c_x\\ 0 & f_y & c_y \\ 0 & 0 & 1 \end{bmatrix}$$

- $f_x, f_y$: focal lengths in pixels (≈ $f_{mm}/p_{mm}$)
- $c_x, c_y$: principal point (where the optical axis hits the sensor), in pixels
- $s$: skew (≈ 0 for modern sensors)

**Distortion coefficients** (Brown–Conrady model used by OpenCV): radial $k_1, k_2, k_3$ and tangential $p_1, p_2$:

$$x_d = x(1 + k_1 r^2 + k_2 r^4 + k_3 r^6) + 2p_1 xy + p_2(r^2 + 2x^2)$$

and similarly for $y$, with normalised coordinates $x = X/Z$, $y = Y/Z$, $r^2 = x^2 + y^2$.

**Extrinsics**: rotation $R$ (3×3) and translation $\mathbf{t}$ (3×1) from one camera to the other (or to a world frame). For stereo, $\|\mathbf{t}\|$ is the baseline.

**Calibration** (e.g. OpenCV ${'`'}stereoCalibrate${'`'} with a checkerboard or ChArUco target) estimates all of these by minimising **reprojection error**. A typical good result is < 0.2–0.3 px RMS. Errors in $B$ or $f$ produce a **scale error** in Z; errors in rectification produce noise and holes.

> [!TROUBLESHOOT]
> Depth that is consistently off by a fixed percentage ⇒ suspect calibration scale ($f$ or $B$). Depth noisy with many invalid pixels everywhere ⇒ suspect rectification (vertical misalignment) – inspect rectified images: corresponding features must lie on the **same row**.`,
    },
    {
      id: 'rectification',
      title: 'Rectification',
      body: String.raw`**Rectification** warps both images with homographies (plus undistortion) so that:

1. both virtual cameras have the same orientation and focal length;
2. epipolar lines become **horizontal** and **row-aligned**.

After rectification, the match for left pixel $(u, v)$ is searched only at $(u - d, v)$ for $d \in [d_{min}, d_{max}]$. This is what makes hardware stereo matching (FPGA, ASIC like the RealSense D4 Vision Processor) practical: a stream of rows can be matched with line buffers.

Implementation: OpenCV ${'`'}stereoRectify${'`'} → ${'`'}initUndistortRectifyMap${'`'} → ${'`'}remap${'`'}. In RealSense cameras, rectification happens **inside the vision processor** using factory calibration stored on the device, and the host receives already-rectified depth.

> [!PRINCIPLE]
> Rectification is a resampling (interpolation) step: it slightly blurs the image and shifts the effective principal point. The rectified intrinsics (not the raw ones) must be used for $Z = f B / d$.`,
    },
    {
      id: 'stereo-matching',
      title: 'Stereo matching: cost, aggregation, optimisation, sub-pixel',
      body: String.raw`Finding $d$ for each pixel is the hard part. A classic pipeline (Scharstein & Szeliski taxonomy):

1. **Matching cost** for each pixel and candidate disparity – SAD/SSD of intensities, normalised cross-correlation, **Census transform** + Hamming distance (robust to brightness differences between cameras).
2. **Cost aggregation** over a window (block matching) or along multiple paths (**Semi-Global Matching, SGM**) to enforce smoothness.
3. **Disparity selection** – winner-takes-all over the cost volume.
4. **Sub-pixel refinement** – fit a parabola through the costs at $d-1, d, d+1$:

$$d_{sub} = d + \frac{C_{d-1} - C_{d+1}}{2\,(C_{d-1} - 2C_d + C_{d+1})}$$

5. **Post-processing / validation** – left–right consistency check (occlusions), uniqueness ratio, texture threshold, speckle filter, hole filling, temporal filtering.

**Failure modes**

| Situation | Why matching fails |
|---|---|
| Textureless surfaces (white walls, matte plastic) | All candidates have similar cost ⇒ ambiguous |
| Repetitive patterns (grids, fabrics) | Multiple minima ⇒ wrong disparity |
| Specular/shiny surfaces | Reflection appears at different positions in each camera |
| Occlusions near edges | Point visible in one camera only |
| Transparent objects | Background seen through object |
| Motion with rolling shutter | Cameras capture rows at different times |

**Passive vs active stereo**: passive stereo relies on natural texture; **active stereo** adds an IR pattern projector so even textureless surfaces get texture. The pattern does not need to be known (unlike structured light) – it only provides texture for matching.`,
    },
    {
      id: 'depth-and-xyz',
      title: 'From disparity to depth map, XYZ and point clouds',
      body: String.raw`Given rectified intrinsics $(f_x, f_y, c_x, c_y)$ and baseline $B$:

$$Z = \frac{f_x B}{d},\qquad X = \frac{(u - c_x)\,Z}{f_x},\qquad Y = \frac{(v - c_y)\,Z}{f_y}$$

Equivalently OpenCV's reprojection matrix $Q$ maps $(u, v, d, 1)$ to homogeneous $(X, Y, Z, W)$ (${'`'}reprojectImageTo3D${'`'}).

**Depth map** representation: an image whose pixel value is $Z$. RealSense uses **Z16**: unsigned 16-bit integers multiplied by a *depth scale* (default 1 mm per unit for D400 cameras; the D405 is commonly reported to default to 0.1 mm – always query ${'`'}get_depth_scale()${'`'} rather than assuming). Value 0 means **invalid**.

**Point cloud**: the set of $(X, Y, Z)$ (optionally with colour) for all valid pixels – $W \times H$ points maximum. Organised point clouds keep the image grid (useful for neighbourhood operations); unorganised clouds are a list.

> [!WARNING]
> Depth "Z" is the distance along the optical axis, **not** the Euclidean range $\sqrt{X^2+Y^2+Z^2}$. Mixing them up produces curved planes in the point cloud.`,
    },
    {
      id: 'depth-uncertainty',
      title: 'Depth uncertainty: the Z² law',
      body: String.raw`Differentiate $Z = fB/d$ with respect to $d$:

$$\frac{\partial Z}{\partial d} = -\frac{fB}{d^2} = -\frac{Z^2}{fB} \quad\Rightarrow\quad \Delta Z \approx \frac{Z^2}{f_{px} B}\,\Delta d$$

$\Delta d$ is the **disparity uncertainty** in pixels – the RMS sub-pixel matching error. Typical values: 0.05–0.1 px for good texture, 0.2–0.5 px or worse on poor texture.

Consequences:

- Doubling the distance quadruples the depth error.
- Doubling baseline or focal length (in px) halves it.
- Relative error $\Delta Z / Z = Z \Delta d / (f B)$ grows linearly with distance.

Additional error sources (not in the formula): calibration errors (scale), thermal drift of the baseline, rectification errors, systematic bias on slanted surfaces, edge "flying pixels" at depth discontinuities, multipath/specular effects.

> [!MODEL]
> $\Delta Z \approx Z^2 \Delta d / (fB)$ is a **first-order precision model** (random error). It says nothing about **accuracy** (systematic bias). Validate accuracy against a reference (e.g. a flat plate at known distances, gauge blocks).`,
    },
    {
      id: 'd405-case-study',
      title: 'Case study: Intel RealSense D405',
      body: String.raw`> [!VERIFIED]
> From Intel RealSense's D405 product page and the FRAMOS distributor listing:
> - Stereoscopic depth, **global shutter**, ideal range **7 cm – 50 cm** (minimum depth 7 cm at 480p)
> - Depth FOV **87° × 58°** (Intel page; FRAMOS lists 84° × 58° horizontal × vertical – a documented discrepancy, check the current datasheet)
> - Depth resolution up to **1280 × 720**
> - Depth accuracy **±2 % at 50 cm**
> - **Baseline 18 mm** (FRAMOS listing)
> - Left imager also delivers RGB via the D4 Vision Processor's ISP; USB 3.1 Gen 1 / USB 2 Type-C
> - Size 42 × 42 × 23 mm
> - Uses the **Intel RealSense Vision Processor D4**.
>
> The D405 has **no IR pattern projector** (confirmed by RealSense support: "not equipped with an infrared projector component") – it is a passive stereo camera. Maximum depth frame rate is listed by FRAMOS as 30 fps; Intel's page quotes up to 90 fps for the colour stream. Verify the stream modes for your firmware with ${'`'}rs-enumerate-devices${'`'}.

**Derived focal length in pixels** (from FOV; prefer the on-device calibration returned by the SDK):

$$f_{px} = \frac{W/2}{\tan(\text{HFOV}/2)} = \frac{640}{\tan(43.5^\circ)} = \frac{640}{0.9490} \approx 674\,\text{px} \;(1280\text{-wide})$$

> [!CALCULATED]
> Theoretical depth precision for $f_{px} = 674$, $B = 18$ mm, assuming $\Delta d = 0.08$ px RMS (an **assumption** for well-textured surfaces – poor texture can be several times worse):
>
> | Z (mm) | Disparity d (px) | ΔZ (mm) | ΔZ / Z |
> |---|---|---|---|
> | 70 | 173.3 | 0.032 | 0.05 % |
> | 100 | 121.3 | 0.066 | 0.07 % |
> | 200 | 60.7 | 0.264 | 0.13 % |
> | 300 | 40.4 | 0.593 | 0.20 % |
> | 500 | 24.3 | 1.648 | 0.33 % |
>
> $fB = 674 \times 18 = 12\,132$ px·mm. Example at Z = 300 mm: ΔZ = 300² × 0.08 / 12 132 = 7200 / 12 132 = 0.593 mm.

**Why the minimum distance is quoted at 480p.** Stereo processors search a finite disparity range (for the D4 family about 126–128 disparities in the default mode – an **assumption**, confirm in the RealSense tuning white paper). At 1280 × 720, a point at 70 mm has ≈ 173 px disparity – outside that range. At 848 × 480, $f_{px} \approx 674 \times 848/1280 \approx 447$ px and $d = 447 \times 18 / 70 \approx 115$ px – inside the range. Lower resolution ⇒ smaller disparities ⇒ closer minimum distance, at the cost of precision. (*Disparity shift* trades the maximum distance for a closer minimum.)

**Engineering implications**

- Excellent for **close-range** tasks: bin picking of small parts, hand-held scanning, robot wrist cameras, small-object dimensioning.
- Passive: needs **surface texture** and good ambient/white light. Uniform cardboard, black plastic or shiny luggage shells will produce holes.
- ±2 % at 50 cm ⇒ ±10 mm accuracy at that distance – adequate for coarse dimensioning, **not** for micrometre metrology.

> [!WARNING]
> Do not assume the D405 is the final solution for a production dimensioning system (e.g. airport baggage, Module 25): its ideal range ends around 50 cm, while baggage on a conveyor typically requires 1–2 m working distances.`,
    },
    {
      id: 'stereo-selection',
      title: 'Selecting and configuring a stereo system',
      body: String.raw`1. **Define the measurement volume** (min/max Z, width) and required precision at max Z.
2. **Solve for $fB$**: $f_{px} B \geq Z_{max}^2 \Delta d / \Delta Z_{req}$.
3. **Check the minimum distance**: $d_{max} = f_{px}B / Z_{min}$ must fit the matcher's disparity search range.
4. **Check FOV overlap**: the object must be visible in both cameras; overlap shrinks for near objects and large baselines.
5. **Check surface texture**: if poor, choose active stereo or structured light.
6. **Choose shutter**: global shutter for moving scenes; synchronised exposure for both cameras.
7. **Validate**: flat plane fit RMS vs distance, gauge-object length vs reference.

> [!TROUBLESHOOT]
> Holes in the depth map: low texture, over/under-exposure, specular glare, out-of-range distance. Noisy depth: low light (sensor noise), short baseline for the distance, wrong exposure. Systematic tilt or scale: calibration or a deformed mount (thermal or mechanical).`,
    },
    {
      id: 'stereo-in-industry',
      title: 'Practical industrial use',
      body: String.raw`| Application | Why stereo | Watch-outs |
|---|---|---|
| Robot bin picking | Full-frame snapshot, no motion needed | Shiny parts, occlusion; active stereo preferred |
| Pallet / box dimensioning | Large FOV, cheap | Precision at 2–3 m is cm-level |
| Mobile robot navigation | Wide FOV, outdoor capable (passive) | Low texture floors; IMU fusion |
| Hand-eye guidance | Compact wrist cameras (D405 class) | Short range only |

Stereo produces a **dense** depth map in one exposure (unlike laser line scanning, which needs motion), but its precision is limited by the Z² law and texture. For micrometre-level profiles, see Module 21 (laser triangulation).`,
    },
  ],
  keyFormulas: [
    { label: 'Depth from disparity', tex: String.raw`Z = \frac{f_{px}\, B}{d}` },
    { label: 'Depth uncertainty', tex: String.raw`\Delta Z \approx \frac{Z^2}{f_{px} B}\,\Delta d` },
    { label: 'Focal length in pixels', tex: String.raw`f_{px} = \frac{f_{mm}}{p_{mm}} = \frac{W/2}{\tan(\mathrm{HFOV}/2)}` },
    { label: 'Back-projection', tex: String.raw`X = \frac{(u-c_x)Z}{f_x},\quad Y = \frac{(v-c_y)Z}{f_y}` },
    { label: 'Epipolar constraint', tex: String.raw`\mathbf{x}_R^\top F\,\mathbf{x}_L = 0` },
    { label: 'Sub-pixel parabola', tex: String.raw`d_{sub} = d + \frac{C_{d-1} - C_{d+1}}{2(C_{d-1} - 2C_d + C_{d+1})}` },
  ],
  workedExamples: [
    {
      title: 'Depth from a measured disparity',
      problem: String.raw`A rectified stereo pair has $f_{px} = 1400$ px and $B = 60$ mm. A feature has disparity 42.0 px. Find Z and the precision for $\Delta d = 0.1$ px.`,
      solution: String.raw`$Z = 1400 \times 60 / 42 = 84\,000 / 42 = 2000$ mm.

$\Delta Z = 2000^2 \times 0.1 / (1400 \times 60) = 400\,000 / 84\,000 = 4.76$ mm (≈ 0.24 %).`,
    },
    {
      title: 'Required baseline for a target precision',
      problem: String.raw`A bin-picking cell needs ΔZ ≤ 0.5 mm at Z = 800 mm. The camera has $f_{px} = 1200$ px and the matcher achieves Δd = 0.1 px. What baseline is needed?`,
      solution: String.raw`$B \geq Z^2 \Delta d / (f_{px}\,\Delta Z) = 800^2 \times 0.1 / (1200 \times 0.5) = 64\,000 / 600 = 106.7$ mm.

Check minimum distance with a 128-disparity search: $Z_{min} = f B / d_{max} = 1200 \times 106.7 / 128 = 1000$ mm – **larger than 800 mm!** The matcher could not see the parts. Options: larger search range (more compute), lower resolution in a first pass, or accept a disparity offset (shift) so the range covers 700–1000 mm.`,
    },
    {
      title: 'D405 at 150 mm',
      problem: String.raw`Using $f_{px}$ ≈ 674 px (1280 × 720) and $B = 18$ mm, compute disparity and theoretical ΔZ at Z = 150 mm for Δd = 0.08 px.`,
      solution: String.raw`$d = 12\,132 / 150 = 80.9$ px.

$\Delta Z = 150^2 \times 0.08 / 12\,132 = 1800 / 12\,132 = 0.148$ mm (theoretical, random error only).`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does depth error grow with Z²?', a: 'Z = fB/d so dZ/dd = −Z²/(fB): a fixed disparity error maps to a depth error proportional to Z².' },
    { q: 'What does rectification achieve?', a: 'It warps both images so epipolar lines are horizontal and row-aligned, turning correspondence search into a 1D search along the same row.' },
    { q: 'Difference between passive and active stereo?', a: 'Passive relies on natural scene texture; active adds a projected (usually IR) random pattern to provide texture on featureless surfaces. The pattern need not be known.' },
    { q: 'Why can a higher resolution increase a stereo camera\'s minimum distance?', a: 'Disparity in pixels scales with f_px; near objects then exceed the matcher\'s fixed disparity search range.' },
    { q: 'What is a depth scale in a Z16 depth image?', a: 'The physical length represented by one integer unit (e.g. 1 mm or 0.1 mm); multiply raw values by it. Zero marks invalid pixels.' },
    { q: 'Name three surface conditions where stereo matching fails.', a: 'Textureless, repetitive, specular/shiny, transparent surfaces and occlusion boundaries.' },
  ],
  exercises: [
    {
      title: 'Measure the Z² law on a real camera',
      task: String.raw`Place a flat, textured board in front of a stereo camera at 100, 200, 300, 400 and 500 mm. At each distance record 30 depth frames, fit a plane to a central ROI and compute the RMS residual. Plot RMS vs Z and fit $a Z^2$. Derive the effective Δd from $a = Δd/(f B)$ using the SDK-reported intrinsics and baseline.`,
      hint: String.raw`With pyrealsense2: get intrinsics from the depth stream profile, baseline from the extrinsics between infrared 1 and 2. Expect Δd of roughly 0.05–0.15 px on good texture.`,
    },
    {
      title: 'Design a stereo rig',
      task: String.raw`Requirement: measure box heights 200–600 mm tall from 1.5 m above a conveyor with ≤ 2 mm precision at the conveyor surface. Choose sensor resolution, lens, baseline and disparity search range. Justify each choice with the formulas.`,
    },
  ],
  quiz: [
    { q: 'For a rectified pair, Z = ?', options: ['d / (fB)', 'fB / d', 'fd / B', 'B / (fd)'], answer: 1, explanation: 'Similar triangles give Z = f·B/d.' },
    { q: 'Doubling the distance makes the depth uncertainty…', options: ['double', 'quadruple', 'halve', 'stay the same'], answer: 1, explanation: 'ΔZ ∝ Z².' },
    { q: 'The fundamental matrix encodes…', options: ['lens distortion', 'the epipolar constraint between two views', 'pixel pitch', 'exposure'], answer: 1, explanation: 'x_R^T F x_L = 0.' },
    { q: 'Which matching cost is robust to brightness differences between cameras?', options: ['SAD', 'SSD', 'Census + Hamming', 'Mean intensity'], answer: 2, explanation: 'Census encodes local ordering, not absolute values.' },
    { q: 'The D405 obtains texture on blank surfaces from…', options: ['its IR dot projector', 'nothing – it has no projector, so it relies on scene texture', 'a laser line', 'time of flight'], answer: 1, explanation: 'The D405 has no IR projector; it is passive stereo.' },
    { q: 'D405 stated ideal range?', options: ['0.3–3 m', '7–50 cm', '1–10 m', '2–20 cm'], answer: 1, explanation: 'Intel lists 7 cm to 50 cm.' },
    { q: 'What does a left-right consistency check detect?', options: ['Lens distortion', 'Occlusions and mismatches', 'Calibration scale', 'USB errors'], answer: 1, explanation: 'Disparities computed L→R and R→L must agree; otherwise the pixel is invalidated.' },
  ],
  flashcards: [
    { front: 'Disparity', back: 'Horizontal pixel offset of the same point between rectified left and right images; d = fB/Z.' },
    { front: 'Baseline', back: 'Distance between the two optical centres of a stereo pair.' },
    { front: 'Epipolar line', back: 'Line in one image on which the match of a point in the other image must lie.' },
    { front: 'Rectification', back: 'Warping stereo images so epipolar lines are horizontal and aligned row-by-row.' },
    { front: 'ΔZ formula', back: 'ΔZ ≈ Z²·Δd / (f_px·B).' },
    { front: 'Intrinsic matrix K', back: 'fx, fy, cx, cy (and skew) mapping normalised camera coordinates to pixels.' },
    { front: 'SGM', back: 'Semi-Global Matching – aggregates matching cost along multiple 1D paths with smoothness penalties.' },
    { front: 'D405 baseline', back: '18 mm (short range, ideal 7–50 cm).' },
    { front: 'Z16', back: '16-bit unsigned depth format; value × depth scale = distance; 0 = invalid.' },
    { front: 'Active stereo', back: 'Stereo with a projected texture pattern to enable matching on featureless surfaces.' },
  ],
  glossary: [
    { term: 'Stereo vision', definition: 'Depth estimation from two images of the same scene taken from different viewpoints.' },
    { term: 'Triangulation', definition: 'Computing a 3D point from the intersection of rays from known viewpoints.' },
    { term: 'Disparity', definition: 'Pixel offset between corresponding points in rectified stereo images.' },
    { term: 'Epipolar geometry', definition: 'Geometric relationship between two views constraining correspondences to lines.' },
    { term: 'Rectification', definition: 'Reprojection of stereo images onto a common plane so that epipolar lines are horizontal.' },
    { term: 'Intrinsics', definition: 'Internal camera parameters: focal lengths, principal point, skew.' },
    { term: 'Extrinsics', definition: 'Rotation and translation describing a camera pose relative to another frame.' },
    { term: 'Reprojection error', definition: 'Pixel distance between observed points and projections of their estimated 3D positions.' },
    { term: 'Point cloud', definition: 'Set of 3D points (X, Y, Z), optionally with colour or intensity.' },
    { term: 'Depth map', definition: 'Image whose pixel values encode distance along the optical axis.' },
    { term: 'Flying pixels', definition: 'Spurious depth values at object edges mixing foreground and background.' },
  ],
  references: [
    { title: 'Intel RealSense – Depth Camera D405 product page', url: 'https://intelrealsense.com/depth-camera-d405/', kind: 'datasheet' },
    { title: 'FRAMOS – Intel RealSense D405 specifications', url: 'https://framos.com/products/3d/3d-cameras/intel-realsense-depth-camera-d405-camera-only-26126/', kind: 'datasheet' },
    { title: 'RealSense support – D405 as a stereo camera (no IR projector)', url: 'https://support.realsenseai.com/hc/en-us/community/posts/22966312714899-D405-as-a-stereo-camera', kind: 'documentation' },
    { title: 'OpenCV – Camera calibration and 3D reconstruction (calib3d)', url: 'https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html', kind: 'documentation' },
    { title: 'OpenCV – Depth map from stereo images tutorial', url: 'https://docs.opencv.org/4.x/dd/d53/tutorial_py_depthmap.html', kind: 'documentation' },
    { title: 'Hartley & Zisserman – Multiple View Geometry in Computer Vision', url: 'https://www.robots.ox.ac.uk/~vgg/hzbook/', kind: 'reference' },
    { title: 'Middlebury Stereo Vision benchmark and taxonomy', url: 'https://vision.middlebury.edu/stereo/', kind: 'reference' },
    { title: 'Intel RealSense D400 series – depth camera tuning white paper', url: 'https://dev.intelrealsense.com/docs/tuning-depth-cameras-for-best-performance', kind: 'documentation' },
  ],
};

export default chapter;
