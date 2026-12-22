import type { Chapter } from '../types';

const F = '```';
/** String.raw that also un-escapes \` so inline code renders as Markdown code. */
const md = (s: TemplateStringsArray, ...v: unknown[]) => String.raw(s, ...v).replace(/\\`/g, '`');

const chapter: Chapter = {
  id: 'm24',
  module: 24,
  title: 'Computer Vision & Measurement Algorithms',
  description:
    'Filtering, thresholding, edges, morphology, contours, blobs, matching, subpixel edges, fitting, calibration, homography and pixel-to-world conversion, with the maths, parameters and failure modes for each.',
  domain: 'Software & Algorithms',
  difficulty: 'Advanced',
  readingMinutes: 75,
  prerequisites: ['m05', 'm10', 'm11', 'm03'],
  related: ['m20', 'm23', 'm25', 'm09'],
  calculators: ['pixel-mm', 'spatial-sampling', 'uncertainty-budget', 'fov', 'magnification'],
  simulators: ['playground', 'bayer'],
  summary: md`A measurement algorithm turns an array of digital numbers into a physical quantity with an uncertainty. Every step is a mathematical operator with **inputs**, **outputs**, **parameters** and **failure modes**: it smooths noise, separates foreground, localises edges to subpixel precision, fits geometry and maps pixels to millimetres through calibration.

This chapter treats each operator the same way. It covers what the operator computes, why you would use it, its maths, its OpenCV function, how to tune it and how it fails. The chain ends with **validation**: no algorithm output is a measurement until it has been compared against a traceable reference.`,
  sections: [
    {
      id: 'overview',
      title: 'Overview: the measurement pipeline',
      body: md`${F}text
Acquire → Convert/normalise → Denoise → Segment (threshold / edges) → Clean (morphology)
        → Extract (contours, blobs, features) → Locate (matching) → Refine (subpixel)
        → Fit geometry → Map pixels → world (calibration, homography) → Validate
${F}

| Stage | Input | Output | Typical OpenCV |
|---|---|---|---|
| Colour conversion | BGR / Bayer image | Grey or other colour space | \`cv::cvtColor\` |
| Filtering | Grey image | Smoothed image | \`cv::GaussianBlur\`, \`cv::medianBlur\` |
| Thresholding | Grey image | Binary mask | \`cv::threshold\`, \`cv::adaptiveThreshold\` |
| Edges | Grey image | Gradient / edge map | \`cv::Sobel\`, \`cv::Canny\` |
| Morphology | Binary mask | Cleaned mask | \`cv::erode\`, \`cv::dilate\`, \`cv::morphologyEx\` |
| Contours / blobs | Binary mask | Polygons, labelled regions, stats | \`cv::findContours\`, \`cv::connectedComponentsWithStats\` |
| Matching | Image + template | Location + score | \`cv::matchTemplate\`, \`cv::matchShapes\` |
| Subpixel / fitting | Edge points | Lines, circles, corners | \`cv::cornerSubPix\`, \`cv::fitLine\`, \`cv::fitEllipse\`, \`cv::minAreaRect\` |
| Calibration | Images of a target | Intrinsics, distortion, extrinsics | \`cv::calibrateCamera\`, \`cv::solvePnP\` |
| Mapping | Pixel coordinates | World coordinates | \`cv::undistortPoints\`, \`cv::findHomography\`, \`cv::perspectiveTransform\` |

> [!PRINCIPLE]
> Measurement accuracy is decided mostly **before** the algorithm runs: optics, illumination, focus, sampling and mechanical stability. Algorithms can reach a fraction of a pixel *repeatability* only when the edge itself is sharp, high-contrast and stable.`,
    },
    {
      id: 'opencv-fundamentals',
      title: 'OpenCV fundamentals: Mat, types and memory',
      body: md`\`cv::Mat\` is a header (size, type, stride/step, reference count) pointing to a pixel buffer. The type encodes depth and channels: \`CV_8UC1\` (Mono8), \`CV_16UC1\` (Mono12/16 unpacked), \`CV_8UC3\` (BGR24), \`CV_32FC1\` (float).

- OpenCV's default colour order is **BGR**, not RGB.
- \`step\` (bytes per row) may exceed \`cols × elemSize\`. That is what happens with ROIs and padded camera buffers.
- Copying a \`Mat\` header is cheap and **shares** the data. Use \`clone()\` to copy pixels.
- You can wrap a camera buffer without copying: \`cv::Mat(h, w, CV_8UC1, ptr, stride)\`.

${F}python
import cv2, numpy as np
gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
raw16 = np.frombuffer(buf, dtype=np.uint16).reshape(h, w)   # Mono12 unpacked, little-endian
img8 = (raw16 >> 4).astype(np.uint8)                          # 12-bit → 8-bit for display only
${F}

> [!WARNING]
> Measure on the highest bit depth you have. Converting 12-bit data to 8-bit for processing throws away 4 bits of edge-profile information that subpixel algorithms use.`,
    },
    {
      id: 'colour-conversion',
      title: 'Image acquisition and colour conversion',
      body: md`**Debayering** (\`cv::cvtColor(raw, bgr, cv::COLOR_BayerRG2BGR)\`) interpolates the two missing colours per photosite. Note that OpenCV's Bayer code names describe the pattern starting at the *second row, second column*. Verify the conversion on a known colour target instead of trusting the name mapping.

**BGR → Gray** uses the BT.601 luma weights:
$$Y = 0.299R + 0.587G + 0.114B$$

**HSV** separates hue from intensity. Use it for colour classification under varying brightness, not for precise measurement.

| Failure mode | Symptom | Fix |
|---|---|---|
| Wrong Bayer code | Red and blue swapped, green "maze" | Check the PFNC format and test the 4 codes |
| RGB vs BGR mix-up | Blue objects appear orange | Be consistent; \`cv::COLOR_RGB2BGR\` |
| Colour camera used for edge metrology | Edge zipper artefacts from demosaicing | Use a mono camera, or measure on one raw colour plane |`,
    },
    {
      id: 'filtering',
      title: 'Gaussian and median filtering',
      body: md`**Gaussian filter.** This is a convolution with the sampled kernel
$$G(x,y) = \frac{1}{2\pi\sigma^2} e^{-\frac{x^2+y^2}{2\sigma^2}}$$
It is separable (a 1-D pass in x, then in y), so its cost is $O(k)$ per pixel instead of $O(k^2)$. It suppresses high-frequency noise, and for white noise the noise std falls approximately as $1/(2\sqrt{\pi}\sigma)$ for 2-D. It also **widens edges**, increasing the edge blur width roughly as $\sqrt{\sigma_{\text{optics}}^2 + \sigma^2}$.

- OpenCV: \`cv::GaussianBlur(src, dst, cv::Size(5,5), 1.2)\`
- Parameters: kernel size (odd, about $6\sigma$ wide) and $\sigma$.
- Use it before gradients (Sobel/Canny) to stabilise derivatives.

**Median filter.** Each output pixel is the median of its $k\times k$ neighbourhood. It is non-linear and removes **impulse (salt-and-pepper) noise** such as hot pixels and dust while preserving step edges better than Gaussian blur. It does round corners and remove thin lines narrower than $k/2$.

- OpenCV: \`cv::medianBlur(src, dst, 5)\`

| Choose | When |
|---|---|
| Gaussian | Sensor shot/read noise (approximately Gaussian), before derivative operators |
| Median | Isolated defective pixels, specular sparkles, binary mask cleanup |
| Neither | For a final subpixel edge fit, prefer fitting a model to the raw profile |`,
    },
    {
      id: 'thresholding',
      title: 'Global, Otsu and adaptive thresholding',
      body: md`**Global threshold:** $B(x,y) = 1$ if $I(x,y) > T$, else $0$.

**Otsu's method** picks the $T$ that maximises between-class variance:
$$\sigma_B^2(T) = \omega_0(T)\,\omega_1(T)\,\big[\mu_0(T) - \mu_1(T)\big]^2$$
Here $\omega$ are the class probabilities from the histogram and $\mu$ the class means. It works well on **bimodal histograms**.

**Adaptive threshold** compares each pixel to a local mean or Gaussian-weighted mean $m(x,y)$ over a block: $B = 1$ if $I > m - C$. It handles uneven illumination.

${F}python
_, otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
ada = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                            cv2.THRESH_BINARY, blockSize=51, C=5)
${F}

| Parameter | Effect | Failure mode |
|---|---|---|
| $T$ (global) | Moves the edge position | Edge location shifts with illumination drift. A 10 % brightness change moves a blurred edge by a fraction of the blur width |
| blockSize | Must exceed the object feature size | Too small: hollow objects, noise becomes foreground |
| C | Offset that suppresses flat-region noise | Too large: faint features vanish |

> [!MISCONCEPTION]
> "Thresholding measures the edge." A binary edge is quantised to whole pixels, and its position depends on $T$. For dimensional measurement, use thresholding only to **find** the region, then measure with subpixel edge methods on the grey-level profile.`,
    },
    {
      id: 'edges',
      title: 'Sobel gradients and the Canny edge detector',
      body: md`**Sobel** approximates derivatives with smoothing in the perpendicular direction:
$$G_x = \begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix} * I,\qquad G_y = G_x^{T} * I$$
$$|\nabla I| = \sqrt{G_x^2 + G_y^2},\qquad \theta = \operatorname{atan2}(G_y, G_x)$$

**Canny** runs in four stages:
1. Gaussian smoothing.
2. Gradient magnitude and direction (Sobel).
3. **Non-maximum suppression**, which keeps only pixels that are local maxima along the gradient direction (thin, one-pixel edges).
4. **Hysteresis thresholding**: pixels above \`high\` are edges, pixels between \`low\` and \`high\` are kept only if they connect to strong edges.

OpenCV: \`cv::Canny(gray, edges, 50, 150, 3, true)\`. The last argument selects the accurate L2 gradient norm.

| Parameter | Typical | Effect |
|---|---|---|
| low/high | ratio 1:2 to 1:3 | Higher means fewer, cleaner edges; lower means more noise edges |
| aperture | 3, 5, 7 | Larger means smoother gradients and wider blur |
| pre-blur σ | 1–2 px | Noise robustness vs corner detail |

**Failure modes:** broken edges on low contrast, double edges on specular rims, texture edges on machined surfaces, and pixel-level (not subpixel) output.`,
    },
    {
      id: 'morphology',
      title: 'Erosion, dilation, opening and closing',
      body: md`These operators act on binary (or grey) images with a **structuring element** $S$.

| Operator | Definition | Effect |
|---|---|---|
| Erosion $A \ominus S$ | pixel = min over $S$ | Shrinks foreground, removes small specks, separates touching objects |
| Dilation $A \oplus S$ | pixel = max over $S$ | Grows foreground, fills small holes and gaps |
| Opening $(A\ominus S)\oplus S$ | erode then dilate | Removes objects/protrusions smaller than $S$; keeps size of large objects |
| Closing $(A\oplus S)\ominus S$ | dilate then erode | Fills holes/gaps smaller than $S$; keeps size of large objects |
| Gradient | dilation − erosion | Outline |
| Top-hat | $A - \text{open}(A)$ | Small bright details on an uneven background |

${F}python
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
clean = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k)
filled = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, k, iterations=2)
${F}

> [!WARNING]
> Erosion and dilation change dimensions. A 5×5 dilation grows every outer boundary by 2 px per side. Use symmetric pairs (opening/closing) and never measure a dimension on a mask that went through unpaired morphology.`,
    },
    {
      id: 'contours-blobs',
      title: 'Contours, connected components and blob analysis',
      body: md`**Connected components** label each foreground region (4- or 8-connectivity) and return statistics:

${F}python
n, labels, stats, centroids = cv2.connectedComponentsWithStats(mask, connectivity=8)
# stats[i] = [x, y, width, height, area]
${F}

**Contours** (\`cv::findContours\`, Suzuki–Abe border following) return ordered boundary points with a hierarchy (parent/child for holes). Use \`RETR_EXTERNAL\` for outer shapes only, \`RETR_CCOMP\`/\`RETR_TREE\` for holes, and \`CHAIN_APPROX_NONE\` when you need all points for fitting.

**Blob features:**

| Feature | Formula / function | Use |
|---|---|---|
| Area | $m_{00}$, \`cv::contourArea\` | Size gating |
| Centroid | $(m_{10}/m_{00},\ m_{01}/m_{00})$, \`cv::moments\` | Position (subpixel for well-sampled blobs) |
| Perimeter | \`cv::arcLength\` | Roughness |
| Circularity | $4\pi A / P^2$ (1 for a circle) | Shape classification |
| Orientation | $\tfrac12\operatorname{atan2}(2\mu_{11}, \mu_{20}-\mu_{02})$ | Rotation of elongated parts |
| Min-area rectangle | \`cv::minAreaRect\` (rotating calipers on the convex hull) | Length/width of rotated parts |
| Convexity defects | \`cv::convexHull\`, \`cv::convexityDefects\` | Chips, notches |

**Failure modes:** objects touching the ROI border (truncated area), touching objects merged into one blob, perimeter inflated by pixel-staircase noise (on a 45° line, the 8-connected length is about 8 % off), and holes inverted when the polarity is wrong.`,
    },
    {
      id: 'template-matching',
      title: 'Template matching and shape matching',
      body: md`**Template matching** slides a template $T$ over the image and computes a score at each position. The **normalised cross-correlation** (\`TM_CCOEFF_NORMED\`) is robust to linear brightness changes:
$$R(x,y) = \frac{\sum_{x',y'} \tilde T(x',y')\,\tilde I(x+x',y+y')}{\sqrt{\sum \tilde T^2 \cdot \sum \tilde I^2}}$$
where $\tilde{\,}$ denotes subtraction of the local mean.

${F}python
res = cv2.matchTemplate(gray, templ, cv2.TM_CCOEFF_NORMED)
_, score, _, loc = cv2.minMaxLoc(res)
${F}

- It is **not** rotation- or scale-invariant. Use a pyramid of rotated templates, or feature/shape matching.
- Subpixel location: fit a parabola to the 3×3 neighbourhood of the correlation peak.
- Cost: $O(WH\,wh)$ directly; OpenCV uses an FFT for large templates.

**Shape matching** (\`cv::matchShapes\`) compares **Hu moment invariants** of two contours. The result is invariant to translation, scale and rotation, but it is only a similarity score: it does not give a pose. Commercial geometric pattern matching (edge-based, as in Halcon or Cognex PatMax) is more robust to occlusion and clutter.

| Failure mode | Cause |
|---|---|
| False matches on repetitive textures | Multiple equal peaks; use a minimum peak separation and a uniqueness ratio |
| Score drops under rotation > ~5–10° | Correlation is not rotation-invariant |
| Score drops under non-linear lighting changes | Specular highlights; use edge-based matching |`,
    },
    {
      id: 'histograms',
      title: 'Histogram analysis',
      body: md`A histogram $h(k)$ counts pixels at each intensity $k$. It is the first diagnostic for **exposure**, contrast and threshold selection.

| Observation | Meaning |
|---|---|
| Pile-up at max code (255 / 4095) | Saturation: measurements on clipped edges are biased |
| Pile-up at 0 or at the black level | Underexposure or a wrong black-level offset |
| Two well-separated peaks | Good for Otsu/global thresholding |
| Comb pattern (gaps) | Digital gain or bit-depth conversion has stretched codes |

${F}python
hist = cv2.calcHist([gray], [0], None, [256], [0, 256])
${F}

**Histogram equalisation / CLAHE** improves *visual* contrast but changes the intensity mapping non-linearly. Never apply it before a threshold-dependent or edge-intensity-dependent measurement.`,
    },
    {
      id: 'roi-features',
      title: 'ROI and feature extraction',
      body: md`An **ROI** restricts processing to the region where the feature is expected. In OpenCV a ROI is a view: \`roi = img[y:y+h, x:x+w]\` shares memory. A **camera-side ROI** (sensor windowing) also reduces readout time and bandwidth; see Module 14.

**Feature extraction** turns regions into descriptors:
- Geometric: area, lengths, angles, distances between fitted primitives.
- Intensity: mean, std, percentiles inside the ROI.
- Keypoint descriptors (ORB, SIFT, now in the main OpenCV module): for registration and pose, not for metrology.

**Fixturing** (part-relative ROIs): find the part pose with matching first, then transform all measurement ROIs into the part frame. Without it, part position variation moves features out of their ROIs.`,
    },
    {
      id: 'subpixel-edges',
      title: 'Subpixel edge detection',
      body: md`**Why subpixel works.** A real edge imaged by a lens is blurred over several pixels. The partial integration of the blurred edge by each pixel encodes its position *within* a pixel. If the edge profile is sampled with enough SNR, a model fit localises it to a fraction of a pixel.

**Methods along a 1-D profile perpendicular to the edge:**

1. **Gradient parabola peak.** Take the gradient samples $g_{-1}, g_0, g_{+1}$ around the maximum:
$$\delta = \frac{g_{-1} - g_{+1}}{2\,(g_{-1} - 2g_0 + g_{+1})},\qquad x_{\text{edge}} = x_0 + \delta$$
2. **Gradient centroid:** $x = \sum x_i g_i / \sum g_i$ over the edge window.
3. **Model fit:** fit an erf (Gaussian-blurred step) $I(x) = a + b\,\operatorname{erf}\!\left(\frac{x - x_e}{\sqrt2\sigma}\right)$ by least squares.
4. **Corner refinement:** \`cv::cornerSubPix\` iteratively solves for the point where the image gradients in a window are orthogonal to the vectors from that point (used for chessboard corners).

**Achievable repeatability** is roughly $\sigma_x \approx \dfrac{\sigma_n}{|\nabla I|_{\max}}$ (noise std divided by edge slope in DN/px). With a 1000-DN step spread over 3 px (slope about 330 DN/px) and 5 DN noise, a single sample gives $\approx 0.015$ px. Fitting along an edge of $N$ points improves this by roughly $1/\sqrt N$.

> [!MISCONCEPTION]
> "1/50-pixel subpixel accuracy" quoted by software vendors is typically **repeatability on ideal synthetic edges**. Real accuracy is limited by lens distortion residuals, calibration uncertainty, focus variation, edge-definition differences (burrs, chamfers) and thermal drift, and is usually 0.1–0.3 px for good industrial setups.

> [!TROUBLESHOOT]
> Systematic, periodic subpixel errors (a "pixel-locking" bias pattern) suggest undersampled edges (too sharp for the pixel pitch) or a wrong edge model. Slightly defocusing or using a 3–5 px edge transition often improves accuracy.`,
    },
    {
      id: 'geometric-fitting',
      title: 'Geometric fitting: lines, circles, ellipses and robust estimation',
      body: md`**Line fitting by total least squares** (orthogonal distances): the line passes through the centroid, and its direction is the eigenvector of the scatter matrix with the largest eigenvalue. OpenCV: \`cv::fitLine(points, line, cv::DIST_L2, 0, 0.01, 0.01)\`. Robust M-estimator norms are available too (\`DIST_HUBER\`, \`DIST_FAIR\`, ...).

**Circle fitting (algebraic, Kåsa):** minimise $\sum (x_i^2 + y_i^2 + Dx_i + Ey_i + F)^2$, which is linear in $D, E, F$. Centre $=(-D/2, -E/2)$, $r = \sqrt{D^2/4 + E^2/4 - F}$. It is biased for short arcs. Refine with geometric (Levenberg–Marquardt) fitting.

**Ellipse:** \`cv::fitEllipse\` (algebraic least squares). Circles viewed off-axis project as ellipses, so use the ellipse centre with care: the projected centre is not the true centre under perspective.

**Robust estimation with RANSAC:** repeatedly fit to random minimal subsets, count inliers within a tolerance, and keep the best. The number of iterations needed for success probability $p$ with inlier ratio $w$ and minimal set size $s$ is
$$k = \frac{\log(1-p)}{\log(1-w^s)}$$

| Measurement | Typical construction |
|---|---|
| Diameter | Circle fit to subpixel edge points of a hole |
| Width | Distance between two fitted, near-parallel lines (use the mean distance along the overlap) |
| Angle | Angle between fitted line directions |
| Position | Intersection of fitted lines, circle centre |`,
    },
    {
      id: 'calibration',
      title: 'Camera calibration: intrinsics and distortion',
      body: md`**Pinhole + distortion model.** A world point $\mathbf X$ maps to the normalised camera coordinates $(x, y) = (X_c/Z_c, Y_c/Z_c)$. Distortion is then applied:
$$x_d = x(1 + k_1r^2 + k_2r^4 + k_3r^6) + 2p_1xy + p_2(r^2+2x^2)$$
$$y_d = y(1 + k_1r^2 + k_2r^4 + k_3r^6) + p_1(r^2+2y^2) + 2p_2xy$$
and finally the intrinsic matrix:
$$\begin{bmatrix}u\\v\\1\end{bmatrix} = \underbrace{\begin{bmatrix}f_x & 0 & c_x\\0 & f_y & c_y\\0&0&1\end{bmatrix}}_{K}\begin{bmatrix}x_d\\y_d\\1\end{bmatrix}$$

$f_x = f/p_x$ is the focal length in pixels (for example 12 mm / 3.45 µm = 3478 px).

**Procedure (Zhang's method, \`cv::calibrateCamera\`):**
1. Capture 15–30 images of a flat target (chessboard / ChArUco / circle grid) covering the **whole** field, including corners, at varied tilts (±30–45°).
2. Detect corners (\`cv::findChessboardCorners\` + \`cv::cornerSubPix\`, or ArUco detection).
3. Solve for $K$, distortion $(k_1,k_2,p_1,p_2,k_3)$ and per-view extrinsics $(R_i, t_i)$ by minimising the reprojection error.
4. Check the RMS reprojection error (good: < 0.1–0.3 px) **and** the per-view errors; reject outliers.

> [!WARNING]
> A low RMS reprojection error does not guarantee accuracy. Images that do not cover the field edges, a non-flat target or a target with inaccurate printing will all calibrate with "good" RMS and still measure wrongly. Validate with an independent, certified artefact.

> [!PRINCIPLE]
> For telecentric lenses the pinhole model does not apply. Use an affine (orthographic) camera model.`,
    },
    {
      id: 'homography',
      title: 'Homography and perspective transformation',
      body: md`When all measured points lie on **one plane** (a conveyor, a part face), image points and plane points are related by a $3\times3$ **homography** $H$ (8 degrees of freedom):
$$s\begin{bmatrix}X\\Y\\1\end{bmatrix} = H \begin{bmatrix}u\\v\\1\end{bmatrix}$$

- At least **4 point correspondences** with no 3 collinear. Use more points with \`cv::findHomography(src, dst, cv::RANSAC, 1.0)\`.
- \`cv::getPerspectiveTransform\` computes it from exactly 4 points.
- Apply it to points with \`cv::perspectiveTransform\` and to whole images with \`cv::warpPerspective\` (resampling; do not measure on warped pixels if you can avoid it).

**Undistort first.** A homography models only perspective. Lens distortion must be removed beforehand (\`cv::undistortPoints\`), or it ends up as residual error.

> [!MODEL]
> Homography assumes a perfectly planar object surface. Any height deviation $\Delta Z$ causes a lateral error of approximately $\Delta Z \cdot r / Z$ for a point at radial distance $r$ from the optical axis (entocentric lens). For example $\Delta Z = 1$ mm at $r = 50$ mm, $Z = 300$ mm gives about 0.17 mm.`,
    },
    {
      id: 'pixel-to-world',
      title: 'Pixel-to-world conversion',
      body: md`There are three levels of model, in increasing correctness:

| Model | Formula | Valid when |
|---|---|---|
| Scale factor | $X = s\,(u - u_0)$ with $s$ in mm/px | Telecentric lens, or a small field with an entocentric lens, fronto-parallel plane, negligible distortion |
| Homography | $\mathbf X \sim H\,\mathbf u$ (after undistortion) | Points on one known plane |
| Full 3-D (ray–plane intersection) | Ray $\mathbf r = K^{-1}\mathbf u$, intersect with plane $\mathbf n\cdot\mathbf X = d$ in camera frame, then $\mathbf X_w = R^T(\mathbf X_c - t)$ | Calibrated camera, known plane pose (solvePnP), heights at different Z |

**Ray–plane intersection.** For undistorted normalised coordinates $(x, y)$, the ray is $\mathbf X_c = \lambda (x, y, 1)^T$. With a plane $\mathbf n^T \mathbf X_c = d$:
$$\lambda = \frac{d}{\mathbf n^T (x, y, 1)^T}$$

**Scale factor from optics:**
$$s = \frac{p}{m}\ \ [\text{mm/px}],\qquad m = \frac{\text{sensor size}}{\text{FOV}}$$
For example, a 3.45 µm pixel with an FOV of 15 mm imaged on an 8.45 mm sensor width ($m = 0.563$) gives $s = 3.45/0.563 = 6.13$ µm/px.

${F}python
import numpy as np, cv2
pts = np.array([[[u, v]]], dtype=np.float64)
und = cv2.undistortPoints(pts, K, dist)        # normalised (x, y)
x, y = und[0, 0]
ray = np.array([x, y, 1.0])
lam = d / n.dot(ray)                            # plane n·X = d in camera frame
Xc = lam * ray
Xw = R.T @ (Xc - t.ravel())                     # camera → world
${F}

> [!PRINCIPLE]
> The scale factor $s$ is the **spatial sampling** (mm per pixel), not the accuracy. Accuracy needs the uncertainty budget: calibration, edge detection, thermal and mechanical terms (calculator \`uncertainty-budget\`).`,
    },
    {
      id: 'validation',
      title: 'Measurement validation: repeatability, accuracy and gauge R&R',
      body: md`| Term | Definition | How to test |
|---|---|---|
| Repeatability | Spread of repeated measurements of the same part, same conditions | Measure 1 part 30–50× without moving it, then with re-placement; compute $\sigma$ |
| Reproducibility | Spread across operators, days and setups | Gauge R&R study |
| Trueness / bias | Mean measured − reference value | Measure a certified artefact (gauge block, glass scale) |
| Linearity | Bias as a function of size/position across the FOV | Artefacts at several sizes/positions |
| Accuracy | Combination of bias and precision | Report $\text{bias} \pm U$ (expanded uncertainty, $k=2$) |

**Rule of ten / test uncertainty ratio.** The measurement uncertainty should be about ≤ 1/10 (at minimum 1/4) of the tolerance band. Gauge R&R %GRR < 10 % is generally acceptable and 10–30 % is conditionally acceptable (AIAG MSA guidance).

**Combined uncertainty (GUM)** for uncorrelated contributions:
$$u_c = \sqrt{\sum_i u_i^2},\qquad U = k\,u_c\ \ (k=2 \approx 95\,\%)$$

> [!CALCULATED]
> Tolerance ±5 µm (band 10 µm). Required $U \leq 10/10 = 1$ µm by the strict rule or $\leq 2.5$ µm by the 4:1 rule. With 6.13 µm/px sampling, that means 0.16–0.4 px expanded uncertainty, which is only achievable with excellent optics, illumination, calibration and temperature control. This is the gap explored in Module 5.`,
    },
  ],
  keyFormulas: [
    { label: 'Gaussian kernel', tex: String.raw`G(x,y)=\frac{1}{2\pi\sigma^2}e^{-\frac{x^2+y^2}{2\sigma^2}}` },
    { label: 'Otsu between-class variance', tex: String.raw`\sigma_B^2(T)=\omega_0\omega_1(\mu_0-\mu_1)^2` },
    { label: 'Gradient magnitude', tex: String.raw`|\nabla I|=\sqrt{G_x^2+G_y^2}` },
    { label: 'Parabolic subpixel peak', tex: String.raw`\delta=\frac{g_{-1}-g_{+1}}{2(g_{-1}-2g_0+g_{+1})}` },
    { label: 'Pinhole projection', tex: String.raw`s\,\mathbf u = K\,[R\,|\,t]\,\mathbf X` },
    { label: 'Homography', tex: String.raw`s\,[X,Y,1]^T = H\,[u,v,1]^T` },
    { label: 'RANSAC iterations', tex: String.raw`k=\frac{\log(1-p)}{\log(1-w^s)}` },
    { label: 'Combined standard uncertainty', tex: String.raw`u_c=\sqrt{\textstyle\sum_i u_i^2},\quad U=k\,u_c` },
  ],
  workedExamples: [
    {
      title: 'Parabolic subpixel edge',
      problem: md`Gradient samples around the maximum are $g_{-1} = 120$, $g_0 = 300$, $g_{+1} = 200$ at pixel $x_0 = 412$. Where is the edge?`,
      solution: md`Denominator: $2(120 - 600 + 200) = 2(-280) = -560$.

Numerator: $120 - 200 = -80$.

$\delta = -80 / -560 = 0.143$ px, so $x_{\text{edge}} = 412.143$ px.

The edge lies toward $g_{+1}$, as expected because $g_{+1} > g_{-1}$.`,
    },
    {
      title: 'RANSAC iterations for a line',
      problem: md`Edge points contain 40 % outliers. How many RANSAC iterations are needed for 99 % confidence when fitting a line (2 points)?`,
      solution: md`$w = 0.6$, $s = 2$, $w^s = 0.36$.

$k = \ln(0.01)/\ln(0.64) = (-4.605)/(-0.4463) = 10.3 \Rightarrow 11$ iterations.

For a circle ($s = 3$): $w^3 = 0.216$, $k = -4.605/\ln(0.784) = -4.605/(-0.2433) = 18.9 \Rightarrow 19$.`,
    },
    {
      title: 'Uncertainty budget for a width measurement',
      problem: md`Width measured with 6.13 µm/px. Contributions (standard, $k=1$): edge repeatability 0.05 px per edge (two edges), scale calibration 0.02 % on 10 mm, thermal 0.5 µm, part placement/tilt 0.4 µm. Compute $U$ ($k=2$).`,
      solution: md`Per edge: $0.05 \times 6.13 = 0.307$ µm. Two edges, uncorrelated: $0.307\sqrt2 = 0.434$ µm.

Scale: $0.0002 \times 10\,000\,\mu\text{m} = 2.0$ µm.

$u_c = \sqrt{0.434^2 + 2.0^2 + 0.5^2 + 0.4^2} = \sqrt{0.188 + 4.0 + 0.25 + 0.16} = \sqrt{4.598} = 2.14$ µm.

$U = 2 \times 2.14 = 4.29$ µm.

**Insight:** the scale-calibration term dominates. Improving the edge algorithm alone would barely change $U$.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why is thresholding not suitable for final dimensional measurement?', a: 'Its output is quantised to whole pixels, and the edge position depends on the threshold value and illumination. Use it to locate regions, then fit subpixel edges on grey-level profiles.' },
    { q: 'What does non-maximum suppression do in Canny?', a: 'It keeps a pixel only if its gradient magnitude is a local maximum along the gradient direction, which thins edges to one pixel.' },
    { q: 'Why does opening preserve the size of large objects while removing small ones?', a: 'Erosion removes structures smaller than the structuring element; the following dilation restores the remaining objects to approximately their original extent.' },
    { q: 'What does cv::calibrateCamera estimate?', a: 'The intrinsic matrix K, the distortion coefficients, and per-image rotation and translation vectors, by minimising reprojection error over target images.' },
    { q: 'When is a homography sufficient for pixel-to-world mapping?', a: 'When all measured points lie on one plane and lens distortion has been removed first.' },
    { q: 'What limits real subpixel accuracy?', a: 'Noise relative to edge slope, distortion and calibration residuals, focus, edge definition on the real part, sampling (aliasing), and thermal or mechanical drift.' },
    { q: 'What is the rule of ten in measurement?', a: 'The measuring system uncertainty should be at most about one tenth of the tolerance band (4:1 as a minimum in many practices).' },
  ],
  exercises: [
    {
      title: 'Edge-location experiment in the Image Playground',
      task: md`Load an image of a sharp black/white edge. Apply thresholds of 64, 128 and 192 and note how the binary edge position shifts. Then compute the gradient-parabola subpixel position on one profile and compare.`,
      hint: md`For a blurred edge, the binary transition moves by roughly (ΔT/step height) × blur width. The gradient peak does not depend on T.`,
    },
    {
      title: 'Calibration validation plan',
      task: md`Write a validation plan for a 15 × 15 mm FOV measurement station: which artefact, how many repetitions, which positions in the FOV, how to compute bias, repeatability and expanded uncertainty, and the acceptance criterion for a ±5 µm tolerance.`,
    },
  ],
  quiz: [
    { q: 'Which filter best removes isolated hot pixels while keeping edges sharp?', options: ['Gaussian', 'Median', 'Box', 'Sobel'], answer: 1, explanation: 'The median rejects outliers and preserves step edges.' },
    { q: 'Otsu thresholding maximises:', options: ['Within-class variance', 'Between-class variance', 'Entropy of the image', 'Edge gradient'], answer: 1, explanation: 'Otsu selects T maximising ω0ω1(μ0−μ1)².' },
    { q: 'Minimum number of point pairs to compute a homography:', options: ['2', '3', '4', '6'], answer: 2, explanation: '8 DoF, and each pair gives 2 equations.' },
    { q: 'cv::minAreaRect returns:', options: ['Axis-aligned bounding box', 'Rotated rectangle of minimum area enclosing the points', 'Convex hull', 'Ellipse fit'], answer: 1, explanation: 'It uses rotating calipers on the convex hull.' },
    { q: 'An RMS reprojection error of 0.08 px guarantees:', options: ['Accuracy of 0.08 px', 'Nothing about accuracy unless the target and pose coverage are validated', 'That distortion is zero', 'Telecentricity'], answer: 1, explanation: 'Low reprojection error can coexist with a bad target or poor coverage.' },
    { q: 'TM_CCOEFF_NORMED template matching is invariant to:', options: ['Rotation', 'Scale', 'Linear brightness and contrast changes', 'Perspective'], answer: 2, explanation: 'Mean subtraction and normalisation remove gain and offset changes.' },
    { q: 'A 5×5 dilation changes an object\'s width by about:', options: ['0 px', '+2 px', '+4 px', '+5 px'], answer: 2, explanation: '+2 px per side, so +4 px in total.' },
    { q: 'Doubling the edge slope (contrast/sharpness) at constant noise changes subpixel repeatability by:', options: ['×2 worse', 'No change', '×0.5 (better)', '×0.25'], answer: 2, explanation: 'σx ≈ σn / slope.' },
  ],
  flashcards: [
    { front: 'Canny stages', back: 'Gaussian smoothing → Sobel gradients → non-maximum suppression → hysteresis thresholding.' },
    { front: 'Opening vs closing', back: 'Opening = erode then dilate (removes small specks). Closing = dilate then erode (fills small holes).' },
    { front: 'Circularity', back: '4πA/P², which equals 1 for a perfect circle.' },
    { front: 'cv::cornerSubPix', back: 'Iteratively refines corner locations to subpixel precision using gradient orthogonality.' },
    { front: 'fx in pixels', back: 'Focal length divided by pixel pitch, e.g. 12 mm / 3.45 µm ≈ 3478 px.' },
    { front: 'Homography DoF', back: '8 (a 3×3 matrix up to scale).' },
    { front: 'Subpixel repeatability estimate', back: 'σx ≈ noise σ / edge slope (DN per px).' },
    { front: 'RANSAC iterations', back: 'k = log(1−p) / log(1−wˢ).' },
    { front: 'Spatial sampling vs accuracy', back: 'mm/px is the sampling grid; accuracy comes from the full uncertainty budget.' },
    { front: 'GUM combined uncertainty', back: 'u_c = √Σuᵢ² for uncorrelated terms; U = k·u_c with k = 2.' },
  ],
  glossary: [
    { term: 'Structuring element', definition: 'The shape (rectangle, ellipse, cross) defining the neighbourhood of a morphological operator.' },
    { term: 'Non-maximum suppression', definition: 'Keeping only pixels that are local maxima of gradient magnitude along the gradient direction.' },
    { term: 'Hu moments', definition: 'Seven moment invariants that do not change under translation, scale and rotation; used by matchShapes.' },
    { term: 'Reprojection error', definition: 'Distance between detected image points and points projected through the estimated camera model.' },
    { term: 'Intrinsic matrix', definition: 'K: focal lengths in pixels (fx, fy), principal point (cx, cy) and skew.' },
    { term: 'Extrinsics', definition: 'Rotation R and translation t from the world frame to the camera frame.' },
    { term: 'Homography', definition: 'A projective mapping between two planes, represented by a 3×3 matrix up to scale.' },
    { term: 'RANSAC', definition: 'Random Sample Consensus: a robust model fit that separates inliers from outliers.' },
    { term: 'Gauge R&R', definition: 'Study quantifying measurement-system repeatability and reproducibility relative to tolerance or process variation.' },
    { term: 'Subpixel', definition: 'Localisation finer than the pixel grid, obtained by model fitting of grey-level profiles.' },
  ],
  references: [
    { title: 'OpenCV: Image Filtering (GaussianBlur, medianBlur, Sobel, morphology)', url: 'https://docs.opencv.org/4.x/d4/d86/group__imgproc__filter.html', kind: 'documentation' },
    { title: 'OpenCV: Miscellaneous transformations (threshold, adaptiveThreshold)', url: 'https://docs.opencv.org/4.x/d7/d1b/group__imgproc__misc.html', kind: 'documentation' },
    { title: 'OpenCV: Feature detection (Canny, cornerSubPix)', url: 'https://docs.opencv.org/4.x/dd/d1a/group__imgproc__feature.html', kind: 'documentation' },
    { title: 'OpenCV: Structural analysis and shape descriptors (findContours, minAreaRect, fitLine)', url: 'https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html', kind: 'documentation' },
    { title: 'OpenCV: Camera calibration and 3D reconstruction (calib3d)', url: 'https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html', kind: 'documentation' },
    { title: 'OpenCV: Object detection (matchTemplate)', url: 'https://docs.opencv.org/4.x/df/dfb/group__imgproc__object.html', kind: 'documentation' },
    { title: 'Zhang, Z. — A flexible new technique for camera calibration (Microsoft Research, 1998/2000)', url: 'https://www.microsoft.com/en-us/research/publication/a-flexible-new-technique-for-camera-calibration/', kind: 'reference' },
    { title: 'JCGM 100:2008 — Guide to the Expression of Uncertainty in Measurement (GUM)', url: 'https://www.bipm.org/en/committees/jc/jcgm/publications', kind: 'standard' },
  ],
};

export default chapter;
