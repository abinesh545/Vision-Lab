import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm22',
  module: 22,
  title: 'Other 3D Measurement Technologies',
  description:
    'Laser triangulation, passive/active stereo, structured light, Time-of-Flight, LiDAR, laser displacement sensors and measurement light curtains compared on principle, accuracy, range, speed, cost and limitations.',
  domain: '3D Measurement',
  difficulty: 'Intermediate',
  readingMinutes: 40,
  prerequisites: ['m01', 'm20', 'm21'],
  related: ['m02', 'm06', 'm20', 'm21', 'm25'],
  calculators: ['stereo-depth', 'stereo-uncertainty', 'laser-pitch', 'uncertainty-budget'],
  simulators: ['stereo', 'laser-profile'],
  summary: String.raw`There are only three physical ways to recover distance with light:

1. **Triangulation** – two viewpoints (stereo) or a viewpoint plus a known projector (laser line, structured light, laser displacement sensor). Precision ∝ $Z^2$ / (baseline × focal length).
2. **Time of flight** – measure the round-trip time of light, directly (pulsed, dToF, most LiDAR) or via phase shift of modulated light (iToF). Precision roughly independent of distance, limited by timing/phase noise and signal strength.
3. **Interruption/occlusion** – a beam is blocked (light curtains) – gives size by counting beams, no surface model.

Choosing a technology means matching **measurement volume, precision, speed, motion, surface properties, ambient light and cost** – no technology wins everywhere.`,
  sections: [
    {
      id: 'physical-principles',
      title: 'The physical principles behind every 3D sensor',
      body: String.raw`| Principle | Measured quantity | Depth equation | Error behaviour |
|---|---|---|---|
| Triangulation | Angle / image position | $Z = fB/d$ (stereo), $\delta z \approx p/(M\sin\theta)$ (laser) | grows ≈ $Z^2$ |
| Direct ToF | Round-trip time $t$ | $Z = c\,t/2$ | ≈ constant; 1 mm ⇔ 6.7 ps |
| Indirect (phase) ToF | Phase shift $\varphi$ at modulation $f_m$ | $Z = \frac{c\,\varphi}{4\pi f_m}$ | ≈ constant; ambiguity at $c/(2f_m)$ |
| Beam interruption | Which beams are blocked | count × pitch | quantised by beam pitch |

> [!CALCULATED]
> Time resolution needed for direct ToF: $\Delta t = 2\Delta Z / c$. For 1 mm: $2 \times 0.001 / (3\times10^8) = 6.7$ ps. Single-shot direct ToF is therefore usually cm-level; averaging many pulses (histogramming SPAD sensors) improves it.

> [!CALCULATED]
> Phase-ToF unambiguous range: $Z_{amb} = c/(2 f_m)$. At $f_m = 100$ MHz: $3\times10^8 / 2\times10^8 = 1.5$ m. Multi-frequency modulation resolves the ambiguity for longer ranges.`,
    },
    {
      id: 'laser-triangulation-summary',
      title: 'Laser triangulation (line profilers)',
      body: String.raw`See Module 21 for full detail. Key characteristics:

- One profile per frame; **motion is required** to build 3D (conveyor or robot).
- Highest precision of the camera-based methods at short range (µm-class repeatability for micro-profilers).
- Robust against ambient light (narrow-band filter + bright laser).
- Weaknesses: occlusion, specular/translucent surfaces, speckle; data only along the scanned path.

Typical uses: tyre/rubber profiling, weld-seam inspection, electronics coplanarity, battery tab inspection, wood and food grading, log/board scanning.`,
    },
    {
      id: 'stereo-summary',
      title: 'Passive and active stereo',
      body: String.raw`See Module 20.

- **Passive stereo** needs scene texture and ambient illumination; works outdoors; cheap.
- **Active stereo** adds an unknown random IR pattern ⇒ works on blank surfaces; pattern may be washed out by sunlight.
- Full depth frame per exposure ⇒ good for moving scenes with global shutter.
- Precision degrades with $Z^2$; typical mm-level at 0.5 m, cm-level at several metres.

Typical uses: bin picking, palletising, mobile robots, people tracking, coarse dimensioning.`,
    },
    {
      id: 'structured-light',
      title: 'Structured light',
      body: String.raw`A **projector** (DLP/LCoS/laser MEMS) projects a sequence of **known** patterns; a camera observes how they deform. Because the pattern is known, each camera pixel can be decoded to a projector coordinate – a dense correspondence – and triangulated against the projector (which acts like an inverse camera).

Common coding schemes:

| Scheme | Patterns | Property |
|---|---|---|
| Binary / Gray code | $\lceil\log_2 N\rceil$ stripe images | Robust, absolute, coarse |
| Phase shifting (sinusoidal fringes) | 3–4+ phase-shifted images per frequency | Sub-pixel precision, needs unwrapping |
| Gray code + phase shift | combination | Absolute and precise – common in metrology |
| Single-shot (speckle, coloured codes) | 1 | Handles motion, lower precision |

Phase-shift equation for 4 steps: $\varphi = \operatorname{atan2}(I_4 - I_2,\; I_1 - I_3)$.

- **Strengths**: dense, high precision (tens of µm for bench-top systems), no motion needed.
- **Weaknesses**: needs several frames ⇒ object must be **static** during the sequence (or use high-speed projectors); sensitive to ambient light, inter-reflections and specular surfaces.

Typical uses: metrology scanning, bin picking of shiny parts (with special coding), dental/medical scanning, reverse engineering.`,
    },
    {
      id: 'time-of-flight',
      title: 'Time-of-Flight cameras',
      body: String.raw`**Indirect ToF (iToF / continuous-wave)**: the camera emits amplitude-modulated NIR light (often 850 or 940 nm) and each pixel demodulates the returning light with several phase-shifted gates. Four samples $A_0..A_3$ give:

$$\varphi = \operatorname{atan2}(A_3 - A_1,\; A_0 - A_2), \qquad Z = \frac{c}{4\pi f_m}\varphi$$

and an amplitude (confidence) image.

**Direct ToF (dToF)**: short laser pulses; SPAD (single-photon avalanche diode) pixels time-stamp photon arrivals; histograms over many pulses locate the peak.

- **Strengths**: compact (no baseline), dense depth, works on textureless surfaces, error roughly independent of distance within range, fast.
- **Weaknesses**: **multipath interference** (light bouncing via a second surface – corners read too far), **flying pixels** at edges, dark/absorptive surfaces give low amplitude, sunlight reduces SNR, phase wrapping, temperature drift; typical precision mm-to-cm.

Typical uses: logistics volume measurement, people counting, palletising, robot navigation, fill-level measurement.`,
    },
    {
      id: 'lidar',
      title: 'LiDAR',
      body: String.raw`**LiDAR** (light detection and ranging) usually means **scanning** a ToF range measurement (pulsed or FMCW) over angles with rotating mirrors, polygon scanners, MEMS mirrors, or solid-state flash/OPA designs, producing a point cloud.

- **2D LiDAR / laser scanners** (one plane): safety laser scanners (with safety certification), navigation sensors.
- **3D LiDAR**: multiple beams or 2D scanning; automotive, mapping, large-volume logistics.
- **FMCW LiDAR**: frequency-chirped laser; range from beat frequency, plus direct velocity via Doppler.

- **Strengths**: long range (tens to hundreds of metres), works in sunlight (with narrow-band filters), precision roughly cm-level independent of range.
- **Weaknesses**: sparse sampling (angular resolution), relatively expensive, mechanical wear for spinning designs, poor on black or mirror-like surfaces.

Typical industrial uses: truck/container profiling, large-object volume measurement on conveyors, area safety, AGV/AMR navigation.`,
    },
    {
      id: 'laser-displacement',
      title: 'Laser displacement sensors (point triangulation and confocal)',
      body: String.raw`A **laser displacement sensor** measures distance to a single spot:

- **Point laser triangulation**: laser spot + position-sensitive detector (PSD) or line CMOS. µm-level resolution at mm–cm ranges, kHz–tens of kHz rates.
- **Confocal chromatic**: white light focused with deliberate chromatic aberration; the wavelength in focus encodes distance. Sub-µm resolution, works on mirrors and glass (thickness of transparent layers), very small range.
- **Interferometric**: nm resolution, lab/precision machine use.

Use: thickness measurement (two sensors opposite each other), run-out, vibration, gap & flush, single-point height checks on a production line. Building a 3D surface requires scanning the point or the part (slow compared with line profilers).

> [!PRINCIPLE]
> Fewer measurement points ⇒ more photons and time per point ⇒ higher precision. A point sensor is the extreme case; area 3D cameras distribute the light budget over millions of pixels.`,
    },
    {
      id: 'light-curtains',
      title: 'Measurement light curtains',
      body: String.raw`A **measuring light curtain** consists of a transmitter column of LEDs and a receiver column of photodiodes, scanned sequentially (beam by beam). Blocked beams are reported as a pattern.

- **Height or width** = number of blocked beams × beam pitch (e.g. 5 mm pitch ⇒ 5 mm quantisation; better with "half-beam"/crossed-beam evaluation modes).
- Combined with conveyor motion and an encoder, successive scans build a **silhouette**; two orthogonal curtains give width and height profiles ⇒ bounding box and approximate volume.
- **Strengths**: robust, insensitive to colour/texture/shininess, simple integration (fieldbus outputs), long operating life.
- **Weaknesses**: only silhouettes – cannot see concavities or the top surface shape; resolution limited by beam pitch; transparent objects can partially pass light.

> [!WARNING]
> **Measuring** light curtains are not **safety** light curtains. Safety curtains (IEC 61496, type 2/4) protect people; measuring curtains have no safety rating – never use one in place of the other.

Typical uses: parcel/baggage height & width, log diameter, sheet width, object presence/position on conveyors.`,
    },
    {
      id: 'comparison-table',
      title: 'Comparison matrix',
      body: String.raw`> [!ESTIMATE]
> The values below are typical industrial ranges compiled from general engineering knowledge for orientation only; individual products vary widely. Always size a system from the specific datasheet and validate on real parts.

| Technology | Working distance | Typical precision | Speed / motion | Surface limitations | Ambient limitations | Point cloud | Relative cost |
|---|---|---|---|---|---|---|---|
| Laser line triangulation | mm – ~1 m | sub-µm – 0.1 mm | needs motion; kHz profiles | speckle, specular, translucent, occlusion | robust (laser + filter) | dense along scan | medium–high |
| Passive stereo | 0.07 – 10+ m | 0.1 % – few % of Z | snapshot | needs texture; specular | needs light; works outdoors | dense, holes on blank surfaces | low–medium |
| Active stereo | 0.2 – 5 m | ≈ 0.1 – 2 % of Z | snapshot | specular; dark | sunlight washes pattern | dense | low–medium |
| Structured light | 0.1 – 3 m | 10 µm – 1 mm | multi-frame; static object | specular, inter-reflection | sensitive to ambient light | dense, high quality | medium–high |
| iToF camera | 0.2 – 10 m | mm – cm | snapshot, high fps | multipath, black surfaces | sunlight reduces SNR | dense, low resolution | low–medium |
| LiDAR | 1 – 200+ m | ≈ cm | scanning, Hz–tens of Hz frames | black/mirror surfaces | good (narrow-band) | sparse | medium–high |
| Laser displacement (point) | mm – 1 m | nm – µm | very fast single point | depends on principle (confocal handles mirrors) | robust | single point | low–high |
| Measuring light curtain | 0.1 – 5+ m span | beam pitch (mm) | fast scans | almost none (silhouette only) | robust | silhouette only | low–medium |

**Quick selector**

- Need **µm** on small parts moving on a line ⇒ laser line profiler or confocal point sensor.
- Need **dense 3D of static parts at sub-mm** ⇒ structured light.
- Need **snapshot 3D of moving objects at mm–cm** ⇒ active stereo or ToF.
- Need **range beyond 10 m** ⇒ LiDAR.
- Need **robust bounding dimensions of boxes/bags regardless of surface** ⇒ light curtains (+ top-view 3D sensor for shape).`,
    },
    {
      id: 'selection-methodology',
      title: 'Selection methodology',
      body: String.raw`1. **Specify the measurand**: what dimension, which features, tolerance (e.g. ±1 mm on height).
2. **Rule of ten**: the measurement system's uncertainty should be ≈ 1/10 (at least 1/4–1/5) of the tolerance.
3. **Define the volume and motion**: object size, distance, speed, whether the object can stop.
4. **Survey the surfaces**: black, shiny, transparent, translucent, textured? Test real samples early.
5. **Check environment**: sunlight, dust, temperature, vibration, safety (laser class).
6. **Compute** with the relevant model (stereo Z², laser pitch, ToF ambiguity) and an uncertainty budget.
7. **Prototype and validate** on reference artefacts; measure repeatability *and* accuracy.
8. **Consider integration cost**: calibration effort, synchronisation, data rates, software licences, maintenance.

> [!MISCONCEPTION]
> "The sensor with the best datasheet precision is the best choice." The best sensor is the one whose limitations do not intersect your parts and environment. A µm profiler is useless for 1 m suitcases; a light curtain is unbeatable for robust bounding-box height on any colour.`,
    },
    {
      id: 'combining-technologies',
      title: 'Combining technologies',
      body: String.raw`Real systems often fuse sensors:

- **Light curtain + top 3D camera** for baggage/parcels: curtain gives robust height/length silhouette; camera gives top shape and orientation.
- **2D camera + laser profiler**: 2D for colour/texture defects, 3D for height defects on the same part.
- **Stereo + IMU** for mobile robots.
- **Multiple profilers** in a ring for 360° profiling (logs, tyres, extrusions) – requires common calibration and synchronised triggering (to avoid laser cross-talk, use different wavelengths or time-multiplexing).

> [!TROUBLESHOOT]
> Multi-sensor systems most often fail at **calibration between sensors** (common coordinate frame) and **time synchronisation**. Use a shared calibration artefact and hardware trigger/encoder distribution.`,
    },
  ],
  keyFormulas: [
    { label: 'Direct ToF', tex: String.raw`Z = \frac{c\,t}{2}` },
    { label: 'Phase ToF', tex: String.raw`Z = \frac{c}{4\pi f_m}\,\varphi` },
    { label: 'ToF ambiguity range', tex: String.raw`Z_{amb} = \frac{c}{2 f_m}` },
    { label: 'Stereo depth', tex: String.raw`Z = \frac{f_{px} B}{d}` },
    { label: '4-step phase shift', tex: String.raw`\varphi = \operatorname{atan2}(I_4 - I_2,\; I_1 - I_3)` },
    { label: 'Light-curtain quantisation', tex: String.raw`h \approx n_{blocked} \cdot p_{beam}` },
  ],
  workedExamples: [
    {
      title: 'ToF timing and ambiguity',
      problem: String.raw`(a) What round-trip time corresponds to 3 m? (b) A phase-ToF camera uses 60 MHz modulation. What is its unambiguous range, and what distance corresponds to a measured phase of 2.0 rad?`,
      solution: String.raw`(a) $t = 2Z/c = 6 / (3\times10^8) = 20$ ns.

(b) $Z_{amb} = c/(2f_m) = 3\times10^8 / 1.2\times10^8 = 2.5$ m.

$Z = c\varphi/(4\pi f_m) = 3\times10^8 \times 2.0 / (4\pi \times 6\times10^7) = 6\times10^8 / 7.540\times10^8 = 0.796$ m (or 0.796 + k·2.5 m – ambiguity).`,
    },
    {
      title: 'Light curtain height quantisation',
      problem: String.raw`A measuring curtain with 5 mm beam pitch reports 87 blocked beams over a bag. What height does it report and what is the quantisation uncertainty?`,
      solution: String.raw`$h = 87 \times 5 = 435$ mm. The true top lies anywhere within one beam pitch, so the quantisation interval is 5 mm (standard uncertainty for a uniform distribution $= 5/\sqrt{12} = 1.44$ mm), before beam diameter and mounting tolerances.`,
    },
    {
      title: 'Choosing between stereo and laser',
      problem: String.raw`A part 200 × 200 mm needs flatness measurement with ±20 µm tolerance, on a conveyor at 300 mm/s. Evaluate a stereo camera (f = 1400 px, B = 60 mm, Δd = 0.1 px at Z = 400 mm) vs a laser profiler.`,
      solution: String.raw`Stereo: $\Delta Z = 400^2 \times 0.1 / (1400 \times 60) = 16\,000 / 84\,000 = 0.19$ mm = 190 µm ≫ required ≈ 4 µm (rule of 4–5 on ±20 µm) ⇒ **unsuitable**.

Laser profiler: a 200+ mm-wide model with ≈ 10 µm-class repeatability and 0.2 mm pitch needs $f = 300/0.2 = 1.5$ kHz – easily achievable ⇒ **suitable**, subject to validation on the part's surface.`,
    },
  ],
  revisionQuestions: [
    { q: 'What are the three physical principles for optical distance measurement?', a: 'Triangulation, time of flight (direct/indirect), and beam interruption/occlusion.' },
    { q: 'Why does ToF precision not degrade with Z² like triangulation?', a: 'It measures time/phase directly; error depends on timing/phase noise (and signal strength), not on a geometric angle that shrinks with distance.' },
    { q: 'What is multipath interference in ToF?', a: 'Light reaching a pixel via multiple reflections arrives later, biasing depth (corners appear further/rounded).' },
    { q: 'Why does structured light usually require a static object?', a: 'It projects a sequence of patterns over several frames; movement between frames corrupts decoding.' },
    { q: 'What is the difference between a measuring and a safety light curtain?', a: 'Measuring curtains report beam patterns for dimensions; safety curtains are certified (IEC 61496) for personnel protection.' },
    { q: 'What is the "rule of ten"?', a: 'Measurement uncertainty should be about one tenth of the tolerance being verified.' },
  ],
  exercises: [
    {
      title: 'Technology trade study',
      task: String.raw`Pick one product your company inspects. Fill the comparison matrix for it: required volume, tolerance, speed, surfaces, ambient conditions. Score each technology 1–5 on each criterion and justify the winner. Identify the top two risks to validate with samples.`,
    },
  ],
  quiz: [
    { q: 'Which technology needs motion to produce a 3D surface?', options: ['ToF camera', 'Structured light', 'Laser line triangulation', 'Active stereo'], answer: 2, explanation: 'A line profiler measures one profile per frame.' },
    { q: 'Unambiguous range of 100 MHz phase ToF?', options: ['0.75 m', '1.5 m', '3 m', '15 m'], answer: 1, explanation: 'c/(2f) = 3e8/2e8 = 1.5 m.' },
    { q: 'Which technology is least affected by surface colour and shine?', options: ['Passive stereo', 'Measuring light curtain', 'Structured light', 'iToF'], answer: 1, explanation: 'It only detects beam interruption (silhouette).' },
    { q: 'Confocal chromatic sensors encode distance in…', options: ['time', 'wavelength in focus', 'disparity', 'phase'], answer: 1, explanation: 'Deliberate chromatic aberration focuses each wavelength at a different distance.' },
    { q: 'Active stereo\'s projected pattern…', options: ['must be precisely known', 'only adds texture; need not be known', 'is used for ToF', 'is visible light only'], answer: 1, explanation: 'Unlike structured light, it just provides texture for matching.' },
    { q: 'Direct ToF timing for 1 mm depth resolution?', options: ['6.7 ns', '6.7 ps', '670 ps', '0.67 ps'], answer: 1, explanation: 'Δt = 2ΔZ/c = 6.7 ps.' },
  ],
  flashcards: [
    { front: 'iToF', back: 'Indirect ToF: depth from phase of modulated light, Z = cφ/(4πf_m).' },
    { front: 'dToF', back: 'Direct ToF: depth from pulse round-trip time, Z = ct/2; SPAD sensors.' },
    { front: 'Structured light', back: 'Known projected patterns decoded per pixel and triangulated against the projector.' },
    { front: 'Gray code', back: 'Binary stripe sequence where adjacent codes differ by one bit – robust absolute decoding.' },
    { front: 'Multipath', back: 'ToF error from light arriving via multiple reflections.' },
    { front: 'Light curtain resolution', back: 'Set by beam pitch (quantisation of blocked beams).' },
    { front: 'Confocal chromatic', back: 'Point sensor using wavelength-dependent focus; works on mirrors/glass.' },
    { front: 'FMCW LiDAR', back: 'Range from beat frequency of a chirped laser; also measures radial velocity.' },
  ],
  glossary: [
    { term: 'Time of Flight (ToF)', definition: 'Distance measurement from the travel time (or phase) of light.' },
    { term: 'LiDAR', definition: 'Light Detection and Ranging – scanning laser ranging producing point clouds.' },
    { term: 'SPAD', definition: 'Single-Photon Avalanche Diode – detector able to time single photon arrivals.' },
    { term: 'Phase unwrapping', definition: 'Resolving the 2π ambiguity of wrapped phase measurements.' },
    { term: 'Structured light', definition: '3D measurement by projecting known patterns and triangulating decoded correspondences.' },
    { term: 'Measuring light curtain', definition: 'Array of light beams whose interruptions measure object size or position.' },
    { term: 'Laser displacement sensor', definition: 'Single-point distance sensor using triangulation, confocal or interferometric principles.' },
    { term: 'Rule of ten', definition: 'Guideline that measurement uncertainty should be ≤ 1/10 of the tolerance.' },
  ],
  references: [
    { title: 'Intel RealSense – D405 product page (stereo reference)', url: 'https://intelrealsense.com/depth-camera-d405/', kind: 'datasheet' },
    { title: 'A3 – SinceVision SR9520 laser profiler listing', url: 'https://www.automate.org/products/shenzhen-sincevision-technology-co-ltd/sr9520-high-precision-3d-laser-profiler-sincevision', kind: 'datasheet' },
    { title: 'Middlebury structured-light datasets and stereo taxonomy', url: 'https://vision.middlebury.edu/stereo/', kind: 'reference' },
    { title: 'OpenCV – Structured light module', url: 'https://docs.opencv.org/4.x/d1/d90/group__structured__light.html', kind: 'documentation' },
    { title: 'IEC 61496 – Safety of machinery: electro-sensitive protective equipment', url: 'https://webstore.iec.ch/en/publication/26575', kind: 'standard' },
    { title: 'Hansard et al. – Time-of-Flight Cameras: Principles, Methods and Applications (Springer)', url: 'https://link.springer.com/book/10.1007/978-1-4471-4658-2', kind: 'reference' },
  ],
};

export default chapter;
