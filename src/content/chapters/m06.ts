import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm06',
  module: 6,
  title: 'Camera Sensor Internal Architecture',
  description:
    'The physical journey from photons to electrons to voltage: photodiodes, pixel circuits, CCD vs CMOS readout, noise sources, SNR, dynamic range and shutter types.',
  domain: 'Sensor & Conversion',
  difficulty: 'Intermediate',
  readingMinutes: 50,
  prerequisites: ['m01', 'm03'],
  related: ['m07', 'm08', 'm14', 'm17', 'm05'],
  calculators: ['adc', 'motion-blur', 'fps-interval'],
  simulators: ['sensor'],
  summary: String.raw`An image sensor is an array of **photodiodes** that turn photons into electrons by the internal photoelectric effect. Each photodiode stores those electrons in a potential well for the exposure time. The charge is then converted to a voltage, amplified and digitised.

**CCD** sensors move the charge packets across the chip to one shared output amplifier. **CMOS** sensors convert charge to voltage *inside every pixel* and read rows out through column circuits and on-chip ADCs.

Every step adds noise or limits signal. **Quantum efficiency**, **full-well capacity**, **dark current**, **read noise** and **shot noise** together determine SNR and dynamic range, characterised in a standard way by **EMVA 1288**.`,
  sections: [
    {
      id: 'photoelectric',
      title: 'The photoelectric effect in silicon',
      body: String.raw`**Principle.** A photon of energy $E = h c/\lambda$ absorbed in silicon can lift an electron from the valence band to the conduction band. This happens if $E$ exceeds the silicon bandgap $E_g \approx 1.12$ eV at room temperature. That corresponds to a cut-off wavelength:

$$\lambda_c = \frac{h c}{E_g} \approx \frac{1240\ \text{eV·nm}}{1.12\ \text{eV}} \approx 1100\ \text{nm}$$

The process is the **internal** photoelectric effect: the electron stays inside the crystal, creating an **electron–hole pair**. (The external photoelectric effect, which ejects electrons into vacuum, was used in photomultiplier tubes.)

**Absorption depth depends on wavelength.** Blue light (≈450 nm) is absorbed within about 0.3–0.4 µm of the surface. Red (≈650 nm) penetrates about 3 µm; NIR (≈850 nm) penetrates about 15–20 µm. NIR photons can therefore pass through a thin photodiode without being absorbed, or generate charge deep in the substrate that diffuses into a **neighbouring** pixel (crosstalk, loss of MTF). NIR-enhanced sensors use thicker epitaxial layers or deep-trench isolation.

> [!PRINCIPLE]
> One absorbed photon in the visible range produces **at most one** collected electron. Quantum efficiency (QE) is the fraction of incident photons that end up as collected electrons. It is always below 100 % because of reflection, absorption in overlying layers, recombination and fill factor.`,
    },
    {
      id: 'photodiode',
      title: 'The photodiode and charge accumulation',
      body: String.raw`**What it is.** A **pn junction** (in modern sensors, a **pinned photodiode**: p+ / n / p-substrate) that is reverse-biased to create a depletion region with an internal electric field.

**How it works internally.**

1. **Reset:** the photodiode node is connected to a reset voltage, emptying the n-region of electrons. The pinned photodiode becomes fully depleted.
2. **Integration (exposure):** photons create electron–hole pairs. The electric field sweeps electrons into the n-region potential well; holes go to the substrate/ground. The stored charge $Q = n_e\,q$ grows linearly with light.
3. **Saturation:** the well can only hold a finite number of electrons, the **full-well capacity** (FWC). Excess electrons spill over (blooming), are drained by anti-blooming gates, or simply clip.
4. **Transfer:** a transfer gate (CMOS 4T) or clocked electrodes (CCD) move the charge out for measurement.

**Why pinned photodiodes.** The p+ surface layer keeps the silicon–oxide interface away from the depletion region, which suppresses dark current from interface states. It also allows **complete** charge transfer, which eliminates kTC reset noise when combined with correlated double sampling.

| Parameter | Typical range (industrial CMOS) |
|---|---|
| Pixel pitch | 1.4–10 µm |
| Full well | 2 000 – 100 000 e⁻ (roughly ∝ pixel area) |
| Conversion gain | 20 – 200 µV/e⁻ |

> [!VERIFIED]
> Example: the Sony IMX548 in the Baumer VCXU.2-57C (2.74 µm pixel) has a measured saturation capacity of about 9 700 e⁻ and QE ≈ 53 % at 533 nm (Baumer EMVA 1288 report, release 3.1).`,
    },
    {
      id: 'microlens',
      title: 'Microlenses, fill factor and pixel stack',
      body: String.raw`Looking down through a pixel from the light side:

| Layer (front-side illuminated, FSI) | Function |
|---|---|
| Microlens | Focuses light onto the photodiode, raising effective fill factor |
| Colour filter (if colour) | Passes only R, G or B band (Module 8) |
| Planarisation / passivation | Flat optical surface |
| Metal interconnect layers | Row-select, reset, column lines (opaque!) |
| Photodiode in silicon | Converts photons to electrons |

**Fill factor** is the light-sensitive fraction of the pixel area. Transistors and metal lines in a CMOS pixel can reduce it to 30–60 %. **Microlenses** recover most of the loss. **Back-side illuminated (BSI)** sensors (e.g. Sony Pregius S, IMX548) flip the wafer so light enters from the back, with no metal in the path. This raises QE and the acceptance angle.

> [!TROUBLESHOOT]
> **Chief-ray-angle (CRA) mismatch.** Microlenses are often shifted towards the sensor centre to match lenses whose rays arrive obliquely at the corners. A lens with a different exit-pupil position (e.g. a telecentric or very short lens) can cause **colour shading or vignetting** at the corners that is not in the lens itself. Check the sensor's CRA specification against the lens.`,
    },
    {
      id: 'qe',
      title: 'Quantum efficiency',
      body: String.raw`$$\eta(\lambda) = \frac{\mu_e}{\mu_p}$$

where $\mu_p$ is the mean number of photons hitting the pixel during exposure and $\mu_e$ the mean number of collected electrons. The number of photons follows from irradiance $E$ (W/m²), pixel area $A$ and exposure time $t$:

$$\mu_p = \frac{E\,A\,t}{h c/\lambda}$$

QE is a **curve** versus wavelength, peaking around 500–600 nm for typical silicon sensors and falling towards 1100 nm. When choosing illumination wavelength (Module 2), multiply the LED spectrum by the sensor QE curve (and by the CFA response for colour sensors).

> [!MISCONCEPTION]
> "A higher-QE sensor gives brighter images." Brightness in DN also depends on gain. Higher QE gives **more signal electrons for the same light**, which means better SNR at the same exposure, or a shorter exposure at the same SNR.`,
    },
    {
      id: 'ccd',
      title: 'CCD: charge transfer architecture',
      body: String.raw`A **charge-coupled device** stores charge packets under MOS capacitors (gates). Applying **clock phases** to the gates moves the potential wells, and the charge moves with them, like a bucket brigade.

**Readout sequence (interline-transfer CCD, common in industrial cameras):**

1. At the end of exposure, all photodiodes transfer charge simultaneously into shielded **vertical CCD registers** beside each column. This is an inherent global shutter.
2. The vertical registers shift down one row at a time into the **horizontal (serial) register**.
3. The horizontal register shifts charge packets one by one into the **sense node** (floating diffusion) of a **single output amplifier** (or 2–4 taps).
4. The amplifier converts charge to voltage ($V = Q/C_{FD}$). The analog signal leaves the chip; correlated double sampling (CDS), amplification and the ADC are **off-chip** in an analog front end (AFE).

| Property | Consequence |
|---|---|
| One shared amplifier | Excellent uniformity (low fixed-pattern noise) |
| Charge transfer efficiency must be > 0.99999 | Thousands of transfers per pixel |
| Serial readout through one node | Limited speed (tens of MHz pixel clock) |
| High clock voltages, several supply rails | Higher power consumption |
| Smear | Light leaking into vertical registers during readout creates vertical streaks under bright spots |
| Blooming | Overflowing wells spill into neighbours unless anti-blooming drains are present |

> [!PRINCIPLE]
> Sony discontinued its CCD line (announced 2015, last shipments around 2020). Most industrial cameras have moved to CMOS global-shutter sensors (e.g. Pregius). CCD knowledge still matters for understanding legacy systems, smear artefacts and the origins of "global shutter" thinking.`,
    },
    {
      id: 'cmos',
      title: 'CMOS: active-pixel architecture',
      body: String.raw`A **CMOS active-pixel sensor** (APS) places an amplifier **in every pixel**.

**4T pinned-photodiode pixel (rolling shutter):**

| Transistor | Role |
|---|---|
| TX (transfer gate) | Moves charge from photodiode to floating diffusion (FD) |
| RST (reset) | Resets FD to the reset voltage |
| SF (source follower) | Buffers FD voltage onto the column line (in-pixel amplifier) |
| SEL (row select) | Connects this row to the column bus |

**Readout chain:** row decoder selects a row → each column's **column amplifier / CDS circuit** samples reset and signal levels → **column-parallel ADCs** (one per column, or shared) digitise the whole row simultaneously → digital multiplexing and serialisation → **LVDS / SLVS-EC / MIPI** output lanes.

**Global shutter CMOS** adds an **in-pixel storage node** (a memory capacitor or extra diode, often 5T–8T). All pixels transfer charge into storage simultaneously; rows are then read out sequentially from storage while the next exposure begins. The storage node must be shielded from light. Its leakage is specified as **parasitic light sensitivity (PLS)** or shutter efficiency.

| Feature | CCD | CMOS |
|---|---|---|
| Charge → voltage | One (few) output node(s) | Every pixel |
| ADC location | Off-chip AFE | On-chip, usually column-parallel |
| Speed | Limited by serial clock | Very high (parallel columns) |
| Power | High | Low |
| Windowing (ROI) | Limited speed gain | Rows/columns can be skipped, big fps gain |
| Fixed-pattern noise | Very low | Column/pixel FPN, corrected on-chip |
| On-chip features | Few | Timing, ADC, black clamp, HDR, binning, LVDS/MIPI |

> [!MISCONCEPTION]
> "CMOS = rolling shutter, CCD = global shutter." Both shutter types exist in CMOS. Industrial global-shutter CMOS (Sony Pregius, onsemi Python, Gpixel GMAX) is now the norm for moving-object inspection.`,
    },
    {
      id: 'analog-chain',
      title: 'Charge-to-voltage conversion and the analog signal chain',
      body: String.raw`**Conversion gain.** The floating diffusion has a tiny capacitance $C_{FD}$ (≈ 1–5 fF):

$$\Delta V = \frac{n_e\,q}{C_{FD}}, \qquad CG = \frac{q}{C_{FD}} \approx \frac{1.602 \times 10^{-19}}{2 \times 10^{-15}} = 80\ \text{µV/e}^-$$

**Correlated double sampling (CDS).** The column circuit samples the FD **after reset** ($V_{rst}$) and **after charge transfer** ($V_{sig}$). It outputs $V_{rst} - V_{sig}$. This cancels kTC reset noise and transistor offset (both samples share them) and suppresses low-frequency (1/f) noise.

**Analog gain.** A programmable-gain amplifier (PGA) before the ADC multiplies the voltage swing. Increasing analog gain:

- maps fewer electrons to the full ADC range, so the image brightens at the same exposure;
- **reduces the effective full well** (saturation at fewer electrons), hence lower dynamic range;
- improves SNR **only** where ADC quantisation or downstream noise dominates (very dark scenes); it does not add photons.

**Black level (offset).** A small positive offset is added so that negative noise excursions are not clipped at zero. Optically black (masked) pixels at the sensor edge are used to clamp this level.

The amplified, offset-corrected voltage goes to the ADC (Module 7). The camera's **overall system gain** $K$ (DN per electron) combines conversion gain, PGA gain and ADC scaling.

$$\mu_y = K\,(\mu_e + \mu_d) + \text{offset}$$`,
    },
    {
      id: 'noise',
      title: 'Noise sources: shot, read, dark, quantisation, FPN',
      body: String.raw`| Noise | Origin | Scales with | Mitigation |
|---|---|---|---|
| **Photon shot noise** | Poisson statistics of photon arrival | $\sqrt{\mu_e}$ | More light, larger pixels, binning |
| **Read (temporal dark) noise** $\sigma_d$ | Amplifier thermal/1/f noise, residual reset noise | Constant per read | CDS, low-noise design |
| **Dark current shot noise** | Thermally generated electrons $\mu_I\,t$ | $\sqrt{\mu_I t}$; dark current roughly doubles every 6–9 °C | Cooling, short exposure |
| **Quantisation noise** | ADC step $\Delta$ | $\Delta/\sqrt{12}$ in DN | Adequate bit depth |
| **DSNU / PRNU (FPN)** | Pixel-to-pixel offset / gain variation | Fixed pattern; PRNU ∝ signal | Flat-field / dark-frame correction |

**EMVA 1288 linear model** (temporal noise, in electrons):

$$\sigma_y^2 = K^2\left(\sigma_d^2 + \mu_e\right) + \sigma_q^2, \qquad \sigma_q^2 = \frac{1}{12}\ \text{DN}^2$$

The term $K^2 \mu_e$ is the shot noise (variance equals mean for Poisson). This **photon transfer curve** relation lets you **measure** $K$ from flat-field images: the slope of variance vs mean (dark-subtracted) equals $K$.`,
    },
    {
      id: 'snr-dr',
      title: 'Signal-to-noise ratio and dynamic range',
      body: String.raw`**SNR** (EMVA 1288 form, ignoring spatial non-uniformity):

$$SNR = \frac{\eta\,\mu_p}{\sqrt{\sigma_d^2 + \sigma_q^2/K^2 + \eta\,\mu_p}}$$

- Low light: SNR ≈ $\eta\mu_p/\sigma_d$ (read-noise limited, rises linearly).
- High light: SNR ≈ $\sqrt{\eta\mu_p}$ (shot-noise limited, rises with square root).
- **Maximum SNR** $= \sqrt{\mu_{e,sat}}$: for 9 700 e⁻, SNRmax ≈ 98.5 ≈ 39.9 dB, matching the Baumer report.

**Dynamic range:**

$$DR = \frac{\mu_{e,sat}}{\sigma_d} \quad \Rightarrow \quad DR_{dB} = 20\log_{10} DR, \qquad DR_{bits} = \log_2 DR$$

> [!CALCULATED]
> IMX548 (VCXU.2-57C, EMVA report): $DR = 9690 / 2.57 \approx 3770$ by this simple ratio. The report states 3011 (69.6 dB, 11.6 bits) because EMVA uses the **absolute sensitivity threshold** (≈3.2 e⁻, the signal where SNR = 1) as the denominator, not the bare dark noise. Always read which definition a datasheet uses.

> [!PRINCIPLE]
> A 12-bit ADC (4096 levels) is a sensible match for ~11.6 bits of dynamic range. More ADC bits on the same sensor would mostly digitise noise.`,
    },
    {
      id: 'shutter',
      title: 'Global vs rolling shutter, exposure and integration time',
      body: String.raw`**Integration time** (exposure) is the interval between photodiode reset and charge transfer. Industrial cameras set it in µs via the GenICam \`ExposureTime\` feature.

**Rolling shutter:** each row starts and ends integration slightly later than the previous one, offset by the **line time** $t_{line}$. The total skew from top to bottom is $N_y \cdot t_{line}$ (often 10–30 ms). Moving objects appear **sheared**, rotating propellers bend, and flash/strobe illumination shorter than the skew lights only a **band** of rows.

**Global shutter:** all pixels start and stop integration simultaneously. Motion causes only blur (proportional to exposure time), not geometric distortion. This is essential for conveyors, robots and strobe synchronisation.

| | Global shutter | Rolling shutter |
|---|---|---|
| Pixel complexity | Extra storage node | Simpler, smaller pixels possible |
| Read noise / DR | Historically worse, now close | Often slightly better |
| Motion artefact | Blur only | Shear / wobble + blur |
| Strobe | Flash any time inside exposure | Flash must span the "all rows open" window (global-reset modes) |

**Motion blur** (either shutter): $b_{px} = \dfrac{v\,t_{exp}}{s}$ where $v$ is object speed and $s$ is the object-side pixel scale. Keep $b_{px} < 0.5$–1 px for measurement.

> [!TROUBLESHOOT]
> Straight edges look slanted only when parts are moving? Check that the sensor is really global shutter and is not configured in a rolling or "global-reset release" mode. Also check that the strobe pulse overlaps the exposure of all rows.`,
    },
    {
      id: 'readout-binning',
      title: 'Charge transfer, readout timing and binning',
      body: String.raw`**Frame time** is the larger of the exposure-limited and readout-limited times. With overlapped exposure (global shutter + storage node), the camera can expose frame *n+1* while reading frame *n*:

$$t_{frame} \approx \max(t_{exp},\; t_{readout}), \qquad t_{readout} \approx N_y\,t_{line}$$

Reducing the number of rows read (vertical **ROI**) shortens $t_{readout}$ and raises fps on CMOS. Reducing columns usually does not, because columns are read in parallel.

**Binning** combines neighbouring pixels:

- **CCD charge binning** sums charge before the amplifier, so read noise is added once: SNR gains up to ×2 for 2×2 in low light.
- **CMOS binning** is usually digital (or in the voltage domain) after readout. Read noise is added per pixel, so the SNR gain is ≈ $\sqrt{4} = 2$ in the shot-noise regime but smaller at low light. Some sensors (e.g. Pregius S) support FD charge-domain binning.`,
    },
    {
      id: 'interaction',
      title: 'Inputs, outputs and the next component',
      body: String.raw`| Stage | Input | Output | Next |
|---|---|---|---|
| Microlens + CFA | Irradiance (W/m²), spectrum | Filtered photon flux per pixel | Photodiode |
| Photodiode | Photons | Electrons in potential well | Transfer gate / CCD register |
| Floating diffusion + SF | Charge (e⁻) | Voltage (µV/e⁻ × n) | CDS / PGA |
| PGA + offset | Voltage | Scaled voltage | ADC |
| ADC (on-chip in CMOS) | Voltage | Digital code (DN) | Sensor digital interface (LVDS/SLVS-EC/MIPI) → FPGA/ISP (Module 17) |

**Engineering parameters to compare when selecting a sensor:** shutter type, pixel pitch, resolution, QE at your wavelength, saturation capacity, temporal dark noise, dynamic range, dark current at operating temperature, max fps at needed ROI, interface lanes, PLS (global shutter), CRA.

> [!TROUBLESHOOT]
> **Layered debugging for "noisy images".**
> 1. Grab a dark frame (cap on). High mean? Check black level/offset. High spatial pattern? DSNU or hot pixels. High temporal std? Read noise or gain too high.
> 2. Grab flat-field frames at several exposures. Plot variance vs mean to measure $K$ and confirm shot-noise behaviour.
> 3. Compare with the EMVA report. A large deviation points to configuration (gain, bit depth, digital gain) or thermal issues.`,
    },
  ],
  keyFormulas: [
    { label: 'Photon energy / cut-off', tex: String.raw`E = \frac{hc}{\lambda},\quad \lambda_c = \frac{hc}{E_g}` },
    { label: 'Quantum efficiency', tex: String.raw`\eta = \mu_e / \mu_p` },
    { label: 'Conversion gain', tex: String.raw`CG = q / C_{FD}` },
    { label: 'SNR (EMVA)', tex: String.raw`SNR = \frac{\eta\mu_p}{\sqrt{\sigma_d^2 + \sigma_q^2/K^2 + \eta\mu_p}}` },
    { label: 'Dynamic range', tex: String.raw`DR_{dB} = 20\log_{10}\frac{\mu_{e,sat}}{\sigma_{d}}` },
    { label: 'Photon transfer', tex: String.raw`\sigma_y^2 = K^2\sigma_d^2 + \sigma_q^2 + K(\mu_y - \mu_{y,dark})` },
    { label: 'Motion blur', tex: String.raw`b_{px} = v\,t_{exp}/s` },
  ],
  workedExamples: [
    {
      title: 'Photons to electrons to DN',
      problem: String.raw`A 2.74 µm pixel receives 20 000 photons at 533 nm during exposure. QE = 53.3 %, full well = 9 690 e⁻, read noise 2.57 e⁻, K = 0.404 DN/e⁻. Find electrons, DN above offset, and SNR.`,
      solution: String.raw`1. $\mu_e = 0.533 \times 20\,000 = 10\,660$ e⁻. That exceeds the 9 690 e⁻ full well, so the pixel **saturates**.
2. Reduce to 10 000 photons: $\mu_e = 5\,330$ e⁻.
3. DN above offset: $0.404 \times 5\,330 = 2\,153$ DN (of 4095).
4. SNR $= 5330/\sqrt{2.57^2 + 5330} = 5330/\sqrt{6.6 + 5330} = 5330/73.05 = 72.96$ → 37.3 dB (shot-noise limited).`,
    },
    {
      title: 'Rolling shutter skew',
      problem: String.raw`A rolling-shutter sensor with 2048 rows has a line time of 10 µs. A part moves at 500 mm/s. How far does it move between the exposure of the top row and the bottom row?`,
      solution: String.raw`1. Skew $= 2048 \times 10$ µs $= 20.48$ ms.
2. Displacement $= 500 \times 0.02048 = 10.24$ mm. A vertical edge becomes visibly slanted by about 10 mm over the image height.`,
    },
    {
      title: 'Dark current at temperature',
      problem: String.raw`A sensor has dark current 1 e⁻/s at 25 °C, doubling every 7 °C. What dark signal accumulates in 100 ms at 60 °C?`,
      solution: String.raw`1. Doublings: $(60-25)/7 = 5$, so the factor is $2^5 = 32$, giving 32 e⁻/s.
2. In 0.1 s: 3.2 e⁻; dark shot noise $\sqrt{3.2} = 1.79$ e⁻. This is comparable to the read noise, so it matters for low-light imaging.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why can silicon not detect light beyond ~1100 nm?', a: 'Photon energy falls below the 1.12 eV bandgap, so no electron–hole pair is created.' },
    { q: 'Where is charge converted to voltage in CCD vs CMOS?', a: 'CCD: in one (or a few) output amplifiers after shifting charge across the chip. CMOS: in each pixel at the floating diffusion with an in-pixel source follower.' },
    { q: 'What does CDS remove?', a: 'kTC reset noise, pixel offset and low-frequency noise, by subtracting the reset sample from the signal sample.' },
    { q: 'Why does increasing analog gain reduce dynamic range?', a: 'The ADC full scale is reached at fewer electrons, so effective saturation drops while read noise (in e⁻) stays roughly constant.' },
    { q: 'What is the maximum SNR of a pixel with 10 000 e⁻ full well?', a: '√10000 = 100 (40 dB), shot-noise limited.' },
    { q: 'Why is NIR crosstalk worse than blue crosstalk?', a: 'NIR is absorbed deep in the silicon; carriers generated there diffuse laterally into neighbouring pixels before collection.' },
    { q: 'How does a global-shutter CMOS pixel differ from a rolling-shutter 4T pixel?', a: 'It has an additional shielded storage node so all pixels can end exposure simultaneously and be read out later.' },
  ],
  exercises: [
    {
      title: 'Build a photon transfer curve',
      task: 'Using the Sensor simulator (or a real camera with a uniform light source), record mean and variance of a dark-subtracted flat region at 8 exposure times. Plot variance (DN²) against mean (DN) and fit a line. Report K (slope) and read noise in electrons.',
      hint: String.raw`Variance $= K\,\mu + K^2\sigma_d^2 + 1/12$. Use two frames and take half the variance of their difference to cancel FPN.`,
    },
  ],
  quiz: [
    { q: 'Silicon cut-off wavelength is about:', options: ['700 nm', '900 nm', '1100 nm', '1550 nm'], answer: 2, explanation: 'λ = 1240/1.12 ≈ 1107 nm.' },
    { q: 'Photon shot noise standard deviation for 4 900 e⁻ signal:', options: ['49 e⁻', '70 e⁻', '4 900 e⁻', '2 450 e⁻'], answer: 1, explanation: '√4900 = 70.' },
    { q: 'In a CCD the ADC is usually:', options: ['In every pixel', 'In every column', 'Off-chip in the analog front end', 'In the host PC'], answer: 2, explanation: 'CCDs output an analog voltage; CDS and ADC are in an external AFE.' },
    { q: 'Which shutter type causes slanted vertical edges on moving objects?', options: ['Global', 'Rolling', 'Both', 'Neither'], answer: 1, explanation: 'Rows are exposed at different times.' },
    { q: 'Conversion gain with C_FD = 1.6 fF:', options: ['10 µV/e⁻', '100 µV/e⁻', '1 mV/e⁻', '16 µV/e⁻'], answer: 1, explanation: '1.602e-19 / 1.6e-15 ≈ 100 µV/e⁻.' },
    { q: 'EMVA 1288 is:', options: ['A pixel format', 'A sensor/camera characterisation standard', 'An interface standard', 'A lens mount'], answer: 1, explanation: 'European Machine Vision Association standard for measuring and presenting camera performance.' },
    { q: 'Reducing image width (columns) in a CMOS ROI typically:', options: ['Greatly increases fps', 'Has little effect on fps', 'Reduces exposure', 'Increases noise'], answer: 1, explanation: 'Columns are read in parallel; rows dominate readout time (bandwidth may still benefit).' },
    { q: 'Which noise is reduced by flat-field correction?', options: ['Shot noise', 'Read noise', 'PRNU', 'Quantisation noise'], answer: 2, explanation: 'PRNU is a fixed pattern and can be calibrated out.' },
  ],
  flashcards: [
    { front: 'Quantum efficiency', back: 'Collected electrons / incident photons, wavelength dependent' },
    { front: 'Full-well capacity', back: 'Maximum charge a pixel can store before saturation (e⁻)' },
    { front: 'Shot noise', back: 'σ = √N electrons (Poisson)' },
    { front: 'Read noise', back: 'Temporal noise of the readout chain, in e⁻ rms, independent of signal' },
    { front: 'CDS', back: 'Correlated double sampling: subtract reset level from signal level' },
    { front: '4T pixel transistors', back: 'Transfer, reset, source follower, row select' },
    { front: 'Max SNR', back: '√(full well)' },
    { front: 'Dynamic range', back: 'Saturation / noise floor; 20·log10 in dB' },
    { front: 'Smear (CCD)', back: 'Vertical streak from light entering vertical registers during readout' },
    { front: 'PLS', back: 'Parasitic light sensitivity of a global-shutter storage node' },
  ],
  glossary: [
    { term: 'Photodiode', definition: 'Reverse-biased pn junction that collects photo-generated electrons.' },
    { term: 'Pinned photodiode', definition: 'Photodiode with a p+ surface layer enabling low dark current and complete charge transfer.' },
    { term: 'Floating diffusion', definition: 'Small capacitance node where collected charge is converted to voltage.' },
    { term: 'Conversion gain', definition: 'Voltage change per electron at the sense node (µV/e⁻).' },
    { term: 'System gain K', definition: 'Overall camera gain in DN per electron (EMVA 1288).' },
    { term: 'Dark current', definition: 'Thermally generated charge accumulating without light (e⁻/s).' },
    { term: 'DSNU', definition: 'Dark signal non-uniformity: pixel-to-pixel offset variation.' },
    { term: 'PRNU', definition: 'Photo response non-uniformity: pixel-to-pixel gain variation.' },
    { term: 'Blooming', definition: 'Charge overflowing a saturated pixel into neighbours.' },
    { term: 'BSI', definition: 'Back-side illumination: light enters through the thinned substrate, avoiding metal layers.' },
    { term: 'Line time', definition: 'Time to read one sensor row; sets rolling-shutter skew and readout time.' },
    { term: 'Absolute sensitivity threshold', definition: 'Signal level where SNR = 1 (EMVA 1288).' },
  ],
  references: [
    { title: 'EMVA 1288 Standard — Standard for Characterization of Image Sensors and Cameras', url: 'https://www.emva.org/standards-technology/emva-1288/', kind: 'standard' },
    { title: 'Baumer VCXU.2-57C EMVA 1288 report', url: 'https://media.baumer.com/EMVA_VCXU.2-57C_CID014003_External.pdf', kind: 'datasheet' },
    { title: 'Sony Semiconductor Solutions — Industrial image sensors (Pregius / Pregius S)', url: 'https://www.sony-semicon.com/en/products/is/industry/gs.html', kind: 'datasheet' },
    { title: 'J. Janesick, "Photon Transfer" (SPIE Press, 2007)', url: 'https://doi.org/10.1117/3.725073', kind: 'reference' },
    { title: 'E. R. Fossum & D. B. Hondongwa, "A Review of the Pinned Photodiode for CCD and CMOS Image Sensors", IEEE JEDS 2014', url: 'https://doi.org/10.1109/JEDS.2014.2306412', kind: 'article' },
    { title: 'Teledyne Vision Solutions — CCD vs CMOS', url: 'https://www.teledynevisionsolutions.com/learn/learning-center/imaging-fundamentals/ccd-vs-cmos/', kind: 'reference' },
  ],
};

export default chapter;
