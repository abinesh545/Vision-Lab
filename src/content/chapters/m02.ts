import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm02',
  module: 2,
  title: 'Industrial Machine Vision Illumination',
  description: 'Lighting geometries, wavelength, polarisation, filters and strobe synchronisation — engineering contrast before the camera.',
  domain: 'Light & Illumination',
  difficulty: 'Foundational',
  readingMinutes: 40,
  prerequisites: ['m01'],
  related: ['m03', 'm06', 'm14', 'm21'],
  calculators: ['motion-blur', 'fps-interval'],
  simulators: ['sensor'],
  summary: String.raw`Illumination techniques are defined by **geometry** (where light comes from relative to the camera and surface normal), **spectrum** (which wavelengths) and **timing** (when light is on relative to exposure). Bright-field shows surfaces that reflect toward the lens; dark-field shows only features that scatter light (scratches, edges); backlight shows silhouettes; coaxial and dome lights suppress shadows and glare on shiny parts. Polarisers and bandpass filters remove unwanted light; strobing freezes motion and overpowers ambient light. Choose by working through **material → geometry → reflectivity → required feature → robustness**.`,
  sections: [
    {
      id: 'geometry-basics',
      title: 'The geometry framework: bright-field vs dark-field',
      body: String.raw`Draw three things: the surface normal, the light ray, and the camera's view direction. For a specular surface, the reflected ray leaves at the mirror angle.

- **Bright-field (BF):** the specular reflection of a flat surface **enters** the lens. Flat surfaces appear bright; anything that tilts or scatters light (scratch, dent, particle) deflects light away and appears **dark**.
- **Dark-field (DF):** the specular reflection **misses** the lens. Flat surfaces appear dark; only features that scatter or tilt light into the lens appear **bright**.

> [!PRINCIPLE]
> BF vs DF is not a property of the light fixture — it is a property of the *geometry between light, surface and camera*. A ring light can be bright-field at a short working distance and dark-field when mounted very low and close to the part.

| | Bright-field | Dark-field |
|---|---|---|
| Flat specular surface | Bright | Dark |
| Scratch / particle / embossing | Dark | Bright |
| Typical incidence angle | Near normal | Low angle (grazing, ≈ 10–30° from surface) |
| Use | Presence, print, general | Surface defects, engraved/embossed characters, edges on glass |`,
    },
    {
      id: 'backlight',
      title: 'Backlighting',
      body: String.raw`The light source is **behind** the object, facing the camera. Opaque objects block light and appear as black silhouettes on a white background.

- **Best for:** outer dimensional measurement, hole presence, gap measurement, transparent-container fill level (with care).
- **Collimated backlights** (with telecentric lenses) produce sharp edges without the "edge blooming" caused by light grazing the object's side walls; diffuse backlights are cheaper but edge position depends slightly on the object's thickness and the lens's angular acceptance.
- **Monochromatic (e.g. red or blue) backlights** reduce chromatic edge blur; shorter wavelengths reduce diffraction for very fine features.

> [!TROUBLESHOOT]
> Measured diameter changes with part height? Your non-telecentric lens sees the object's side wall and its magnification varies with distance. Use telecentric optics or calibrate at the correct plane.`,
    },
    {
      id: 'coaxial',
      title: 'Coaxial (on-axis) lighting',
      body: String.raw`A **beamsplitter** (half-mirror) inside the light directs illumination along the camera's optical axis. Flat specular surfaces return light straight back into the lens (very bright); textured, etched or tilted areas scatter light away (dark).

- **Use:** reading laser-etched codes on polished metal, inspecting flat wafers, die surfaces, flat glossy labels.
- **Limitations:** only ≈ 25 % of the source's light reaches the camera after passing the beamsplitter twice (50 % × 50 %, ideal splitter), so coaxial lights need high power; they are effective only on surfaces nearly perpendicular to the axis.
- **Coaxial in-lens illumination** also exists for telecentric lenses.`,
    },
    {
      id: 'dome',
      title: 'Dome (cloudy-day) lighting',
      body: String.raw`A hemisphere with a diffusely reflecting inner surface is illuminated from its rim; the object sees light coming from almost all directions, like an overcast sky. A hole in the top admits the camera.

- **Removes** glare and shadows on curved, crinkled or shiny parts (foil packs, ball bearings, cans).
- The camera hole appears as a **dark spot** on mirror-like flat surfaces; **flat-dome / coaxial-dome** combinations fill it with coaxial light.
- Requires short working distance (dome close to the part).

> [!MISCONCEPTION]
> "Diffuse light is always better." Diffuse light reduces glare but also **reduces contrast of surface topology** — a dent on a polished surface becomes invisible under perfect dome lighting. Use low-angle DF to reveal topology.`,
    },
    {
      id: 'ring-bar',
      title: 'Ring lights and bar lights',
      body: String.raw`**Ring light:** LEDs arranged in a circle around the lens. Directional, compact, symmetric. On specular objects it shows a ring-shaped reflection. Low-angle ring lights (LEDs pointing inward at shallow angles) are a standard dark-field source.

**Bar light:** a linear LED array; flexible: one bar at an angle gives directional raking light; two or four bars give quasi-uniform illumination over a rectangle; a long bar with a line-scan camera illuminates a line on a moving web.

| Parameter | Effect |
|---|---|
| Distance to part | Changes angle of incidence → BF/DF behaviour, uniformity |
| Diffuser on/off | Softer illumination vs. more intensity and sharper shadows |
| Segmented control | Quadrant switching for multiple directional images (photometric stereo) |`,
    },
    {
      id: 'structured-light',
      title: 'Structured light and laser line projection',
      body: String.raw`Instead of illuminating uniformly, project a **known pattern** (line, stripes, dot grid, random speckle). Deformation of the pattern as seen by an offset camera encodes **depth**.

- **Laser line projection** → laser triangulation profiles (Module 21).
- **Fringe / Gray-code projection** with a DLP projector → full-field 3D (Module 22).
- **Random dot projection** → adds texture so passive stereo matching can succeed on textureless surfaces (active stereo, e.g. RealSense D4xx IR projectors; Module 20).

> [!PRINCIPLE]
> In structured light, illumination is no longer just "contrast"; it is a **coding channel** that carries geometric information.`,
    },
    {
      id: 'polarization',
      title: 'Polarisation',
      body: String.raw`Light's electric field oscillates in a plane (linear polarisation). Specular reflection from dielectrics (plastic, glass, paint) tends to **preserve** the illumination's polarisation, while diffuse (multiply scattered) reflection **depolarises** it.

**Cross-polarisation:** put a linear polariser on the light and an analyser on the lens rotated 90°. Specular glare (polarisation preserved) is blocked; diffuse light (depolarised) passes — glare vanishes and the surface's true texture/print shows.

- Cost: each polariser transmits ≤ 50 % of unpolarised light; cross-polarised setups often lose 75 % or more of usable light → longer exposure or brighter lights.
- **Metals** reflect with a more complex phase change; cross-polarisation is less effective on bare metal.
- **Polarisation cameras** (e.g. Sony Polarsens sensors with on-chip 0°/45°/90°/135° wire grids) capture several polarisation states at once, enabling stress inspection in transparent plastics and glare removal in software.

At Brewster's angle $\theta_B = \arctan(n_2/n_1)$ the reflected light is fully s-polarised (≈ 56.3° for glass, n = 1.5).`,
    },
    {
      id: 'filters',
      title: 'Optical filters and wavelength selection',
      body: String.raw`| Filter type | Passes | Typical use |
|---|---|---|
| Bandpass (e.g. 625/30 nm) | Narrow band around LED wavelength | Block ambient light; essential with laser lines |
| Longpass | Above cut-on | Block visible, pass NIR |
| Shortpass / IR-cut | Below cut-off | Colour cameras, prevent NIR haze |
| Neutral density | All, attenuated | Reduce light without changing aperture |
| Polariser | One polarisation | Glare control |

**Colour selection rule:** light of the same colour as an object makes the object **bright**; complementary colour makes it **dark**. Use this to separate features with a monochrome camera — often better than a colour camera (full sensor resolution, no demosaicing, higher sensitivity).

**Ambient-light immunity:** a monochromatic LED + matching bandpass filter on the lens can reject most of the broad-band room light, because the filter only admits the narrow slice of ambient spectrum that overlaps the band.

> [!WARNING]
> Interference filters shift to shorter wavelengths at oblique angles. With wide-angle lenses the corners of the image see a shifted passband, causing vignetting-like brightness fall-off.`,
    },
    {
      id: 'strobe-sync',
      title: 'Strobe lighting and synchronisation',
      body: String.raw`**Strobing** fires the light only during the camera's exposure. Benefits: freezes motion, permits LED **overdrive** (several times rated current at low duty cycle), extends LED life, reduces heat, and makes the scene light much brighter than ambient.

**Signal chain:**
1. Trigger source (encoder/photo-eye/PLC) → camera **trigger input** (opto-isolated line).
2. Camera starts exposure after a programmable trigger delay.
3. Camera **strobe/flash output** goes active during exposure → light controller → constant-current pulse to LEDs.
4. Exposure ends; readout begins (Module 14).

**Motion freeze requirement:** blur in pixels = speed × effective light pulse (or exposure, whichever is shorter) / pixel size in object space.

$$b_{\text{px}} = \frac{v\,t_{\text{eff}}}{\text{mm/px}}$$

> [!TROUBLESHOOT]
> Dark or half-lit images under strobing: the light pulse does not overlap the exposure (check delay, polarity, line source), or with a **rolling shutter** different rows integrate at different times so a short flash lights only some rows. Use global shutter or make the flash cover the "all-rows-exposing" window.`,
    },
    {
      id: 'selection',
      title: 'Selecting illumination: material, geometry, reflectivity, requirement',
      body: String.raw`A practical decision procedure:

1. **What feature must be detected/measured?** (edge, presence, surface defect, print, 3D shape)
2. **Surface reflectivity:** diffuse, specular, mixed, transparent, translucent?
3. **Shape:** flat, curved, textured, deep cavities?
4. **Colour:** which wavelength maximises feature/background contrast?
5. **Motion:** is strobing required? what pulse width?
6. **Environment:** ambient light, space, dust, temperature, safety (lasers).
7. **Test** with a lighting kit; quantify contrast (e.g. $C = (I_f - I_b)/(I_f + I_b)$) instead of judging visually.

| Task | Typical first choice |
|---|---|
| Outer dimension of opaque part | Collimated backlight + telecentric lens |
| Code on polished metal | Coaxial or dark-field ring |
| Print on crinkled foil | Dome |
| Scratches on glass | Dark-field / low-angle |
| Fill level in amber bottle | NIR backlight |
| Height profile | Laser line (triangulation) |
| Glare on glossy plastic label | Cross-polarisation |`,
    },
    {
      id: 'controllers',
      title: 'Light controllers and electrical integration',
      body: String.raw`Industrial lights are driven by **constant-current** controllers (or have integrated drivers) with:
- Continuous, strobe and overdrive modes, programmable pulse width/current.
- Trigger inputs (NPN/PNP, 5–24 V), sometimes Ethernet/RS-232 for intensity setting.
- Protection against exceeding duty-cycle limits.

Dimming by **PWM** while continuously lit may produce **banding** if the PWM frequency is not much higher than 1/exposure — the exposure catches a variable number of PWM cycles. Use analog (linear current) dimming or strobing synchronised to exposure.`,
    },
  ],
  keyFormulas: [
    { label: 'Michelson contrast', tex: String.raw`C = \frac{I_{\max}-I_{\min}}{I_{\max}+I_{\min}}` },
    { label: 'Motion blur (pixels)', tex: String.raw`b_{\text{px}} = \frac{v\,t_{\text{eff}}}{s_{\text{obj}}}` },
    { label: "Brewster's angle", tex: String.raw`\theta_B = \arctan\!\left(\frac{n_2}{n_1}\right)` },
    { label: 'Duty cycle', tex: String.raw`D = t_{\text{pulse}} \cdot f_{\text{trigger}}` },
    { label: "Malus's law", tex: String.raw`I = I_0\cos^2\theta` },
  ],
  workedExamples: [
    {
      title: 'Strobe pulse to freeze conveyor motion',
      problem: String.raw`Parts move at 1.5 m/s. Object-space pixel size is 0.1 mm/px. Maximum acceptable blur is 0.5 px. What maximum flash duration is allowed?`,
      solution: String.raw`1. Allowed blur distance = $0.5 \times 0.1 = 0.05$ mm.
2. $t = d/v = 0.05\,\text{mm} / 1500\,\text{mm/s} = 3.33\times10^{-5}$ s.
3. **Max pulse ≈ 33 µs.** With continuous light the exposure itself must be ≤ 33 µs.`,
    },
    {
      title: 'LED overdrive duty cycle check',
      problem: String.raw`A light permits overdrive only at duty cycle ≤ 2 %. You trigger at 200 Hz with 80 µs pulses. Is it allowed?`,
      solution: String.raw`1. $D = 80\times10^{-6} \times 200 = 0.016 = 1.6\,\%$.
2. 1.6 % ≤ 2 % → **allowed**. At 300 Hz: $D = 2.4\,\%$ → not allowed; shorten pulse to ≤ 66 µs.`,
    },
    {
      title: 'Light loss with cross-polarisation',
      problem: String.raw`Unpolarised light passes a polariser (ideal), reflects diffusely (fully depolarised, reflectance 60 %), then passes an analyser at 90°. What fraction of source light reaches the lens?`,
      solution: String.raw`1. After polariser: 50 %.
2. Diffuse reflection: $0.5 \times 0.6 = 0.30$; depolarised.
3. Analyser passes half of unpolarised light: $0.30\times0.5 = 0.15$.
4. **15 %** of source power (ignoring geometry and real polariser losses of ~10–20 % more) — expect to compensate with brighter lights or longer exposure.`,
    },
  ],
  revisionQuestions: [
    { q: 'Define bright-field vs dark-field in terms of geometry.', a: 'Bright-field: specular reflection from the nominal surface enters the lens. Dark-field: it misses the lens, so only scattering features appear bright.' },
    { q: 'Why does a dome light hide dents on polished surfaces?', a: 'Illumination arrives from all directions, so tilted facets still reflect light toward the camera; topology contrast disappears.' },
    { q: 'How does cross-polarisation remove glare?', a: 'Specular reflection preserves polarisation and is blocked by the crossed analyser; depolarised diffuse light passes.' },
    { q: 'Why combine a monochromatic LED with a bandpass filter?', a: 'The filter passes the LED band but rejects most broadband ambient light, making the system immune to room lighting changes.' },
    { q: 'What causes partially lit images with a rolling-shutter camera and short flash?', a: 'Rows integrate at different times; a flash shorter than the readout skew only illuminates rows exposing during the flash.' },
    { q: 'Why are backlights combined with telecentric lenses for gauging?', a: 'Telecentric lenses have constant magnification with distance and accept only near-parallel rays, giving sharp, distance-independent silhouettes.' },
  ],
  exercises: [
    {
      title: 'Lighting plan for three parts',
      task: 'Propose an illumination technique for: (a) laser-etched DataMatrix on a stainless-steel shaft, (b) presence of a clear O-ring on a black housing, (c) outer diameter of a turned brass pin to ±10 µm. Justify each.',
      hint: '(a) low-angle dark-field ring or diffuse dome depending on etch type (curved shaft → dome/diffuse bar along axis). (b) Low-angle or UV if the O-ring fluoresces; or polarisation. (c) Collimated backlight + telecentric lens.',
    },
  ],
  quiz: [
    { q: 'Scratches on a polished surface under dark-field illumination appear:', options: ['Dark', 'Bright', 'Invisible', 'Coloured'], answer: 1, explanation: 'Scratches scatter light into the lens while the flat surface reflects it away.' },
    { q: 'Coaxial lighting is most effective on:', options: ['Curved shiny parts', 'Flat specular surfaces perpendicular to the axis', 'Transparent liquids', 'Rough castings'], answer: 1, explanation: 'Light returns along the axis only from surfaces near-perpendicular to it.' },
    { q: 'To make a red feature appear dark on a monochrome camera, use:', options: ['Red light', 'Green or blue light', 'White light', 'NIR light'], answer: 1, explanation: 'Red objects absorb complementary colours.' },
    { q: 'Brewster angle for n = 1.5 glass is about:', options: ['33.7°', '45°', '56.3°', '72°'], answer: 2, explanation: 'arctan(1.5) = 56.3°.' },
    { q: 'Which statement about strobing is FALSE?', options: ['It freezes motion', 'It allows overdrive at low duty cycle', 'It increases average LED power', 'It overpowers ambient light'], answer: 2, explanation: 'Strobing lowers average power.' },
    { q: 'A dome light\'s dark spot on flat mirrors is caused by:', options: ['LED failure', 'The camera hole at the top', 'Polarisation', 'Lens vignetting'], answer: 1, explanation: 'The mirror reflects the hole region which emits no light.' },
    { q: 'Interference bandpass filters at oblique incidence:', options: ['Shift to longer wavelength', 'Shift to shorter wavelength', 'Do not change', 'Become polarisers only'], answer: 1, explanation: 'The passband blue-shifts with angle.' },
  ],
  flashcards: [
    { front: 'Bright-field', back: 'Specular reflection enters lens: flat = bright, defects = dark' },
    { front: 'Dark-field', back: 'Specular reflection misses lens: flat = dark, defects = bright' },
    { front: 'Backlight best for', back: 'Silhouette dimensioning, holes, gaps' },
    { front: 'Coaxial light', back: 'Beamsplitter on axis; for flat shiny surfaces; ~25% efficiency' },
    { front: 'Dome light', back: 'Diffuse "cloudy day" light for curved shiny parts' },
    { front: 'Cross-polarisation', back: 'Polariser on light + analyser at 90° on lens → removes specular glare' },
    { front: 'Same colour light → object appears', back: 'Bright (complementary → dark)' },
    { front: 'Strobe overdrive', back: 'Pulse LEDs above rated current at low duty cycle for more light' },
    { front: 'Motion blur', back: 'b_px = v·t / (mm per px)' },
    { front: 'PWM dimming risk', back: 'Banding / intensity flicker between frames' },
  ],
  glossary: [
    { term: 'Bright-field', definition: 'Illumination geometry where specular reflections from the nominal surface enter the lens.' },
    { term: 'Dark-field', definition: 'Illumination geometry where specular reflections miss the lens; only scattering features appear bright.' },
    { term: 'Backlight', definition: 'Illumination from behind the object to create a silhouette.' },
    { term: 'Coaxial light', definition: 'Light injected along the optical axis via a beamsplitter.' },
    { term: 'Dome light', definition: 'Hemispherical diffuse illuminator providing light from nearly all directions.' },
    { term: 'Overdrive', definition: 'Pulsing LEDs above continuous current rating for short durations.' },
    { term: 'Bandpass filter', definition: 'Optical filter transmitting a narrow range of wavelengths.' },
    { term: 'Analyser', definition: 'The polariser placed in front of the camera in a polarised setup.' },
    { term: 'Photometric stereo', definition: 'Recovering surface normals from several images lit from different directions.' },
  ],
  references: [
    { title: 'Edmund Optics — Choose the Correct Illumination', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/illumination/choose-the-correct-illumination/', kind: 'article' },
    { title: 'Edmund Optics — Illumination Techniques (Imaging Resource Guide)', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/illumination-techniques/', kind: 'article' },
    { title: 'Smart Vision Lights — Lighting knowledge base', url: 'https://smartvisionlights.com/', kind: 'reference' },
    { title: 'CCS Inc. — Lighting technical guides', url: 'https://www.ccs-grp.com/', kind: 'reference' },
    { title: 'Sony Semiconductor — Polarsens polarisation image sensor', url: 'https://www.sony-semicon.com/en/technology/industry/polarsens.html', kind: 'datasheet' },
    { title: 'IEC 62471 Photobiological safety of lamps', url: 'https://webstore.iec.ch/publication/7076', kind: 'standard' },
  ],
};

export default chapter;
