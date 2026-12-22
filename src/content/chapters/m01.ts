import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm01',
  module: 1,
  title: 'Fundamentals of Light',
  description: 'Photons, waves, the spectrum and light–matter interaction: the physical input to every vision system.',
  domain: 'Light & Illumination',
  difficulty: 'Foundational',
  readingMinutes: 35,
  prerequisites: [],
  related: ['m02', 'm03', 'm06'],
  calculators: [],
  simulators: ['sensor'],
  summary: String.raw`Every machine vision measurement starts as **electromagnetic energy** leaving a light source, interacting with an object, and arriving at a sensor. This chapter builds that physics bottom-up: light as a wave (wavelength $\lambda$, frequency $\nu$) and as a stream of photons (energy $E = h\nu$); the spectrum from UV to SWIR; how surfaces reflect, refract, absorb and scatter light; and how LEDs and lasers create light in the first place. The engineering takeaway: **the camera never sees the object — it sees the light the object sends back.** Controlling that light is usually the cheapest way to make an inspection robust.`,
  sections: [
    {
      id: 'em-waves-photons',
      title: 'Electromagnetic waves and photons',
      body: String.raw`**What is it?** Light is a self-propagating oscillation of coupled electric ($\vec E$) and magnetic ($\vec B$) fields. Maxwell's equations show that a changing $\vec E$ creates $\vec B$ and vice-versa, so the disturbance travels without a medium.

**Why two models?** Light behaves as a *wave* when it propagates (interference, diffraction, polarisation) and as *particles* — photons — when it is emitted or absorbed (photoelectric effect, sensor shot noise).

| Behaviour | Model that explains it | Where it matters in vision |
|---|---|---|
| Diffraction blur, Airy disk | Wave | Lens resolution limit at small apertures |
| Polarisation filtering | Wave (transverse $\vec E$) | Glare suppression |
| Photon → electron in a photodiode | Particle | Quantum efficiency, shot noise |
| Shot noise $\sigma = \sqrt{N}$ | Particle (Poisson statistics) | SNR in low light |

> [!PRINCIPLE]
> Energy is exchanged with matter in discrete quanta. A sensor pixel counts *photons converted to electrons*, which is why image noise has a fundamental floor that no electronics can remove.

**Input → output:** source electrical power → photons with a spectrum and direction → (object interaction) → photons into the lens.`,
    },
    {
      id: 'wave-parameters',
      title: 'Wavelength, frequency, amplitude and energy',
      body: String.raw`A monochromatic wave is described by:

- **Wavelength** $\lambda$ — spatial period (nm for light).
- **Frequency** $\nu$ — oscillations per second (Hz). Visible light ≈ 430–750 THz.
- **Amplitude** — peak field strength; **intensity/irradiance** is proportional to amplitude squared (W/m²).
- **Photon energy** $E = h\nu = hc/\lambda$.

$$E = \frac{hc}{\lambda},\qquad h = 6.626\times10^{-34}\,\text{J·s},\quad c = 2.998\times10^{8}\,\text{m/s}$$

A convenient form: $E[\text{eV}] \approx 1239.84 / \lambda[\text{nm}]$.

| Wavelength | Colour | Photon energy |
|---|---|---|
| 365 nm | UV-A | 3.40 eV |
| 450 nm | Blue | 2.76 eV |
| 525 nm | Green | 2.36 eV |
| 630 nm | Red | 1.97 eV |
| 850 nm | NIR | 1.46 eV |
| 1550 nm | SWIR | 0.80 eV |

> [!MISCONCEPTION]
> "Brighter light means higher-energy photons." No — brightness (irradiance) is the **number** of photons per second per area. Photon energy depends only on wavelength. Doubling LED current roughly doubles photon count, not photon energy.

**Why it matters for sensors:** silicon has a bandgap of ≈1.12 eV, so photons longer than ≈1100 nm cannot create an electron–hole pair in silicon. That is the physical reason standard CMOS cameras are blind in SWIR and why InGaAs sensors exist.`,
    },
    {
      id: 'speed-of-light',
      title: 'Speed of light and refractive index',
      body: String.raw`In vacuum, light travels at exactly $c = 299\,792\,458$ m/s (defined value). In a material it travels slower:

$$v = \frac{c}{n}$$

where $n$ is the **refractive index** (air ≈ 1.0003, water ≈ 1.33, crown glass ≈ 1.52, polycarbonate ≈ 1.58). Frequency stays the same when light enters a medium; the wavelength shrinks to $\lambda/n$.

Engineering consequences:
- **Refraction** — the basis of every lens (Module 3).
- **Dispersion** — $n$ depends on $\lambda$, which causes chromatic aberration.
- **Time-of-Flight cameras** use $c$ directly: 1 ns round trip ≈ 15 cm distance. Picosecond timing is needed for millimetre resolution (Module 22).`,
    },
    {
      id: 'spectrum',
      title: 'The electromagnetic spectrum: UV, visible, NIR, SWIR',
      body: String.raw`| Band | Approx. range | Typical sources | Typical sensors | Industrial uses |
|---|---|---|---|---|
| UV-A | 315–400 nm | UV LEDs, Hg lamps | Si CMOS (reduced QE), UV-enhanced | Fluorescence, adhesive/coating presence, surface scratches |
| Visible | 380–750 nm | White/colour LEDs | Si CMOS/CCD | General inspection, colour checks |
| NIR | 750–1000 nm (to ≈1100 nm) | 850/940 nm LEDs, lasers | Si CMOS (falling QE) | Ambient-light rejection, see through some dyes/plastics, active 3D |
| SWIR | ≈0.9–1.7 µm (extended to 2.5 µm) | Halogen, SWIR LEDs | InGaAs | Moisture detection, silicon wafer inspection, plastic sorting |

> [!ASSUMPTION]
> Band edges vary between standards (ISO 20473, CIE). The ranges above are typical engineering conventions, not hard boundaries.

**Selection rule:** choose a wavelength where the *contrast between feature and background* is maximum, the sensor QE is acceptable, and ambient light can be filtered out. This is often non-obvious — e.g. red ink on red plastic disappears under red light but becomes black under blue or green light.`,
    },
    {
      id: 'reflection',
      title: 'Reflection, refraction, absorption and scattering',
      body: String.raw`When light reaches a surface, energy is partitioned:

$$\text{Incident} = \text{Reflected} + \text{Transmitted} + \text{Absorbed}$$

(scattering redistributes reflected/transmitted energy over many directions).

**Reflection.** At a smooth interface the angle of reflection equals the angle of incidence ($\theta_r = \theta_i$). The fraction reflected depends on refractive indices and polarisation (Fresnel equations). At normal incidence:

$$R = \left(\frac{n_1 - n_2}{n_1 + n_2}\right)^2$$

For air→glass ($n=1.5$): $R = (0.5/2.5)^2 = 4\%$ per surface — the reason lenses need anti-reflection coatings.

**Refraction.** Snell's law: $n_1 \sin\theta_1 = n_2 \sin\theta_2$. Above the critical angle going from dense to less-dense media, **total internal reflection** occurs (used in light guides, prisms).

**Absorption.** Energy converted to heat or to electronic excitation. Wavelength-selective absorption is what gives objects colour: a red object absorbs blue/green and reflects red.

**Scattering.** Redirection by microscopic roughness or particles. Rough surfaces scatter in many directions; this is the physics of diffuse reflection and of the "glow" in translucent plastics (subsurface scattering, which also degrades laser-line sharpness in 3D scanning).

> [!PRINCIPLE]
> A machine vision image is a map of **how much light each object point sends toward the lens**. Features become visible only when they change reflection, transmission, absorption or scattering relative to their surroundings.

**Interaction with the next component:** the reflected light field (intensity, direction, spectrum, polarisation) is what the lens collects. Directional properties decide whether light even reaches the aperture.`,
    },
    {
      id: 'specular-diffuse',
      title: 'Specular and diffuse reflection',
      body: String.raw`- **Specular** (mirror-like): light leaves at $\theta_r = \theta_i$. Polished metal, glass, glossy paint. The camera sees either very bright glare (if aligned with the reflection) or almost nothing.
- **Diffuse** (Lambertian): light is scattered into all directions; ideal Lambertian radiance is independent of viewing angle, with intensity $\propto \cos\theta$. Paper, matte plastic, sand-blasted metal.
- **Real surfaces** are mixtures: a specular lobe plus a diffuse component, described by a BRDF (bidirectional reflectance distribution function).

| Surface | Dominant behaviour | Lighting consequence |
|---|---|---|
| Machined aluminium | Specular + directional texture | Use diffuse dome or coaxial light |
| Matte black rubber | Diffuse, low albedo | Needs high intensity / long exposure |
| Glossy PCB solder mask | Specular lobe | Low-angle or dark-field to see defects |
| Paper label | Diffuse | Easy: almost any lighting |

> [!MISCONCEPTION]
> "Increase the light to fix glare." Glare is a *geometric* problem: the specular ray reaches the lens. More intensity makes it worse. Change the geometry (angle, dome, coaxial) or use polarisation.

> [!TROUBLESHOOT]
> If a bright spot moves when you tilt the part slightly, it is specular reflection. If brightness changes smoothly with tilt, it is diffuse.`,
    },
    {
      id: 'led-principle',
      title: 'LED working principle',
      body: String.raw`An LED is a forward-biased **p-n junction** in a direct-bandgap semiconductor (InGaN for blue/green/white, AlGaInP for red/amber, GaAs/AlGaAs for NIR).

1. Forward voltage pushes electrons from the n-side and holes from the p-side into the junction (active region, often quantum wells).
2. An electron drops from the conduction band into a hole in the valence band (**radiative recombination**).
3. The energy difference is emitted as a photon: $\lambda \approx hc/E_g$.

**White LEDs** are usually blue InGaN dies coated with a yellow phosphor (Ce:YAG). The spectrum has a blue peak (~450 nm) plus a broad yellow hump — important when colour accuracy or wavelength-selective filtering matters.

| Parameter | Typical value | Why it matters |
|---|---|---|
| Spectral width (FWHM) | 20–40 nm (coloured) | Filter selection, chromatic aberration |
| Forward voltage | 1.8–3.5 V | Driver design |
| Optical output vs. current | ~linear, droops at high current | Strobe overdrive |
| Temperature coefficient | output drops and $\lambda$ shifts with heat | Brightness drift over a shift |

> [!PRINCIPLE]
> LED light output follows **current**, not voltage. Machine vision lights use constant-current drivers. Strobing at high current for short pulses (overdrive) gives more light without overheating because average power stays low.

**Interaction with next component:** the controller (Module 2) is triggered by the camera's strobe output or a PLC, switching current within microseconds.`,
    },
    {
      id: 'laser-principle',
      title: 'Laser working principle',
      body: String.raw`LASER = Light Amplification by Stimulated Emission of Radiation.

1. **Gain medium** (for vision, almost always a semiconductor laser diode) is pumped by current until **population inversion** exists: more electrons in the upper state than the lower.
2. A passing photon triggers **stimulated emission**: an excited electron emits a second photon that is identical in wavelength, phase, direction and polarisation.
3. An **optical resonator** (cleaved facets acting as mirrors) makes light bounce back and forth, amplifying.
4. Above the **threshold current**, output becomes coherent, narrow-band and highly directional.

For line scanners, a **Powell lens** or cylindrical lens spreads the beam into a uniform line (Module 21).

> [!WARNING]
> Laser classes (IEC 60825-1): Class 2 visible lasers rely on the blink reflex; Class 3R/3B can injure the eye directly. Always check the scanner's laser class and follow site safety rules.

**Speckle:** coherence makes rough surfaces produce a random interference pattern. Speckle adds noise to laser triangulation peak detection and is a key limit on 3D accuracy.`,
    },
    {
      id: 'laser-vs-led',
      title: 'Laser vs LED',
      body: String.raw`| Property | LED | Laser diode |
|---|---|---|
| Emission | Spontaneous | Stimulated |
| Spectral width | 20–40 nm | < 1–2 nm |
| Coherence | Low | High (causes speckle) |
| Beam divergence | Wide (needs optics to shape) | Very low; easily formed into thin lines/dots |
| Eye safety | Usually simple (IEC 62471 photobiological) | Laser classes, interlocks |
| Cost | Low | Higher |
| Typical vision use | Area illumination, backlights, domes | Line projection for 3D, pattern projectors, pointers |

**Selection:** use LEDs to *illuminate*; use lasers to *project geometry* (a thin line or dot whose position encodes depth).`,
    },
    {
      id: 'human-vs-camera',
      title: 'Human vision vs camera spectral sensitivity',
      body: String.raw`The human eye has three cone types (S ≈ 420 nm, M ≈ 534 nm, L ≈ 564 nm peaks) and peaks in photopic sensitivity near 555 nm. Silicon photodiodes respond from roughly 350 nm to 1100 nm, with QE typically peaking somewhere around 500–600 nm depending on design (front- vs back-illuminated, NIR-enhanced).

Consequences:
- Cameras **see NIR** the eye cannot. Colour cameras therefore use an **IR-cut filter**; monochrome cameras often don't, so NIR from sunlight or halogen lamps leaks into images.
- Colour cameras' RGB filter curves are **not** the eye's cone curves — colour accuracy requires a colour-correction matrix (Module 9).
- An image that "looks fine" to a person may have poor contrast for the camera, and vice-versa.

> [!VERIFIED]
> Sensor QE curves are measured and published per EMVA 1288 by many camera vendors. Always use the datasheet QE curve of *your* sensor, at *your* wavelength, when calculating exposure.`,
    },
    {
      id: 'role-of-illumination',
      title: 'Role of illumination in machine vision',
      body: String.raw`Illumination is the **first signal-conditioning stage** of the measurement chain. The goals:

1. **Maximise contrast** between features of interest and background.
2. **Minimise variation** not related to the defect (ambient light, part orientation, surface finish changes).
3. **Provide enough photons** for a short exposure (freezing motion) with good SNR.
4. **Be stable** over temperature and lifetime.

> [!PRINCIPLE]
> A rule of thumb used throughout the industry: fix the image with light and optics first; use algorithms to handle what remains. An algorithm cannot recover information that never reached the sensor.

**Troubleshooting checklist when images vary:** ambient light changes (windows, overhead lamps), LED temperature drift, part surface finish variations between batches, lens aperture or focus moved, strobe timing mismatched with exposure.`,
    },
    {
      id: 'radiometry',
      title: 'Radiometry: from watts to photons per pixel',
      body: String.raw`To estimate whether a design has enough light you convert optical power into photons:

$$N_{\text{photons}} = \frac{P \, t}{E_{\text{photon}}} = \frac{P\,t\,\lambda}{h\,c}$$

Then electrons collected $= \eta \cdot N_{\text{photons}}$ where $\eta$ is the quantum efficiency.

> [!MODEL]
> This chain ignores optics transmission, the inverse-square fall-off from the source, the object's reflectance, and the fraction of reflected light captured by the lens aperture ($\propto 1/N^2$). A full radiometric budget multiplies all of these factors; they are covered in Modules 2, 3 and 6.

**Practical use:** comparing a 525 nm and an 850 nm light at the same radiant power — the 850 nm light has more photons per joule (lower energy each), but silicon QE is usually lower there, so the electron count may still be lower.`,
    },
  ],
  keyFormulas: [
    { label: 'Wave relation', tex: String.raw`c = \lambda\,\nu` },
    { label: 'Photon energy', tex: String.raw`E = h\nu = \frac{hc}{\lambda}` },
    { label: 'Photon energy (practical)', tex: String.raw`E[\text{eV}] \approx \frac{1239.84}{\lambda[\text{nm}]}` },
    { label: 'Speed in medium', tex: String.raw`v = \frac{c}{n}` },
    { label: "Snell's law", tex: String.raw`n_1\sin\theta_1 = n_2\sin\theta_2` },
    { label: 'Normal-incidence reflectance', tex: String.raw`R = \left(\frac{n_1-n_2}{n_1+n_2}\right)^2` },
    { label: 'Photon count', tex: String.raw`N = \frac{P\,t\,\lambda}{h\,c}` },
  ],
  workedExamples: [
    {
      title: 'Photon energy and frequency of a 625 nm red LED',
      problem: String.raw`Compute $\nu$ and $E$ for $\lambda = 625$ nm.`,
      solution: String.raw`1. $\nu = c/\lambda = 2.998\times10^8 / 625\times10^{-9} = 4.797\times10^{14}$ Hz ≈ **480 THz**.
2. $E = h\nu = 6.626\times10^{-34}\times4.797\times10^{14} = 3.178\times10^{-19}$ J.
3. In eV: $3.178\times10^{-19} / 1.602\times10^{-19} = $ **1.98 eV** (check: $1239.84/625 = 1.984$ eV ✓).`,
    },
    {
      title: 'How many photons reach a pixel?',
      problem: String.raw`A pixel receives 2 pW of 525 nm light during a 1 ms exposure. QE = 0.65. How many photons and electrons?`,
      solution: String.raw`1. Energy received: $P\,t = 2\times10^{-12}\,\text{W} \times 1\times10^{-3}\,\text{s} = 2\times10^{-15}$ J.
2. Photon energy: $E = 1239.84/525 = 2.362$ eV $= 2.362\times1.602\times10^{-19} = 3.784\times10^{-19}$ J.
3. Photons: $N = 2\times10^{-15}/3.784\times10^{-19} = 5285$.
4. Electrons: $0.65 \times 5285 \approx$ **3435 e⁻**.
5. Shot noise: $\sqrt{3435} \approx 58.6$ e⁻ → shot-noise-limited SNR ≈ 58.6 (≈35.4 dB).

> [!CALCULATED]
> Values above are an ideal estimate; real SNR is lower once read noise and dark current are added (Module 6).`,
    },
    {
      title: 'Reflection loss at an uncoated lens',
      problem: String.raw`A simple lens has two uncoated air–glass surfaces ($n=1.5$). What fraction of light is transmitted (ignoring absorption and multiple reflections)?`,
      solution: String.raw`1. Per surface: $R = ((1-1.5)/(1+1.5))^2 = (0.2)^2 = 0.04$.
2. Transmission per surface $= 0.96$.
3. Two surfaces: $0.96^2 = 0.9216$ → **≈92.2 %** transmitted.
4. A 6-element lens with 12 uncoated surfaces: $0.96^{12} = 0.613$ — only 61 %, plus stray-light ghosts. This is why multi-layer AR coatings (≈0.5 % per surface or better) are essential.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why can a standard silicon CMOS camera not image at 1550 nm?', a: String.raw`Photon energy at 1550 nm is ≈0.80 eV, below silicon's ≈1.12 eV bandgap, so photons cannot create electron–hole pairs. InGaAs (bandgap ≈0.75 eV) is needed.` },
    { q: 'What changes when light enters glass: frequency, wavelength or speed?', a: 'Speed and wavelength drop by factor n; frequency (and photon energy) stays constant.' },
    { q: 'Why does increasing illumination not remove glare?', a: 'Glare is specular reflection directed into the lens; it is a geometric problem. Change angle, use diffuse/coaxial lighting or cross-polarisation.' },
    { q: 'How does an LED produce light?', a: 'Radiative recombination of electrons and holes in a forward-biased direct-bandgap p-n junction; photon energy ≈ bandgap energy.' },
    { q: 'What property of laser light causes speckle?', a: 'Spatial and temporal coherence: scattered waves from a rough surface interfere constructively/destructively at the sensor.' },
    { q: 'Why do colour cameras include an IR-cut filter?', a: 'Silicon responds to NIR, which passes through the colour filters and would distort colour reproduction.' },
  ],
  exercises: [
    {
      title: 'Choose a wavelength for a label inspection',
      task: 'You must read black print on a red cardboard box with a monochrome camera. Which LED colour maximises contrast and why? What happens with a white light and a colour camera?',
      hint: 'Red cardboard reflects red strongly, so red light makes the background bright and the black print stays dark — highest contrast. Blue/green would darken the background and reduce contrast. A white light + colour camera works but wastes 2/3 of pixels in a Bayer pattern for this task.',
    },
    {
      title: 'Photon budget',
      task: 'Repeat Worked Example 2 at 850 nm with QE = 0.25 and the same 2 pW power. Compare the electron counts.',
      hint: 'E = 1.459 eV, N ≈ 8559 photons, electrons ≈ 2140 — fewer than at 525 nm despite more photons.',
    },
  ],
  quiz: [
    { q: 'Photon energy at 450 nm is approximately:', options: ['1.46 eV', '2.76 eV', '3.40 eV', '0.80 eV'], answer: 1, explanation: '1239.84/450 = 2.755 eV.' },
    { q: 'Increasing the current of an LED mainly increases:', options: ['Photon energy', 'Wavelength', 'Number of photons per second', 'Speed of light'], answer: 2, explanation: 'Photon energy is set by bandgap; current controls the photon emission rate.' },
    { q: 'Normal-incidence reflectance of an uncoated air–glass (n=1.5) surface is:', options: ['0.4 %', '4 %', '15 %', '25 %'], answer: 1, explanation: '((1−1.5)/(1+1.5))² = 0.04.' },
    { q: 'A Lambertian surface:', options: ['Reflects only at the mirror angle', 'Appears equally bright from all viewing angles', 'Absorbs all light', 'Is always transparent'], answer: 1, explanation: 'Radiance is independent of viewing angle for an ideal Lambertian reflector.' },
    { q: 'Which property is NOT typical of laser diodes compared to LEDs?', options: ['Narrow spectrum', 'High coherence', 'Wide divergent beam needing no shaping', 'Stimulated emission'], answer: 2, explanation: 'Laser beams have low divergence; LEDs are the wide emitters.' },
    { q: 'Silicon sensors stop responding beyond roughly:', options: ['700 nm', '850 nm', '1100 nm', '1700 nm'], answer: 2, explanation: 'Silicon bandgap ≈1.12 eV corresponds to ≈1107 nm.' },
    { q: 'Shot noise standard deviation for 10,000 electrons is:', options: ['10', '100', '1000', '10,000'], answer: 1, explanation: 'Poisson: σ = √N = 100.' },
    { q: 'When light enters water from air, its frequency:', options: ['Increases', 'Decreases', 'Stays the same', 'Becomes zero'], answer: 2, explanation: 'Frequency is conserved; speed and wavelength change.' },
  ],
  flashcards: [
    { front: 'E = ?  (photon)', back: 'E = hν = hc/λ ≈ 1239.84/λ[nm] eV' },
    { front: 'Silicon bandgap and cutoff', back: '≈1.12 eV → ≈1100 nm' },
    { front: 'Snell\'s law', back: 'n₁ sin θ₁ = n₂ sin θ₂' },
    { front: 'Specular reflection', back: 'Mirror-like, θr = θi; causes glare when aligned to lens' },
    { front: 'Diffuse (Lambertian) reflection', back: 'Scattered in all directions; brightness independent of viewing angle' },
    { front: 'Why white LEDs have a blue peak', back: 'Blue InGaN die + yellow phosphor conversion' },
    { front: 'Speckle', back: 'Random interference pattern from coherent (laser) light on rough surfaces' },
    { front: 'Shot noise', back: 'σ = √N, fundamental Poisson noise of photon arrival' },
    { front: 'NIR band (vision usage)', back: '≈750–1000 nm, e.g. 850/940 nm LEDs, used to reject ambient light' },
    { front: 'Fresnel reflectance at normal incidence', back: 'R = ((n₁−n₂)/(n₁+n₂))²' },
  ],
  glossary: [
    { term: 'Photon', definition: 'Quantum of electromagnetic energy E = hν.' },
    { term: 'Wavelength', definition: 'Spatial period of an electromagnetic wave; determines colour/band and photon energy.' },
    { term: 'Irradiance', definition: 'Optical power per unit area incident on a surface (W/m²).' },
    { term: 'Refractive index', definition: 'Ratio n = c/v of light speed in vacuum to speed in a medium.' },
    { term: 'Lambertian surface', definition: 'Ideal diffuse reflector whose radiance is independent of viewing direction.' },
    { term: 'BRDF', definition: 'Bidirectional reflectance distribution function: describes how a surface reflects light from each incoming to each outgoing direction.' },
    { term: 'Bandgap', definition: 'Energy gap between valence and conduction bands; sets LED emission wavelength and photodiode cutoff.' },
    { term: 'Coherence', definition: 'Fixed phase relationship of a wave over time/space; high in lasers.' },
    { term: 'SWIR', definition: 'Short-wave infrared, ≈0.9–1.7 µm (extended to 2.5 µm); needs InGaAs or similar sensors.' },
    { term: 'Quantum efficiency (QE)', definition: 'Fraction of incident photons converted into collected electrons.' },
  ],
  references: [
    { title: 'EMVA 1288 Standard for Characterization of Image Sensors and Cameras', url: 'https://www.emva.org/standards-technology/emva-1288/', kind: 'standard' },
    { title: 'NIST — Fundamental physical constants (h, c)', url: 'https://physics.nist.gov/cuu/Constants/', kind: 'reference' },
    { title: 'Edmund Optics — Imaging Electronics 101: Understanding Camera Sensors', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/understanding-camera-sensors-for-machine-vision-applications/', kind: 'article' },
    { title: 'Edmund Optics — Choose the Correct Illumination', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/illumination/choose-the-correct-illumination/', kind: 'article' },
    { title: 'IEC 60825-1 Safety of laser products', url: 'https://webstore.iec.ch/publication/3587', kind: 'standard' },
    { title: 'HyperPhysics — Light and Vision', url: 'http://hyperphysics.phy-astr.gsu.edu/hbase/ems1.html', kind: 'reference' },
  ],
};

export default chapter;
