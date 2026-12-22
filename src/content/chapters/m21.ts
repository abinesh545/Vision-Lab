import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm21',
  module: 21,
  title: 'Laser Triangulation and 3D Line Scanning',
  description:
    'Laser-line triangulation geometry, X-Z profiles, profile pitch, encoder vs time triggering, robot-mounted scanning at 2500 mm/s and point-cloud construction – with SinceVision profilers as a case study.',
  domain: '3D Measurement',
  difficulty: 'Advanced',
  readingMinutes: 50,
  prerequisites: ['m01', 'm02', 'm03', 'm06', 'm20'],
  related: ['m14', 'm22', 'm24', 'm25'],
  calculators: ['laser-pitch', 'laser-frequency', 'motion-blur', 'spatial-sampling', 'storage', 'uncertainty-budget'],
  simulators: ['laser-profile'],
  summary: String.raw`A **laser line profiler** projects a thin laser sheet onto the object and views it with a camera from a known **triangulation angle**. Height changes shift the imaged line sideways on the sensor; each sensor column therefore yields one **(X, Z)** point and each camera frame yields one **profile**. Moving the object (conveyor) or the sensor (robot) and stacking successive profiles builds a 3D surface: **Y = position at which each profile was captured**.

Three different "resolutions" must not be confused:

| Axis | Set by | Typical meaning |
|---|---|---|
| X (along the line) | Points per profile ÷ line width | Sampling spacing across the object |
| Y (motion direction) | **Profile pitch** $= v / f$ | Spacing between profiles |
| Z (height) | Triangulation geometry, sub-pixel peak detection, speckle, surface | Repeatability / linearity |

At a robot speed of **2500 mm/s**, a 10 kHz profile rate gives a **0.25 mm** profile pitch; a 0.1 mm pitch needs **25 kHz**. Pitch is a *sampling* spacing – it is **not** the measurement accuracy.`,
  sections: [
    {
      id: 'laser-line-projection',
      title: 'Laser line projection',
      body: String.raw`A laser diode beam is spread into a **fan** (sheet of light) by a **Powell lens** (gives near-uniform intensity along the line) or a cylindrical lens (Gaussian intensity fall-off towards the ends). The line has a finite **thickness** (tens of µm at the focus for micro profilers) and a **depth of focus** around the nominal working distance.

Design parameters:

| Parameter | Effect |
|---|---|
| Wavelength – red 650–660 nm vs **blue 405–450 nm** | Blue scatters less into translucent materials and hot metal glows less at blue; shorter wavelength also reduces speckle size. Red is cheaper and often brighter on dark rubber |
| Power & laser class | More signal on dark surfaces vs eye-safety (Class 2/2M/3R/3B) |
| Line thickness | Thinner ⇒ better lateral detail but less signal |
| Fan angle | Line width at a given distance (X field of view) |

> [!WARNING]
> Laser class is a safety classification (IEC 60825-1). Class 3R/3B profilers require controlled areas, labelling, interlocks and trained personnel. Never view the beam directly or through optics.`,
    },
    {
      id: 'triangulation-geometry',
      title: 'Triangulation geometry: how height becomes a pixel shift',
      body: String.raw`Typical "specular-free" arrangement: laser perpendicular to the reference plane, camera tilted at **triangulation angle** $\theta$ relative to the laser plane.

When the surface rises by $\Delta z$, the illuminated point moves up along the laser sheet. Seen from the camera, its image moves across the sensor by approximately:

$$\Delta u \approx \frac{M\,\Delta z \sin\theta}{p}$$

($M$ = optical magnification, $p$ = pixel pitch, $\Delta u$ in pixels). Inverting gives the **Z sampling per pixel**:

$$\delta z_{px} \approx \frac{p}{M \sin\theta}$$

> [!MODEL]
> This small-angle, constant-magnification model ignores the varying magnification across the Z range and the lens tilt. Real profilers use the **Scheimpflug** arrangement (sensor tilted relative to the lens) so the whole tilted laser plane is in focus, and they calibrate the non-linear pixel → (X, Z) mapping with a lookup table or polynomial.

**Trade-offs of the angle** $\theta$:

- Larger $\theta$ ⇒ more pixel shift per µm ⇒ better Z resolution, **but** more **occlusion** (the camera cannot see into holes/behind steps) and a smaller Z range for a given sensor height.
- Smaller $\theta$ ⇒ less occlusion and larger range but worse Z resolution.

**Sub-pixel peak detection.** For each sensor column the laser line covers several pixels with a roughly Gaussian intensity profile. The line position is estimated with sub-pixel precision:

$$u_{peak} = \frac{\sum_i u_i I_i}{\sum_i I_i} \quad\text{(centre of gravity over pixels above a threshold)}$$

or a Gaussian/parabolic fit. Achievable precision is typically 1/10 to 1/50 px depending on SNR and speckle – this is how micro-profilers reach sub-µm repeatability.`,
    },
    {
      id: 'profile-generation',
      title: 'X–Z profile generation inside the sensor',
      body: String.raw`Profilers do **not** send camera images. They process each frame internally:

1. **Sensor readout** – often only a **Z-ROI** (the band of rows in which the line can appear). Fewer rows ⇒ shorter readout ⇒ higher profile rate.
2. **Peak detection** per column (FPGA) – threshold, centre of gravity, optional multi-peak selection (first/strongest/last peak to reject reflections).
3. **Calibration mapping** – (column, sub-pixel row) → (X mm, Z mm) via factory calibration.
4. **Resampling** to an equidistant X grid (optional).
5. **Output** – profile array (e.g. int16/int32 Z values + intensity), timestamp, encoder count, over Ethernet (often GigE or 10 GigE, vendor SDK or GenICam).

Each profile: $N_x$ points. Each point: Z (and optionally X, intensity). Missing points (no laser detected: too dark, occluded, saturated) are flagged with an invalid value.

> [!CALCULATED]
> Data rate example: 4096 points/profile × 67 000 profiles/s = 274.4 million points/s. At 2 bytes per Z value this is ≈ 549 MB/s – beyond 1 GbE, which is why very high-rate profilers use batch modes, reduced point counts, faster interfaces or on-sensor buffering. (Check the actual output modes in the datasheet.)`,
    },
    {
      id: 'profile-pitch',
      title: 'Profile sampling frequency and profile pitch',
      body: String.raw`If the relative speed between sensor and object is $v$ (mm/s) and the profile rate is $f$ (Hz = profiles/s):

$$\text{pitch } \Delta y = \frac{v}{f}, \qquad f_{required} = \frac{v}{\Delta y_{target}}$$

**Units check**: (mm/s) ÷ (1/s) = mm. ✔

**Robot at 2500 mm/s** (= 2.5 m/s = 150 m/min):

| Profile frequency | Pitch Δy |
|---|---|
| 1 kHz | 2.5 mm |
| 2 kHz | 1.25 mm |
| 5 kHz | 0.5 mm |
| 10 kHz | 0.25 mm |
| 20 kHz | 0.125 mm |
| 67 kHz | 0.0373 mm (37.3 µm) |

| Target pitch | Required frequency |
|---|---|
| 1 mm | 2.5 kHz |
| 0.5 mm | 5 kHz |
| 0.1 mm | 25 kHz |
| 0.05 mm | 50 kHz |
| 0.02 mm | 125 kHz – exceeds typical profilers; slow the robot |

> [!WARNING]
> The **maximum** profile rate in a datasheet is usually achieved only with a reduced Z-ROI, short exposure and sometimes reduced X points. On dark surfaces, the exposure needed for enough signal may limit the rate to a fraction of the maximum ($f_{max} \leq 1/t_{exp}$ at best).

**Motion during exposure.** During exposure $t_{exp}$ the object moves $v \cdot t_{exp}$; at 2500 mm/s and 20 µs that is **50 µm** of smear in Y. Each profile is therefore an *average over a 50 µm strip*.

**3D display pitch** – the grid spacing used to render or export the stacked profiles as a height map. It is a visualisation/resampling choice (e.g. 0.1 mm × 0.1 mm), not a measurement property. Resampling to a finer display grid than the acquisition pitch **invents** interpolated data.`,
    },
    {
      id: 'triggering',
      title: 'Encoder-triggered vs time-triggered sampling',
      body: String.raw`**Time-triggered (internal clock)**: the profiler captures at a fixed $f$. Pitch $= v(t)/f$ – constant only if the speed is constant. Conveyor speed variation, belt slip, robot acceleration ramps ⇒ **non-uniform** pitch ⇒ stretched/compressed 3D data.

**Encoder-triggered**: a quadrature encoder on the conveyor (or the motor) produces pulses per mm of travel. The profiler captures one profile every $n$ counts:

$$\Delta y = n \cdot r_{enc}, \qquad r_{enc} = \frac{\text{travel per revolution}}{\text{counts per revolution}}$$

Example: a conveyor moves 200 mm per encoder revolution, encoder 2000 PPR with ×4 quadrature decoding = 8000 counts/rev ⇒ $r_{enc} = 0.025$ mm/count. For 0.1 mm pitch trigger every **4 counts**. The resulting frequency at 2500 mm/s is 25 kHz – check it is below the profiler maximum for your exposure.

**Robot-mounted scanners**: robots usually have no encoder output for the TCP. Options:

1. **Time-triggered + robot position stream** – record timestamps and interpolate the robot's TCP pose for each profile (requires clock sync, e.g. PTP, or latching a hardware trigger time).
2. **Robot-generated trigger pulses** – the controller toggles a fast digital output at fixed distance intervals (check the controller's real-time output capability).
3. **Constant-speed segment** – scan only on the constant-velocity part of the path and assume uniform pitch (validate!).

> [!TROUBLESHOOT]
> Profiles unevenly spaced or object looks stretched: compare commanded speed with actual (robot trace), check encoder resolution/scaling, verify the trigger divider, look for missed trigger pulses (trigger rate above $f_{max}$ ⇒ "trigger overrun" counters).`,
    },
    {
      id: 'coordinate-transformations',
      title: 'Coordinate transformations and point-cloud construction',
      body: String.raw`Each profile point is in the **sensor frame**: $(x_s, 0, z_s)$ – the laser plane is the sensor's x–z plane. To get a point cloud in the **world/robot base frame**:

$$\mathbf{p}_{base} = T_{base \leftarrow flange}(t_k)\; T_{flange \leftarrow sensor}\; \begin{bmatrix} x_s \\ 0 \\ z_s \\ 1 \end{bmatrix}$$

- $T_{flange \leftarrow sensor}$: fixed **hand-eye calibration** (4×4 homogeneous transform) between the robot flange and the sensor – determined once with a calibration object (sphere, plane, step artefact).
- $T_{base \leftarrow flange}(t_k)$: robot pose at the capture time of profile $k$ (from the controller, interpolated to $t_k$).

For a **linear conveyor** the transform simplifies to a translation: $\mathbf{p} = (x_s,\; y_0 + k\,\Delta y,\; z_s)$, plus a small rotation if the laser line is not perfectly perpendicular to the motion direction (calibrate the skew!).

**Successive profile integration**: stacking $K$ profiles of $N_x$ points gives a $K \times N_x$ organised point cloud / height map.

> [!PRINCIPLE]
> Every error in the pose chain adds directly to the point cloud: robot path accuracy (often tens of µm to sub-mm even when repeatability is better), timing offsets ($v \times \Delta t$: 1 ms at 2500 mm/s ⇒ **2.5 mm** shift!), hand-eye calibration error and thermal drift.`,
    },
    {
      id: 'sampling-vs-accuracy',
      title: 'Spatial sampling pitch vs measurement accuracy',
      body: String.raw`| Quantity | What it is | What it is not |
|---|---|---|
| X point spacing | Line width ÷ number of points | Accuracy of X |
| Y pitch $v/f$ | Distance between profiles | Accuracy of Y (depends on encoder/robot) |
| Z repeatability | Std. dev. of repeated measurements of a static target, often averaged, under ideal conditions | Accuracy on your part |
| Linearity (% of FS) | Max deviation from a straight-line fit over the full measurement range | Total error budget |

Accuracy on a real part depends on: surface (reflectivity, colour, roughness, translucency), speckle, multiple reflections, occlusion, vibration, robot path error, timing, temperature, calibration and the measurement algorithm.

> [!CALCULATED]
> Example: SR9520 linearity ±0.02 % F.S. If the Z measurement range were 2 mm (illustrative – confirm the datasheet value), the linearity error bound would be ±0.4 µm, while its stated Z repeatability is 0.1 µm. A robot moving it with ±30 µm path accuracy would dominate the error budget by two orders of magnitude.

> [!MISCONCEPTION]
> "The profiler has 0.1 µm repeatability, so my weld-seam measurement is accurate to 0.1 µm." Repeatability is measured on a cooperative static target, usually with averaging. Use the **uncertainty-budget** calculator to combine the real contributors (root-sum-square for independent random terms; add systematic terms separately).`,
    },
    {
      id: 'sincevision-case-study',
      title: 'Case study: SinceVision 3D laser profilers',
      body: String.raw`SinceVision (Shenzhen) offers several profiler families. Two published models illustrate the range of the trade-off between field of view, rate and precision:

> [!VERIFIED]
> **SR9520** (high-precision micro profiler; A3 product listing):
> X line width 8.2–8.8 mm, **4096** X-axis profile points, Z repeatability **0.1 µm**, Z linearity ±0.02 % F.S., scan rate 2.5–**67 kHz**, 405 nm blue laser, laser class 3B.
>
> **SRI7050** (integrated profiler; A3 product listing):
> X line width 26–30 mm, Z field of view 16 mm at 50 mm working distance, Z linearity ±0.05 % F.S., scan rate 1.5–**20 kHz**, 405 nm laser, class 2M.
>
> Not published on those pages (check the full datasheet before design decisions): SR9520 Z range and interface; SRI7050 profile point count and Z repeatability.

> [!ASSUMPTION]
> The exact SinceVision model used in your organisation is not stated. The calculations below use the published maximum scan rates; replace them with the rate achievable at your exposure, Z-ROI and surface.

> [!CALCULATED]
> **SR9520 average X spacing**: 8.5 mm ÷ 4096 ≈ **2.1 µm** (mid-range width; the true spacing varies across Z because the line width varies).
>
> **At 2500 mm/s:**
> - SR9520 at 67 kHz ⇒ pitch 2500/67 000 = **37.3 µm**. X spacing (2.1 µm) and Y pitch (37.3 µm) differ by ≈ 18× ⇒ strongly anisotropic sampling. For square ≈ 2 µm sampling you would need ≈ 1.2 MHz (2500 mm/s ÷ 2.1 µm) or a robot speed of ≈ 140 mm/s.
> - SRI7050 at 20 kHz ⇒ pitch 2500/20 000 = **0.125 mm**.
> - Scan length 500 mm at 2500 mm/s takes 0.2 s ⇒ 13 400 profiles (SR9520 @ 67 kHz) or 4000 profiles (SRI7050 @ 20 kHz).

**Engineering conclusion for a robot at 2500 mm/s**: a micro-profiler like the SR9520 has an 8–9 mm wide line – it is intended for small, slow, high-precision scans (e.g. electronics, battery tabs). For large parts at 2.5 m/s, a wider-FOV model (SRI7050 class or larger) with a sub-mm pitch is more appropriate; if 0.1 mm pitch is required, the scan rate must be ≥ 25 kHz or the robot must slow down.`,
    },
    {
      id: 'robot-mounted',
      title: 'Robot-mounted scanner integration',
      body: String.raw`Integration checklist:

1. **Mechanics** – rigid bracket, cable management through dress pack (Ethernet + power + trigger), protection from spatter.
2. **Hand-eye calibration** – scan a calibration sphere/plane from multiple poses; solve for $T_{flange \leftarrow sensor}$.
3. **Synchronisation** – hardware trigger from robot, or timestamp + pose interpolation with clock sync; measure and compensate latency.
4. **Path planning** – constant speed, constant stand-off distance within the Z range, triangulation angle oriented to avoid occlusion (scan along seams, not across walls).
5. **Data handling** – point rate × bytes; buffering on the sensor; batch transfer after the move if needed.
6. **Validation** – scan a reference artefact (step gauge, sphere bar) at production speed and compare with the CMM value.

> [!TROUBLESHOOT]
> Double edges or "ghost" surfaces ⇒ multiple reflections on shiny metal: change angle, use multi-peak selection, or blue laser. Wavy surfaces at constant intervals ⇒ vibration or robot servo ripple. Point cloud bent along the scan ⇒ pose interpolation or hand-eye error.`,
    },
    {
      id: 'laser-failure-modes',
      title: 'Surface effects and failure modes',
      body: String.raw`| Effect | Mechanism | Mitigation |
|---|---|---|
| Speckle | Coherent laser light interferes on rough surfaces ⇒ granular intensity ⇒ peak jitter | Blue laser, larger aperture, averaging, lower coherence sources |
| Translucency (plastics, skin, wax) | Light penetrates and scatters below the surface ⇒ broadened, shifted peak | Blue laser, surface coating (if allowed), calibration offsets |
| Specular reflection (polished metal) | Little light toward camera, or mirror reflections create false peaks | Adjust angles, HDR exposure, multi-peak filtering |
| Dark/absorbing surfaces (black rubber) | Low signal | Longer exposure (limits rate), higher power, gain |
| Occlusion | Camera or laser cannot see behind steps | Dual-camera profilers, scan from two directions |
| Edge effects | Line partially on two heights ⇒ mixed peaks | Filter edge points, oversample |`,
    },
  ],
  keyFormulas: [
    { label: 'Profile pitch', tex: String.raw`\Delta y = \frac{v}{f}` },
    { label: 'Required profile frequency', tex: String.raw`f_{req} = \frac{v}{\Delta y_{target}}` },
    { label: 'Encoder pitch', tex: String.raw`\Delta y = n \cdot r_{enc}` },
    { label: 'Motion smear during exposure', tex: String.raw`s = v \cdot t_{exp}` },
    { label: 'Z sampling per pixel (simplified)', tex: String.raw`\delta z_{px} \approx \frac{p}{M \sin\theta}` },
    { label: 'Centre-of-gravity peak', tex: String.raw`u_{peak} = \frac{\sum_i u_i I_i}{\sum_i I_i}` },
    { label: 'Pose chain', tex: String.raw`\mathbf{p}_{base} = T_{base\leftarrow flange}(t_k)\,T_{flange\leftarrow sensor}\,[x_s,0,z_s,1]^\top` },
  ],
  workedExamples: [
    {
      title: 'Robot at 2500 mm/s – pitch and required frequency',
      problem: String.raw`A robot moves a line scanner at 2500 mm/s. (a) What pitch results at 8 kHz? (b) What frequency gives 0.2 mm pitch? (c) What is the smear for a 30 µs exposure?`,
      solution: String.raw`(a) $\Delta y = 2500 / 8000 = 0.3125$ mm.

(b) $f = 2500 / 0.2 = 12\,500$ Hz = 12.5 kHz.

(c) $s = 2500\,\text{mm/s} \times 30\times10^{-6}\,\text{s} = 0.075$ mm = 75 µm.

Note: the 0.2 mm pitch is the spacing of samples; the uncertainty of each sample's Y coordinate also includes robot path error and timing jitter.`,
    },
    {
      title: 'Encoder divider on a conveyor',
      problem: String.raw`A conveyor drive roller has 100 mm diameter. The encoder gives 1024 pulses/rev, decoded ×4. Desired pitch ≈ 0.1 mm. Find the encoder resolution, divider and actual pitch.`,
      solution: String.raw`Circumference $= \pi \times 100 = 314.16$ mm/rev. Counts/rev $= 4096$.

$r_{enc} = 314.16 / 4096 = 0.0767$ mm/count.

Divider $n = 0.1 / 0.0767 = 1.30$ ⇒ choose $n = 1$ (pitch 0.0767 mm) or $n = 2$ (0.153 mm). With $n=1$ at 1000 mm/s the trigger rate is $1000/0.0767 = 13.0$ kHz – verify against the profiler's maximum.

(Belt slip on the roller is not captured by a roller-mounted encoder – mount a measuring wheel on the belt for better tracking.)`,
    },
    {
      title: 'Timing error converted to position error',
      problem: String.raw`Profiles are time-stamped and matched to robot poses streamed at 250 Hz. The clock offset is uncertain by ±0.4 ms. What is the Y error at 2500 mm/s?`,
      solution: String.raw`$\Delta y = 2500 \times 0.0004 = 1.0$ mm. A sub-millisecond timing error already produces a millimetre position error – hardware triggering or proper clock synchronisation is essential at high speed.`,
    },
  ],
  revisionQuestions: [
    { q: 'What determines profile pitch?', a: 'Relative speed divided by profile frequency (or encoder resolution × trigger divider for encoder triggering).' },
    { q: 'Why is maximum scan rate often unreachable?', a: 'It requires a small Z-ROI and short exposure; dark surfaces need longer exposure, and full-range ROI means longer readout.' },
    { q: 'Why use a large triangulation angle, and what is the cost?', a: 'Better Z resolution (more pixel shift per µm), but more occlusion and smaller Z range.' },
    { q: 'What is the difference between pitch and accuracy?', a: 'Pitch is sample spacing; accuracy is the closeness of a measurement to the true value, including all systematic and random errors.' },
    { q: 'Name two ways to synchronise a robot-mounted scanner with the robot pose.', a: 'Hardware trigger from robot outputs at fixed distance; timestamped profiles with clock-synchronised pose interpolation.' },
    { q: 'Why do blue lasers help on some materials?', a: 'Less sub-surface scattering in translucent/organic materials, smaller speckle, less interference from glowing hot metal.' },
  ],
  exercises: [
    {
      title: 'Scan plan for a 600 mm part',
      task: String.raw`A 600 mm long aluminium part must be scanned by a robot-mounted profiler with ≤ 0.2 mm pitch, in ≤ 0.5 s scan time. Determine robot speed, minimum profile rate, exposure limit for ≤ 50 µm smear, number of profiles and raw data volume (assume 2048 points × 2 bytes). Decide between time and encoder/robot-output triggering.`,
      hint: String.raw`v = 600/0.5 = 1200 mm/s; f ≥ 1200/0.2 = 6 kHz; t_exp ≤ 0.05/1200 = 41.7 µs; profiles = 600/0.2 = 3000; data = 3000 × 2048 × 2 = 12.3 MB.`,
    },
    {
      title: 'Use the laser profile simulator',
      task: String.raw`Open the laser-profile simulator. Set speed 2500 mm/s and scan a small feature (a 1 mm groove). Find the minimum frequency at which the groove is captured by at least 3 profiles.`,
    },
  ],
  quiz: [
    { q: 'At 2500 mm/s and 10 kHz the profile pitch is…', options: ['2.5 mm', '0.25 mm', '0.025 mm', '25 mm'], answer: 1, explanation: '2500/10 000 = 0.25 mm.' },
    { q: 'Required frequency for 0.05 mm pitch at 2500 mm/s?', options: ['5 kHz', '12.5 kHz', '50 kHz', '125 kHz'], answer: 2, explanation: '2500/0.05 = 50 000 Hz.' },
    { q: 'What does a Scheimpflug arrangement achieve?', options: ['Higher frame rate', 'Keeps the tilted laser plane in focus across the sensor', 'Removes speckle', 'Calibrates the encoder'], answer: 1, explanation: 'Tilting the sensor relative to the lens brings the oblique laser plane into focus.' },
    { q: 'A 1 ms timing error at 2500 mm/s produces…', options: ['2.5 µm', '25 µm', '2.5 mm', '25 mm'], answer: 2, explanation: '2500 mm/s × 0.001 s = 2.5 mm.' },
    { q: 'Why does a profiler use a Z-ROI?', options: ['To reduce laser power', 'Fewer rows to read ⇒ higher profile rate', 'To increase X resolution', 'For eye safety'], answer: 1, explanation: 'Readout time scales with rows; restricting to where the line can appear increases rate.' },
    { q: 'SR9520 published X profile points?', options: ['1024', '2048', '4096', '6400'], answer: 2, explanation: 'A3 listing: 4096 X-axis profile points.' },
    { q: 'Speckle is caused by…', options: ['Rolling shutter', 'Interference of coherent light from a rough surface', 'ADC quantization', 'Encoder jitter'], answer: 1, explanation: 'Coherent light scattered by microscopic roughness interferes, producing a granular pattern.' },
  ],
  flashcards: [
    { front: 'Profile pitch', back: 'Δy = v / f – spacing between successive profiles in the motion direction.' },
    { front: 'Required profile rate', back: 'f = v / Δy_target.' },
    { front: '2500 mm/s at 25 kHz', back: '0.1 mm pitch.' },
    { front: 'Triangulation angle', back: 'Angle between laser plane and camera viewing direction; trades Z resolution against occlusion and range.' },
    { front: 'Centre of gravity peak detection', back: 'Sub-pixel line position = Σ u·I / Σ I over pixels above threshold.' },
    { front: 'Hand-eye calibration', back: 'Estimating the fixed transform between robot flange and sensor.' },
    { front: 'Encoder triggering', back: 'Capture every n encoder counts ⇒ pitch independent of speed variations.' },
    { front: 'Motion smear', back: 's = v · t_exp – Y distance travelled during one exposure.' },
    { front: '3D display pitch', back: 'Resampling grid for visualisation/export – not a measurement property.' },
    { front: 'Z-ROI', back: 'Restricted band of sensor rows read out; increases profile rate.' },
  ],
  glossary: [
    { term: 'Laser profiler', definition: 'Sensor combining laser line projector, camera and processing to output X–Z profiles.' },
    { term: 'Laser triangulation', definition: 'Measuring height from the lateral image shift of a laser spot or line viewed at an angle.' },
    { term: 'Profile', definition: 'One line of (X, Z) points measured from a single camera frame.' },
    { term: 'Powell lens', definition: 'Aspheric lens that fans a laser beam into a line with uniform intensity.' },
    { term: 'Scheimpflug principle', definition: 'Tilting the image plane relative to the lens plane to focus an oblique object plane.' },
    { term: 'Quadrature encoder', definition: 'Encoder with two phase-shifted channels enabling direction detection and ×4 counting.' },
    { term: 'Occlusion', definition: 'Region not visible to the camera or not reached by the laser due to geometry.' },
    { term: 'Linearity (% F.S.)', definition: 'Maximum deviation of measured values from an ideal straight line, as a fraction of full-scale range.' },
    { term: 'Repeatability', definition: 'Spread of repeated measurements of the same static target under identical conditions.' },
    { term: 'Speckle', definition: 'Granular interference pattern produced by coherent light on rough surfaces.' },
  ],
  references: [
    { title: 'A3 product listing – SinceVision SR9520 high-precision 3D laser profiler', url: 'https://www.automate.org/products/shenzhen-sincevision-technology-co-ltd/sr9520-high-precision-3d-laser-profiler-sincevision', kind: 'datasheet' },
    { title: 'A3 product listing – SinceVision SRI7050 laser profiler', url: 'https://www.automate.org/products/shenzhen-sincevision-technology-co-ltd/sri7050-laser-profiler-for-precision-measurement', kind: 'datasheet' },
    { title: 'A3 product listing – SinceVision SRI8120 integrated 3D laser profiler', url: 'https://www.automate.org/products/shenzhen-sincevision-technology-co-ltd/sri8120-integrated-3d-laser-profiler-67000hz-sampling-frequenc', kind: 'datasheet' },
    { title: 'Keyence LJ-V7000 series specifications (comparison profiler)', url: 'https://www.keyence.ca/products/measure/laser-2d/lj-v/specs/', kind: 'datasheet' },
    { title: 'IEC 60825-1 – Safety of laser products', url: 'https://webstore.iec.ch/en/publication/3587', kind: 'standard' },
    { title: 'OpenCV – Camera calibration and 3D reconstruction (hand-eye: calibrateHandEye)', url: 'https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html', kind: 'documentation' },
  ],
};

export default chapter;
