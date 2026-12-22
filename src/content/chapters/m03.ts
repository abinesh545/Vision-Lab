import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm03',
  module: 3,
  title: 'Lens Optics and Internal Working Mechanism',
  description: 'From refraction to MTF: how a lens forms a real image on the sensor, what limits sharpness, and how focus and iris work inside.',
  domain: 'Optics',
  difficulty: 'Intermediate',
  readingMinutes: 60,
  prerequisites: ['m01'],
  related: ['m04', 'm05', 'm06', 'm20'],
  calculators: ['focal-length', 'fov', 'working-distance', 'magnification', 'spatial-sampling'],
  simulators: ['optical-bench'],
  summary: String.raw`A lens maps each point of the object to a point on the sensor by **refraction**. The thin-lens equation $\frac{1}{f} = \frac{1}{d_o} + \frac{1}{d_i}$ relates focal length, object distance and image distance; magnification $m = d_i/d_o$ relates object size to image size. The **aperture** (f-number $N = f/D$) trades light and depth of field against diffraction. Real lenses are thick, multi-element systems described by **principal planes**, and they suffer distortion, aberrations, vignetting and finite contrast at fine detail (MTF). **Telecentric** lenses keep magnification constant with distance, which is critical for gauging. Use the Optical Bench simulator alongside this chapter.`,
  sections: [
    {
      id: 'refraction-lenses',
      title: 'Refraction and convex/concave lenses',
      body: String.raw`A lens is a piece of glass whose curved surfaces refract light by different amounts across its aperture (Snell's law at each surface, Module 1).

- **Convex (converging, positive)**: thicker in the centre; parallel rays converge to a real focal point.
- **Concave (diverging, negative)**: thinner in the centre; parallel rays diverge as if from a virtual focal point.

The lensmaker's equation (thin lens in air):

$$\frac{1}{f} = (n-1)\left(\frac{1}{R_1} - \frac{1}{R_2}\right)$$

Machine-vision lenses combine 5–12 positive and negative elements, different glass types and aspheres so that the aberrations of one element cancel those of others.

> [!PRINCIPLE]
> Every element is a refracting surface pair; the design job is to make *all* rays from one object point meet at *one* image point, for all field positions, wavelengths and focus distances in the specification.`,
    },
    {
      id: 'optical-axis-centre',
      title: 'Optical axis, optical centre and principal planes',
      body: String.raw`- **Optical axis**: the line of rotational symmetry through the centres of curvature of all surfaces.
- **Optical centre** (thin lens): a ray through it passes undeviated — the basis of the pinhole camera model used in calibration (Module 24).
- **Principal planes** $H$ and $H'$ (thick lens): the equivalent planes from which object and image distances are measured. Rays behave as if refracted once at $H$ (object side) and leave from $H'$ (image side) at the same height.
- **Nodal points**: in air they coincide with principal points; a ray aimed at the front nodal point leaves the rear nodal point parallel to itself.
- **Entrance pupil**: the image of the aperture stop seen from the object side; the projection centre of the camera model. Its position matters for parallax-free panoramas and for 3D calibration.

> [!MODEL]
> The thin-lens model collapses H and H' into one plane. It is accurate for understanding and for first-order design, but real distances (e.g. "working distance" from the lens front) differ from $d_o$ by the offset of the front principal plane from the mechanical front of the lens — often several millimetres to tens of millimetres.`,
    },
    {
      id: 'focal-points-planes',
      title: 'Focal point, focal plane, image plane and sensor plane',
      body: String.raw`| Term | Definition |
|---|---|
| Rear focal point $F'$ | Where rays parallel to the axis converge |
| Focal length $f$ | Distance from rear principal plane $H'$ to $F'$ |
| Focal plane | Plane through $F'$ perpendicular to the axis; images of infinitely distant objects form here |
| Image plane (conjugate plane) | Where the image of an object at finite distance $d_o$ forms: at $d_i > f$ |
| Sensor plane | Where the physical sensor actually sits |

**Sharp focus** means sensor plane = image plane. For a finite object distance, the image plane lies **behind** the focal plane, which is why focusing on closer objects requires moving the lens away from the sensor (extension).`,
    },
    {
      id: 'image-formation',
      title: 'Real and inverted image formation (thin-lens model)',
      body: String.raw`Three principal rays locate an image (see the Optical Bench simulator):
1. A ray parallel to the axis refracts through the rear focal point.
2. A ray through the optical centre goes straight.
3. A ray through the front focal point emerges parallel to the axis.

They meet at the image point. For a converging lens and an object outside $f$, the image is **real** (light actually converges there) and **inverted**.

$$\frac{1}{f} = \frac{1}{d_o} + \frac{1}{d_i},\qquad m = \frac{h_i}{h_o} = -\frac{d_i}{d_o}$$

The minus sign denotes inversion; engineers often quote $|m|$. Newton's form, using distances from focal points ($x_o = d_o - f$, $x_i = d_i - f$): $x_o\,x_i = f^2$, and $m = f/x_o$.

> [!PRINCIPLE]
> The camera's readout and the SDK flip the inverted image back (or the sensor is simply mounted "upside down" relative to the scene). In calibration, this inversion is absorbed into the coordinate conventions of the pinhole model.

**Input/Output:** input is the light field from object points; output is an irradiance distribution on the sensor — a scaled, inverted, blurred and distorted copy of the object's radiance.`,
    },
    {
      id: 'thick-lens',
      title: 'Thin-lens vs thick-lens models',
      body: String.raw`| Aspect | Thin lens | Thick lens / real lens |
|---|---|---|
| Principal planes | One plane | $H$ and $H'$, separated, can even be crossed |
| Distances | From the lens centre | From $H$ (object) and $H'$ (image) |
| Aberrations | None | Present |
| Use | Concept, quick FOV/WD estimates | Precise WD, design, calibration |

For a lens of focal length 12 mm focused at 100 mm, the thin-lens image distance is 13.64 mm. The real lens's mechanical length, the position of $H'$ and the C-mount flange distance (17.526 mm) together determine where the sensor sits — this is why a 12 mm lens is physically much longer than 12 mm.

> [!MISCONCEPTION]
> "Focal length is the distance from the lens to the sensor." Only for a thin lens focused at infinity. In real lenses, focal length is measured from the rear principal plane, which may be inside, in front of, or behind the glass.`,
    },
    {
      id: 'focus-mechanism',
      title: 'Focal length, focus mechanism and internal movement',
      body: String.raw`**Focal length** sets the angle of view for a given sensor: $\text{AOV} = 2\arctan\!\left(\frac{s}{2f}\right)$ (at infinity focus).

**Focusing** changes the image distance. Mechanisms:
- **Unit focusing:** the whole optical group moves forward on a helicoid thread. Simple; common in C-mount machine vision lenses. Focal length is unchanged; magnification and FOV change slightly (**focus breathing**).
- **Front-group focusing:** only the front elements move.
- **Internal/floating focusing:** inner groups move, possibly at different rates; corrects aberrations at close distances.
- **Liquid lenses:** voltage changes the curvature of an electrowetting or membrane lens in milliseconds — enables autofocus without moving parts; useful for variable heights.

**Locking screws:** industrial lenses have set screws on focus and iris rings. Vibration that moves focus is a frequent root cause of gradual measurement drift.

> [!TROUBLESHOOT]
> If calibration was performed and later the focus ring is touched, the magnification changes: recalibrate. Lock both rings after setup and mark them with paint.`,
    },
    {
      id: 'aperture-fnumber',
      title: 'Aperture, iris diaphragm and F-number',
      body: String.raw`The **iris diaphragm** is a set of thin overlapping blades that form a roughly circular opening, the **aperture stop**. Rotating the iris ring moves a cam ring that swings all blades together.

$$N = \frac{f}{D_{EP}}$$

where $D_{EP}$ is the entrance-pupil diameter. "1:1.8" on a lens means the largest aperture is $f/1.8$. Standard full stops: 1.4, 2, 2.8, 4, 5.6, 8, 11, 16 — each step halves the light ($\propto 1/N^2$).

**Working (effective) f-number** at finite distance: $N_w \approx N(1 + |m|)$ (assuming pupil magnification ≈ 1). It governs image-side light cone and diffraction at close range.

| Effect of stopping down (larger $N$) | Direction |
|---|---|
| Light on sensor | ↓ by $1/N^2$ |
| Depth of field | ↑ roughly ∝ N |
| Aberrations (spherical, coma) | ↓ |
| Diffraction blur | ↑ ∝ N |
| Vignetting | ↓ |`,
    },
    {
      id: 'coc-dof',
      title: 'Circle of confusion, depth of field and depth of focus',
      body: String.raw`An object point not on the focused plane forms a blur disk on the sensor, the **circle of confusion**. If its diameter is below an acceptable limit $c$, the point is "in focus".

In machine vision $c$ is commonly chosen as 1–2 pixels (e.g. $c = 2p$).

**Depth of field (object side)** — close-up approximation:

$$\text{DOF} \approx \frac{2\,N\,c\,(1+m)}{m^2}$$

**Depth of focus (image side):** $\;t \approx 2\,N_w\,c$ — how far the sensor may be from the ideal image plane.

> [!MODEL]
> These are geometric approximations valid when DOF ≪ object distance; they ignore diffraction, which also enlarges the spot. Near the diffraction limit, DOF should be evaluated with MTF data or experimentally.

> [!MISCONCEPTION]
> "Just stop down for more DOF." Beyond a certain $N$ the Airy disk exceeds the pixel size and *everything* becomes soft. There is an optimum aperture.`,
    },
    {
      id: 'focus-breathing',
      title: 'Focus breathing and entrance pupil',
      body: String.raw`When focusing closer with unit focusing, the lens moves away from the sensor, so $d_i$ and magnification increase: the field of view **shrinks** slightly. This "breathing" means **any change of focus invalidates spatial calibration**.

The entrance pupil location also defines the camera's projection centre. For a standard (entocentric) lens, objects closer to the pupil appear bigger — perspective. This is why non-telecentric lenses produce height-dependent size errors.`,
    },
    {
      id: 'diffraction',
      title: 'Diffraction limit',
      body: String.raw`Because light is a wave, a circular aperture images a point as an **Airy pattern**. The diameter to the first dark ring:

$$d_{\text{Airy}} = 2.44\,\lambda\,N_w$$

The incoherent diffraction-limited MTF cutoff frequency:

$$\nu_c = \frac{1}{\lambda\,N_w}\;\text{(cycles/mm when }\lambda\text{ in mm)}$$

| $N$ | Airy diameter (550 nm, infinity focus) |
|---|---|
| 1.8 | 2.42 µm |
| 2.8 | 3.76 µm |
| 4 | 5.37 µm |
| 8 | 10.7 µm |
| 16 | 21.5 µm |

Compare with pixel pitch: a 3.45 µm pixel sensor is visibly diffraction-limited from about $N \approx 4$–5.6 on.

> [!PRINCIPLE]
> Shorter wavelengths diffract less. Blue light (≈450 nm) gives ~18 % smaller Airy disks than green (550 nm) — one reason blue backlights are used for fine gauging.`,
    },
    {
      id: 'magnification',
      title: 'Optical magnification (PMAG)',
      body: String.raw`**Primary magnification** $m = \frac{\text{sensor size}}{\text{FOV}}$ — the ratio of image size to object size.

- $m = 0.1$: a 10 mm object covers 1 mm on the sensor.
- With sensor width $W_s$ and FOV width $W_o$: $m = W_s/W_o$.
- Object-space pixel size $= p/m$.

From the thin lens: $m = \frac{f}{d_o - f}$ ⇒ $d_o = f\left(1 + \frac{1}{m}\right)$. These are the basis of the focal-length, FOV and working-distance calculators.`,
    },
    {
      id: 'distortion',
      title: 'Lens distortion',
      body: String.raw`Distortion is a **position error** — points are imaged sharply but at the wrong location; it does not blur.

- **Barrel** (negative): magnification decreases with field height; common in short focal lengths.
- **Pincushion** (positive): magnification increases with field height.
- **Moustache/complex:** mixture.

Specified as percentage: $D = \frac{r_{\text{actual}} - r_{\text{ideal}}}{r_{\text{ideal}}}\times100\%$ (optical distortion), or as "TV distortion" (edge-line bowing) — different definitions give different numbers.

Brown–Conrady radial/tangential model used by OpenCV:

$$x_d = x(1 + k_1r^2 + k_2r^4 + k_3r^6) + 2p_1xy + p_2(r^2 + 2x^2)$$

> [!TROUBLESHOOT]
> A lens with 0.5 % distortion on a 2448 × 2048 image displaces points by ≈ 6 px at the edge midpoints and ≈ 8 px in the corners. For measurement you **must** calibrate and undistort (Module 24) or use a low-distortion/telecentric lens.`,
    },
    {
      id: 'aberrations',
      title: 'Chromatic and spherical aberration, vignetting',
      body: String.raw`**Chromatic aberration** (dispersion, $n(\lambda)$):
- *Axial/longitudinal*: different wavelengths focus at different distances → colour fringes and focus shift when changing LED colour.
- *Lateral/transverse*: magnification depends on wavelength → colour fringes increasing toward the corners; edge positions differ per colour channel.
Corrected with achromatic doublets (crown + flint glass) and low-dispersion (ED) glass. **Monochromatic illumination eliminates chromatic effects entirely**.

**Spherical aberration:** marginal rays focus closer than paraxial rays with spherical surfaces → haze, reduced contrast wide open. Reduced by stopping down and aspheric surfaces.

Others: **coma** (comet-shaped off-axis points), **astigmatism** and **field curvature** (best focus is curved, so corners and centre focus at different distances).

**Vignetting:** brightness fall-off toward the image corners.
- *Natural*: $\cos^4\theta$ law.
- *Mechanical*: barrel/hood clipping at wide apertures.
- *Pixel/sensor*: microlens acceptance angles (chief ray angle mismatch).
Reduce by stopping down, using a lens designed for a larger format than the sensor, or flat-field correction (Module 9).`,
    },
    {
      id: 'mtf',
      title: 'MTF, spatial frequency and resolution in lp/mm',
      body: String.raw`**Spatial frequency** = number of line pairs (one dark + one bright line) per millimetre on the sensor, lp/mm.

**MTF** (Modulation Transfer Function) = ratio of image contrast to object contrast as a function of spatial frequency: $\text{MTF}(\nu) = C_{\text{image}}(\nu)/C_{\text{object}}(\nu)$. It falls from 1 at low frequency to 0 at the cutoff.

**Sensor Nyquist frequency:** $\nu_{Ny} = \frac{1}{2p}$. For $p = 3.45$ µm: $\nu_{Ny} = 1/(2\times0.00345) = 144.9$ lp/mm.

A useful matching rule: the lens should retain meaningful contrast (often quoted as MTF ≥ 20–30 %) at the sensor's Nyquist frequency, across the field, at the working f-number.

> [!MISCONCEPTION]
> "A 5 MP lens is sharp on any 5 MP camera." MP ratings are marketing shorthand, usually derived from a minimum pixel size; the actual requirement is MTF at $1/(2p)$ for your pixel pitch, field position, aperture and working distance (Module 4).

The *system* MTF is approximately the product: $\text{MTF}_{sys} = \text{MTF}_{lens}\cdot\text{MTF}_{pixel}\cdot\text{MTF}_{motion}\cdots$.`,
    },
    {
      id: 'telecentric',
      title: 'Telecentric lenses',
      body: String.raw`An **object-space telecentric** lens places the aperture stop at the rear focal point of the front group, so the entrance pupil is at infinity: the chief rays are parallel to the optical axis in object space.

**Consequences:**
- Magnification is **constant over the telecentric depth** — a part 1 mm closer is not imaged larger.
- No perspective: cylinders and holes are seen "straight down", side walls are invisible.
- Front element must be **larger than the FOV** (expensive, heavy for big FOVs).
- Usually fixed magnification and working distance; limited NA → depth vs resolution trade-off.

**Bi-telecentric** lenses are telecentric in both object and image space: also insensitive to small sensor-position changes and uniform illumination across the sensor.

Telecentricity is specified as an angle (e.g. < 0.1°). Residual magnification error over $\Delta z$: $\Delta x \approx \Delta z\tan\theta$.

| | Entocentric (standard) | Telecentric |
|---|---|---|
| Magnification vs distance | Changes | Constant |
| FOV size | Any, cheap | ≤ front lens diameter |
| Ideal for | General inspection | Precision gauging, backlit dimensions |`,
    },
    {
      id: 'lens-troubleshooting',
      title: 'Engineering checklist and troubleshooting',
      body: String.raw`| Symptom | Likely optical cause | Check |
|---|---|---|
| Centre sharp, corners soft | Field curvature, sensor tilt, lens too small for sensor | Image a flat target; check image circle vs sensor diagonal |
| Soft everywhere at f/11+ | Diffraction | Compare Airy diameter with pixel size |
| Colour fringes at edges | Lateral chromatic aberration | Use monochromatic light |
| Dimensions vary with part height | Entocentric perspective | Telecentric lens or height-compensated calibration |
| Dark corners | Vignetting / image circle too small | Stop down, larger format lens |
| Measurement drift over days | Focus/iris ring moved, thermal expansion | Lock screws, temperature-stable mount |
| Ghost spots | Internal reflections | Lens hood, better coatings, adjust light angle |`,
    },
  ],
  keyFormulas: [
    { label: 'Thin-lens equation', tex: String.raw`\frac{1}{f} = \frac{1}{d_o} + \frac{1}{d_i}` },
    { label: 'Magnification', tex: String.raw`|m| = \frac{d_i}{d_o} = \frac{f}{d_o - f} = \frac{W_{\text{sensor}}}{W_{\text{FOV}}}` },
    { label: 'F-number', tex: String.raw`N = \frac{f}{D_{EP}},\quad N_w \approx N(1+|m|)` },
    { label: 'Angle of view', tex: String.raw`\text{AOV} = 2\arctan\left(\frac{s}{2f}\right)` },
    { label: 'Depth of field (close-up)', tex: String.raw`\text{DOF} \approx \frac{2Nc(1+m)}{m^2}` },
    { label: 'Airy disk diameter', tex: String.raw`d = 2.44\,\lambda\,N_w` },
    { label: 'Sensor Nyquist frequency', tex: String.raw`\nu_{Ny} = \frac{1}{2p}` },
    { label: 'Diffraction cutoff', tex: String.raw`\nu_c = \frac{1}{\lambda N_w}` },
  ],
  workedExamples: [
    {
      title: 'Image distance, magnification and FOV for a 12 mm lens at 100 mm',
      problem: String.raw`Thin lens $f = 12$ mm, object distance $d_o = 100$ mm (from principal plane). Sensor 2/3" nominal 8.8 × 6.6 mm. Find $d_i$, $m$ and FOV.`,
      solution: String.raw`1. $1/d_i = 1/12 - 1/100 = 0.083333 - 0.010000 = 0.073333$ mm⁻¹ → $d_i = 13.636$ mm.
2. $m = d_i/d_o = 13.636/100 = 0.13636$ (check: $f/(d_o-f) = 12/88 = 0.13636$ ✓).
3. FOV width $= 8.8/0.13636 = 64.53$ mm; height $= 6.6/0.13636 = 48.40$ mm.
4. The lens must be extended by $13.636 - 12 = 1.636$ mm from infinity focus.

> [!MODEL]
> Thin-lens result. With a real lens, $d_o$ is measured from the front principal plane, not the front glass, so the mechanical working distance differs.`,
    },
    {
      title: 'Depth of field at f/4 with 3.45 µm pixels',
      problem: String.raw`Same set-up ($m = 0.13636$). $N = 4$, acceptable circle of confusion $c = 2p = 6.9$ µm.`,
      solution: String.raw`1. $c = 0.0069$ mm, $m^2 = 0.018595$.
2. $\text{DOF} \approx 2\times4\times0.0069\times(1.13636)/0.018595$.
3. Numerator: $0.0552 \times 1.13636 = 0.062727$.
4. DOF $= 0.062727/0.018595 = $ **3.37 mm** (≈ ±1.69 mm).
5. Working f-number $N_w = 4\times1.136 = 4.545$; depth of focus $\approx 2\times4.545\times6.9 = 62.7$ µm.`,
    },
    {
      title: 'Is the system diffraction-limited at f/8?',
      problem: String.raw`$\lambda = 550$ nm, $N = 8$, $m = 0.136$, pixel 3.45 µm.`,
      solution: String.raw`1. $N_w = 8 \times 1.136 = 9.09$.
2. Airy diameter $= 2.44 \times 0.55 \times 9.09 = 12.2$ µm ≈ **3.5 pixels**.
3. Cutoff $\nu_c = 1/(0.00055\times9.09) = 200$ lp/mm vs Nyquist 144.9 lp/mm: MTF at Nyquist is already low (for a perfect lens, diffraction MTF at $\nu/\nu_c = 0.72$ is ≈ 0.17).
4. Conclusion: at f/8 the image is noticeably diffraction-softened; f/4 (Airy 6.1 µm) is a better compromise if DOF allows.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does focusing on a nearer object require moving the lens away from the sensor?', a: 'From 1/f = 1/do + 1/di, smaller do gives larger di; the image plane moves behind the focal plane.' },
    { q: 'What are principal planes and why do they matter?', a: 'Equivalent refraction planes of a thick lens; object/image distances are measured from them, so real working distances differ from thin-lens values.' },
    { q: 'How does stopping down affect DOF and diffraction?', a: 'DOF increases roughly ∝ N, but the Airy disk also grows ∝ N; beyond an optimum aperture, resolution drops.' },
    { q: 'What is the Nyquist frequency of a 2.2 µm pixel sensor?', a: '1/(2×0.0022 mm) = 227 lp/mm.' },
    { q: 'Why does distortion matter for measurement even when the image looks sharp?', a: 'It displaces points; dimensions computed from pixel coordinates are wrong unless corrected by calibration.' },
    { q: 'What makes a lens object-side telecentric?', a: 'Aperture stop at the front group\'s rear focal point → entrance pupil at infinity, chief rays parallel to the axis, constant magnification with distance.' },
    { q: 'What is focus breathing and its consequence for calibration?', a: 'FOV/magnification changes with focus; any focus change invalidates the pixel-to-mm calibration.' },
  ],
  exercises: [
    {
      title: 'Optical bench exploration',
      task: 'In the Optical Bench simulator: set f = 12 mm, object at 100 mm. (1) Find the sensor position for sharp focus. (2) Move the sensor 0.1 mm and record the blur. (3) Change aperture from f/1.8 to f/8 and observe blur change. Compare with the depth-of-focus formula.',
      hint: 'Blur diameter ≈ Δ/N_w for a defocus Δ at the sensor; at f/1.8 (Nw ≈ 2.05), 0.1 mm defocus → ≈ 49 µm blur; at f/8 (Nw ≈ 9.09) → ≈ 11 µm.',
    },
    {
      title: 'Choose a lens for 30 mm FOV',
      task: 'A 2/3" sensor (8.8 mm wide) must image a 30 mm wide FOV at a working distance of about 120 mm. Estimate focal length with the thin-lens model and choose a standard focal length.',
      hint: 'm = 8.8/30 = 0.2933; f = do·m/(1+m) = 120×0.2933/1.2933 = 27.2 mm → 25 mm lens (slightly larger FOV) or 35 mm with longer WD.',
    },
  ],
  quiz: [
    { q: 'For f = 12 mm and do = 100 mm, di is:', options: ['11.36 mm', '12.00 mm', '13.64 mm', '88.00 mm'], answer: 2, explanation: '1/di = 1/12 − 1/100 → 13.64 mm.' },
    { q: 'Going from f/2.8 to f/4 reduces light by:', options: ['~25%', '~50%', '~75%', 'Nothing'], answer: 1, explanation: '(2.8/4)² ≈ 0.49.' },
    { q: 'Distortion causes:', options: ['Blur', 'Colour fringes', 'Geometric displacement of image points', 'Noise'], answer: 2, explanation: 'Distortion is a mapping error, not blur.' },
    { q: 'Airy disk diameter at λ=0.55 µm, Nw=4 is about:', options: ['1.3 µm', '5.4 µm', '12 µm', '22 µm'], answer: 1, explanation: '2.44×0.55×4 = 5.37 µm.' },
    { q: 'Telecentric lenses are preferred for gauging because:', options: ['They are cheaper', 'Magnification is constant with object distance', 'They have wider FOV', 'They need no light'], answer: 1, explanation: 'Constant magnification eliminates perspective size errors.' },
    { q: 'Monochromatic illumination eliminates:', options: ['Spherical aberration', 'Chromatic aberration', 'Distortion', 'Vignetting'], answer: 1, explanation: 'Chromatic aberration requires multiple wavelengths.' },
    { q: 'Nyquist frequency for 3.45 µm pixels:', options: ['72 lp/mm', '145 lp/mm', '290 lp/mm', '345 lp/mm'], answer: 1, explanation: '1/(2×0.00345) = 144.9 lp/mm.' },
    { q: 'The natural vignetting law is:', options: ['cos θ', 'cos² θ', 'cos⁴ θ', '1/θ²'], answer: 2, explanation: 'cos⁴ law of illumination fall-off.' },
  ],
  flashcards: [
    { front: 'Thin-lens equation', back: '1/f = 1/do + 1/di' },
    { front: 'Magnification', back: 'm = di/do = f/(do − f) = sensor size / FOV' },
    { front: 'F-number', back: 'N = f / D (entrance pupil); light ∝ 1/N²' },
    { front: 'Working f-number', back: 'Nw ≈ N(1 + m)' },
    { front: 'Airy disk', back: 'd = 2.44 λ Nw' },
    { front: 'Nyquist frequency', back: '1/(2p) lp/mm' },
    { front: 'DOF (close-up)', back: '≈ 2Nc(1+m)/m²' },
    { front: 'Barrel distortion', back: 'Magnification decreases toward edges' },
    { front: 'Telecentric lens', back: 'Entrance pupil at infinity; constant magnification over depth' },
    { front: 'Focus breathing', back: 'FOV changes when focus changes → recalibrate' },
    { front: 'MTF', back: 'Image contrast / object contrast vs spatial frequency' },
  ],
  glossary: [
    { term: 'Focal length', definition: 'Distance from rear principal plane to rear focal point; sets angle of view.' },
    { term: 'Principal plane', definition: 'Equivalent plane of refraction of a thick lens from which distances are measured.' },
    { term: 'Entrance pupil', definition: 'Image of the aperture stop seen from the object side; projection centre.' },
    { term: 'Circle of confusion', definition: 'Blur spot from an out-of-focus point; acceptable size defines DOF.' },
    { term: 'Depth of field', definition: 'Object-side distance range that appears acceptably sharp.' },
    { term: 'Depth of focus', definition: 'Image-side tolerance of sensor position for acceptable sharpness.' },
    { term: 'MTF', definition: 'Modulation transfer function: contrast transfer vs spatial frequency.' },
    { term: 'Line pair', definition: 'One dark + one bright line; unit of spatial frequency (lp/mm).' },
    { term: 'Distortion', definition: 'Field-dependent magnification causing geometric displacement.' },
    { term: 'Vignetting', definition: 'Brightness fall-off toward image edges.' },
    { term: 'Telecentric lens', definition: 'Lens with chief rays parallel to the axis in object (and/or image) space.' },
    { term: 'Diffraction limit', definition: 'Resolution limit set by the wave nature of light and aperture size.' },
  ],
  references: [
    { title: 'Edmund Optics — Imaging Electronics / Optics 101 series', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/', kind: 'article' },
    { title: 'Edmund Optics — Introduction to Modulation Transfer Function', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/optics/introduction-to-modulation-transfer-function/', kind: 'article' },
    { title: 'Edmund Optics — Advantages of Telecentricity', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/advantages-of-telecentricity/', kind: 'article' },
    { title: 'Edmund Optics — Depth of Field and Depth of Focus', url: 'https://www.edmundoptics.com/knowledge-center/application-notes/imaging/depth-of-field-and-depth-of-focus/', kind: 'article' },
    { title: 'OpenCV — Camera calibration and distortion model', url: 'https://docs.opencv.org/4.x/dc/dbb/tutorial_py_calibration.html', kind: 'documentation' },
    { title: 'E. Hecht, Optics (5th ed.), Pearson', url: 'https://www.pearson.com/en-us/subject-catalog/p/optics/P200000006793', kind: 'reference' },
    { title: 'Greivenkamp, Field Guide to Geometrical Optics, SPIE', url: 'https://spie.org/publications/book/547461', kind: 'reference' },
  ],
};

export default chapter;
