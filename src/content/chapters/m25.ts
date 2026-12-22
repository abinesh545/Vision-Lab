import type { Chapter } from '../types';

const F = '```';
/** String.raw that also un-escapes \` so inline code renders as Markdown code. */
const md = (s: TemplateStringsArray, ...v: unknown[]) => String.raw(s, ...v).replace(/\\`/g, '`');

const chapter: Chapter = {
  id: 'm25',
  module: 25,
  title: 'Practical Industrial Case Studies',
  description:
    'Seven end-to-end engineering case studies: precision inspection, conveyor measurement, bandwidth planning, multi-camera systems, robot-mounted 3D scanning, USB/GigE troubleshooting and airport baggage dimensioning.',
  domain: 'Case Studies',
  difficulty: 'Advanced',
  readingMinutes: 80,
  prerequisites: ['m05', 'm15', 'm20', 'm21', 'm23', 'm24'],
  related: ['m04', 'm13', 'm14', 'm16', 'm19', 'm22'],
  calculators: [
    'fov', 'pixel-mm', 'spatial-sampling', 'uncertainty-budget', 'motion-blur', 'bandwidth',
    'multi-camera-bandwidth', 'storage', 'laser-pitch', 'laser-frequency', 'stereo-depth', 'stereo-uncertainty', 'fps-interval',
  ],
  simulators: ['bandwidth-pipeline', 'laser-profile', 'stereo', 'optical-bench'],
  summary: md`Case studies tie the modules together. Each one follows the same engineering loop:

**Requirement → physics/optics budget → hardware candidates → data-rate budget → software architecture → calibration → validation → risks.**

Numbers in this chapter are either taken from cited specifications, **calculated** from stated inputs, or explicitly marked as **assumptions/estimates**. Candidate hardware is never treated as the final answer until it has been validated against the requirement.`,
  sections: [
    {
      id: 'method',
      title: 'Case-study method and requirement template',
      body: md`Before choosing a camera, write down this requirement sheet:

| Item | Example question |
|---|---|
| Measurand | What exactly is measured: a width between which edges? Height at which percentile? |
| Tolerance and required uncertainty | ±5 µm tolerance → $U \leq$ 1–2.5 µm |
| Part variation | Size range, colour, gloss, transparency |
| Motion | Stationary, conveyor at v m/s, robot path |
| Cycle time / throughput | Parts per minute, frames per part |
| Environment | Ambient light, temperature, vibration, dust |
| Integration | PLC type, fieldbus, trigger source, reject mechanism |
| Data | Images to store? Retention? Traceability? |

> [!PRINCIPLE]
> Work *backwards* from the uncertainty requirement to sampling (µm/px), then to FOV and sensor resolution, then to lens, then to light. Choosing a camera first and then hoping the numbers fit is the most common source of failed projects.`,
    },
    {
      id: 'case-precision',
      title: 'Case 1 — Precision dimensional inspection (15 × 15 mm, ±5 µm)',
      body: md`**Requirement.** Measure features within a 15 × 15 mm field to a ±5 µm tolerance.

**Step 1: required uncertainty.** Tolerance band = 10 µm. With a 4:1 to 10:1 test uncertainty ratio, $U \approx 1$–$2.5$ µm ($k = 2$).

**Step 2: sampling.** Assume (for illustration) a 2448 × 2048 sensor with 3.45 µm pixels (8.45 × 7.07 mm). To fit 15 mm on the short axis (7.07 mm), the magnification is $m = 7.07/15 = 0.471$ and the sampling is $3.45/0.471 = 7.32$ µm/px.

> [!CALCULATED]
> At 7.32 µm/px, $U = 2.5$ µm is $0.34$ px and $U = 1$ µm is $0.14$ px. Both require subpixel edge localisation and a dominant-term analysis of calibration and thermal effects.

**Step 3: lens.** At 0.47× magnification, a **bi-telecentric lens** is the usual choice for metrology. It gives constant magnification over depth, low distortion and no perspective error from part height variation. A 12 mm entocentric lens at such a short working distance would operate far outside its design conjugates (see Module 5 for the 20 mm and 100 mm working-distance analysis) and would show perspective errors.

**Step 4: illumination.** For outer contours use a **telecentric backlight** (collimated, high edge contrast, insensitive to surface finish). For features on the surface use coaxial or low-angle dark-field light.

**Step 5: uncertainty budget** (standard uncertainties, $k = 1$, estimates):

| Contribution | Value |
|---|---|
| Edge repeatability (0.05 px × 7.32 µm, two edges) | 0.52 µm |
| Scale calibration (glass scale cert. 0.5 µm + fit) | 0.6 µm |
| Residual distortion after calibration | 0.4 µm |
| Thermal (steel part, ΔT = 1 K, 15 mm, α = 11.5 ppm/K) | 0.17 µm |
| Part placement / tilt | 0.3 µm |

> [!ESTIMATE]
> $u_c = \sqrt{0.52^2 + 0.6^2 + 0.4^2 + 0.17^2 + 0.3^2} = \sqrt{0.270+0.36+0.16+0.029+0.09} = \sqrt{0.909} = 0.95$ µm, $U = 1.9$ µm. That meets a 4:1 ratio, but not 10:1. Alternatives are a smaller FOV (multiple images), a higher-resolution sensor, or a tighter calibration.

**Validation:** gauge blocks or a certified glass reticle at 9 positions across the FOV, 30 repeats each, plus a Type-1 gauge study (Cg/Cgk).`,
    },
    {
      id: 'case-conveyor',
      title: 'Case 2 — Conveyor-based object measurement',
      body: md`**Scenario.** Parts move at $v = 0.5$ m/s and need 2D measurement with 0.1 mm sampling over a 200 mm wide belt.

**Area-scan option.** FOV 200 mm, at 0.1 mm/px means ≥ 2000 px across. Motion blur must stay below 0.5 px = 0.05 mm, so the exposure is
$$t_{\exp} \leq \frac{0.05\ \text{mm}}{500\ \text{mm/s}} = 100\ \mu\text{s}$$
That short exposure needs strobed high-intensity light, synchronised by the camera's strobe output (\`LineSource = ExposureActive\`).

**Triggering.** A photoelectric sensor triggers the camera. Better is an encoder-derived position trigger, so each part is imaged at the same belt position regardless of speed fluctuation. The trigger latency jitter $\Delta t$ causes a position jitter $v\,\Delta t$: at 0.5 m/s, 20 µs of jitter gives 10 µm.

**Line-scan option.** A line-scan camera with an encoder trigger: the line rate is $f = v/p_{\text{along}} = 500/0.1 = 5$ kHz. The across-belt resolution comes from the sensor and the along-belt resolution from the encoder. This option is preferred for long or continuous products.

**Calibration:** a homography onto the belt plane (Module 24), or a scale factor with a telecentric/long-working-distance setup. Re-validate when belt height or wear changes.

> [!TROUBLESHOOT]
> If measured lengths vary with belt speed, the exposure is too long (blur), the trigger is time-based instead of encoder-based, or the encoder slips on the belt.`,
    },
    {
      id: 'case-bandwidth',
      title: 'Case 3 — Industrial image bandwidth planning',
      body: md`**Scenario.** Four 5 MP (2448 × 2048) cameras, BayerRG8, 30 fps each, on one PC.

| Quantity | Calculation | Result |
|---|---|---|
| Frame size | 2448 × 2048 × 1 B | 5.01 MB |
| Per camera | 5.01 MB × 30 | 150.4 MB/s = 1.20 Gb/s |
| Total | × 4 | 601.6 MB/s = 4.81 Gb/s |

**Interface options.**
- **Four GigE cameras on one 1 GbE port: impossible.** Each camera alone exceeds the ~115–118 MB/s usable GigE payload.
- **5GigE or 10GigE cameras:** one 10GbE NIC port per camera, or a 10GbE switch feeding a multi-port NIC. Check the switch backplane and the NIC PCIe lanes.
- **USB3 (5 Gbps):** practical sustained throughput is roughly 350–400 MB/s per controller (assumption; it depends on the controller, see Module 15). Two cameras per controller at about 300 MB/s is feasible. Four cameras need **two or more independent host controllers** (for example a PCIe card with one controller per port).

> [!ASSUMPTION]
> Usable throughput figures are typical planning values, not guarantees. Measure with the vendor's bandwidth tool on the target PC. Keep ≥ 20–30 % headroom.

**Downstream:** RAM bandwidth (debayering 600 MB/s to BGR gives 1.8 GB/s written), CPU for processing, and disk if recording (Module 16): 601.6 MB/s × 3600 s = 2.17 TB per hour uncompressed.`,
    },
    {
      id: 'case-multicamera',
      title: 'Case 4 — Multi-camera acquisition system',
      body: md`**Goals:** simultaneous exposure across cameras, correct frame association and no losses.

**Synchronisation hierarchy:**
1. **Hardware trigger** from one source (PLC output, encoder divider or a master camera's strobe) wired to all \`Line0\` inputs. Jitter is typically in the µs range.
2. **PTP (IEEE 1588)** on GigE cameras: synchronised camera clocks give comparable timestamps. Some cameras also support scheduled action commands for synchronous software triggering.
3. **Software trigger:** jitter of milliseconds. Unsuitable for moving scenes.

**Frame association:** tag each frame with (trigger counter, camera serial, device timestamp). Associate frames by trigger counter, *not* by arrival order, because arrival order differs per camera and per transport.

**Architecture:**
${F}text
Camera N ─► grab thread N ─► per-camera bounded queue ─┐
                                                         ├─► assembler (match by trigger ID, timeout)
Camera 1 ─► grab thread 1 ─► per-camera bounded queue ─┘        │
                                                                   └─► processing pool ─► results / storage
${F}

> [!TROUBLESHOOT]
> If sets are occasionally incomplete, check (1) \`TriggerMissed\` counters (trigger faster than the max frame rate), (2) lost/incomplete buffer statistics per camera, (3) the assembler timeout vs worst-case latency, and (4) ground loops on the trigger wiring (use opto-isolated inputs and a common reference).`,
    },
    {
      id: 'case-robot-scanner',
      title: 'Case 5 — Robot-mounted 3D laser line scanner',
      body: md`**Scenario.** A laser line profiler (for example from the SinceVision 3D line-scanner family; check the exact model's datasheet for X resolution, Z range and maximum profile rate) is mounted on a robot flange moving at **2500 mm/s** (2.5 m/s, a fast robot TCP speed).

**Profile pitch** (spacing between successive profiles along the motion):
$$\Delta y = \frac{v}{f_{\text{profile}}}$$

| Profile rate | Pitch at 2500 mm/s |
|---|---|
| 1 kHz | 2.5 mm |
| 5 kHz | 0.5 mm |
| 10 kHz | 0.25 mm |

**Required profile frequency** for a target pitch of 0.1 mm: $f = 2500/0.1 = 25$ kHz. That is usually only possible with a reduced Z-ROI, which shortens the sensor readout.

> [!MISCONCEPTION]
> A 0.1 mm profile pitch is **spatial sampling**, not accuracy. Accuracy along the motion axis also depends on robot path accuracy (often ±0.05–0.5 mm at speed), timing jitter between the robot pose and the profile, vibration, and the Z repeatability of the sensor.

**Pose integration.** Each profile point $(x, z)$ in the sensor frame becomes
$$\mathbf P_{\text{base}} = T_{\text{base}\leftarrow\text{flange}}(t_i)\; T_{\text{flange}\leftarrow\text{sensor}}\; [x, 0, z, 1]^T$$
- $T_{\text{flange}\leftarrow\text{sensor}}$ comes from **hand–eye calibration** (scan a sphere or known artefact from many poses).
- $T_{\text{base}\leftarrow\text{flange}}(t_i)$ must be the robot pose **at the exposure time** of profile $i$. Options: the robot outputs encoder-like pulses or position-triggered I/O, the profiler timestamps are synchronised with the robot controller, or the robot moves linearly at constant speed and you interpolate.

> [!CALCULATED]
> A timing error of 1 ms at 2500 mm/s gives a 2.5 mm position error along the path. Synchronisation, not sensor resolution, usually dominates robot-scanner accuracy.`,
    },
    {
      id: 'case-troubleshooting',
      title: 'Case 6 — USB and GigE interface troubleshooting',
      body: md`**Symptom A: a USB3 camera delivers only ~35 MB/s and the SDK reports "High-Speed".**
Diagnosis path, bottom-up:
1. Cable: is it a certified USB 3.x cable? Is it too long without an active extension? Check the connector seating (the SuperSpeed pins are separate from the USB 2.0 pins).
2. Port: is it a USB 2.0 port, or a hub chain that includes a USB 2.0 hub?
3. Controller: run \`lsusb -t\` (Linux) or USB Device Tree Viewer (Windows) to see whether the link shows 5000M or 480M.
4. Driver: is the vendor driver bound, rather than a generic one?
→ Fallback to USB 2.0 means the SuperSpeed link training failed (signal-integrity issue) and the device fell back to the USB 2.0 pair.

**Symptom B: GigE camera with incomplete frames at high frame rates.**
1. Check the NIC settings: jumbo frames (MTU ≈ 9000) on the NIC *and* any switch; increase receive buffers/descriptors; interrupt moderation.
2. Check the vendor filter driver is installed and bound.
3. Check the packet size (\`GevSCPSPacketSize\`) ≤ path MTU.
4. Check for multiple cameras sharing one uplink: aggregate rate > 1 Gb/s → use the inter-packet delay (\`GevSCPD\`) or bandwidth limits.
5. Read the resend and lost-packet counters. High resend counts indicate a congested switch or a NIC dropping packets.
6. Check the CPU: power-saving states (C-states) or a single core overloaded by interrupt handling.

**Symptom C: the camera disconnects randomly after minutes.**
Heartbeat timeout during GC pauses or breakpoints, USB selective suspend, power management on the NIC/USB, insufficient bus power or a thermal shutdown. Log \`DeviceTemperature\` and the OS event logs.`,
    },
    {
      id: 'case-baggage',
      title: 'Case 7 — Airport baggage dimensioning: problem definition',
      body: md`**Goal:** measure the length, width and height (and estimated volume) of checked bags on a **moving conveyor** for size compliance and sortation, at throughput rates of roughly 1 bag every 1–3 s (assumption).

**Characteristics that make this hard:**
- Bags are soft, irregular, rotated and may have handles, straps, wheels and loose tags.
- Surfaces range from black fabric (low reflectance) to glossy hard shells (specular) to transparent wraps.
- Bag size range: from small soft bags to oversized items; airlines commonly use a ~158 cm linear-dimension guideline (L + W + H) for standard checked bags, but rules vary by airline (verify for the application).
- An accuracy of about ±1 cm (assumption) is typically adequate for compliance decisions, while ±1 mm is not needed.

**Measurand definition** is the first decision. Is "length" the length of the minimum enclosing box in the conveyor plane? Is "height" the maximum point (which a strap could dominate) or a high percentile? The definition drives the algorithm.`,
    },
    {
      id: 'baggage-approaches',
      title: 'Baggage: light curtain vs 3D camera approaches',
      body: md`**Light curtain approach.** Measuring light curtains (emitter/receiver arrays with beam spacing of, for example, 5–30 mm) placed horizontally and vertically measure the silhouette:
- **Height** from a vertical curtain: the highest interrupted beam (resolution = beam spacing).
- **Width** from a horizontal curtain above or across the belt.
- **Length** from the interruption duration × belt speed (an encoder is better than an assumed speed).
- Pros: very robust to colour and gloss, simple output, established in logistics.
- Cons: only the silhouette/bounding extents; rotated bags inflate width and length unless several curtain angles or time-sliced profiles are combined; resolution is limited by beam pitch.

**3D camera approaches:**

| Technology | Principle | Fit for baggage |
|---|---|---|
| Passive stereo | Disparity from texture | Fails on untextured black or uniform bags |
| Active stereo (IR pattern projector) | Adds texture for matching | Better; ambient light and black fabric can still reduce fill rate |
| Structured light (coded patterns) | Decode projected patterns | Accurate but needs a still object or a high-speed projector; sensitive to motion |
| Laser triangulation (line profiler over the belt) | Profile per encoder tick, stacked into a 3D scan | Excellent for moving belts: robust, encoder-synchronised; dark/shiny surfaces need exposure control |
| Time-of-Flight | Phase/pulse round-trip time | Works at 1–3 m, robust to texture; multipath and dark-material errors at cm level |

> [!PRINCIPLE]
> For objects moving on a conveyor, **line-based sensors synchronised to an encoder** (laser profilers, light curtains) naturally build a geometrically correct 3D model. Area-based snapshot sensors must freeze motion and handle bags larger than one field of view.`,
    },
    {
      id: 'baggage-d405',
      title: 'Baggage: RealSense D405 research setup (and why it is not the final answer)',
      body: md`The **Intel RealSense D405** is a short-range active-capable stereo depth camera. Intel's product material specifies an ideal range of roughly **7 cm to 50 cm** with high near-range accuracy.

> [!VERIFIED]
> RealSense D405 product page: ideal range 7 cm to 50 cm, depth FOV 87° × 58°, global shutter, depth resolution up to 1280 × 720, and factory Z-accuracy of ±2 % at 50 cm.

> [!ASSUMPTION]
> The 18 mm stereo baseline is the commonly quoted D400-datasheet value. Confirm it against the current datasheet revision before using it in a design calculation.

**Consequences for baggage:**
- Bags up to ~90 cm long, imaged over a belt, need mounting heights of 1–2 m to fit the field of view. That is well outside the D405's optimal range, where stereo depth error grows quadratically with distance:
$$\sigma_Z \approx \frac{Z^2}{f_{px}\, B}\,\sigma_d$$
- With an 18 mm baseline, the depth noise at 1.5 m is far larger than that of a 50–95 mm baseline camera (for example the longer-range D435/D455 class, or ToF sensors).

**What the D405 is useful for in research:**
1. Prototyping the **software pipeline** (plane calibration, segmentation, box fitting) on small-scale models or near-range tests.
2. Learning librealsense APIs (\`rs2::pipeline\`, \`rs2::align\`, \`rs2::pointcloud\`, post-processing filters) that transfer to other RealSense models.
3. Measuring how stereo depth behaves on black fabric, shiny shells and plastic wrap.

${F}python
import pyrealsense2 as rs
import numpy as np

pipe = rs.pipeline()
cfg = rs.config()
cfg.enable_stream(rs.stream.depth, 848, 480, rs.format.z16, 30)
profile = pipe.start(cfg)
depth_scale = profile.get_device().first_depth_sensor().get_depth_scale()  # metres per unit

frames = pipe.wait_for_frames()
depth = frames.get_depth_frame()
pc = rs.pointcloud()
points = pc.calculate(depth)
xyz = np.asanyarray(points.get_vertices()).view(np.float32).reshape(-1, 3)  # metres
pipe.stop()
${F}

> [!WARNING]
> Do not assume the D405 is the production solution. A production design must compare candidates on measured accuracy at the real mounting height, fill rate on worst-case bag materials, motion handling, ambient-light robustness, maintenance and cost.`,
    },
    {
      id: 'baggage-calibration',
      title: 'Baggage: conveyor plane calibration and point cloud filtering',
      body: md`**Conveyor plane calibration.** With an empty belt, capture depth, fit a plane with RANSAC (Open3D \`segment_plane\`), and store the plane $\mathbf n^T\mathbf X + d = 0$. Then define a conveyor frame: Z = plane normal (up), X = belt motion direction (from tracking a moving target or from the belt edge line), Y = Z × X.

${F}python
import open3d as o3d
pcd = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(xyz))
plane, inliers = pcd.segment_plane(distance_threshold=0.005, ransac_n=3, num_iterations=1000)
a, b, c, d = plane   # ax + by + cz + d = 0
${F}

The **height** of any point is its signed distance to the plane: $h = (\mathbf n\cdot\mathbf X + d)/\|\mathbf n\|$.

**Point cloud filtering pipeline:**
1. **Range/ROI crop** to the belt area (\`crop\` with a bounding box).
2. **Remove the belt**: keep points with $h > h_{\min}$ (for example 1–2 cm, above the belt noise level).
3. **Voxel downsampling** (\`voxel_down_sample(0.005)\`) to even out density.
4. **Statistical outlier removal** (\`remove_statistical_outlier(nb_neighbors=20, std_ratio=2.0)\`) to remove flying pixels at depth discontinuities.
5. Optionally use **RealSense post-processing filters** (decimation, spatial, temporal, hole-filling) before the point-cloud conversion. The temporal filter is unsuitable for moving objects unless the camera views a stationary bag.

> [!TROUBLESHOOT]
> "Flying pixels" (points interpolated between the bag edge and the belt) inflate width and length. Remove them with outlier filtering and with an edge-aware mask of depth discontinuities.`,
    },
    {
      id: 'baggage-segmentation',
      title: 'Baggage: object segmentation and bounding boxes (AABB, OBB, PCA, min-area rectangle)',
      body: md`**Segmentation.** After belt removal, cluster the remaining points (Open3D \`cluster_dbscan(eps=0.02, min_points=50)\`) and keep the largest cluster, or track clusters if several bags are present. On the belt, bags must be separated by gaps. Touching bags are a system-level problem (singulation), not an algorithm problem.

**Box definitions:**

| Box | Construction | Behaviour |
|---|---|---|
| **AABB** (axis-aligned) | min/max of x, y, z in the conveyor frame | Fast, but overestimates L and W for rotated bags: a 70 × 45 cm bag rotated 30° gives an AABB of $70\cos30° + 45\sin30° = 60.6 + 22.5 = 83.1$ cm by $70\sin30° + 45\cos30° = 35 + 39.0 = 74.0$ cm |
| **OBB** (oriented) | Box aligned to principal axes (Open3D \`get_oriented_bounding_box\`) | Handles rotation; 3D PCA can tilt the box if the bag shape is irregular |
| **PCA in the plane** | Eigenvectors of the 2×2 covariance of (x, y) points | Gives the dominant orientation; biased by asymmetric mass distribution (handles, wheels) |
| **Minimum-area rectangle** | \`cv::minAreaRect\` on the 2D footprint (projected points or the top-view height map) | The tightest footprint rectangle → L and W; robust and deterministic |

**Recommended approach:** project the points to the conveyor plane, compute the convex hull, use \`minAreaRect\` for L and W, and take the height from **percentiles** (below).

**Height percentiles.** $H = P_{99}(h)$ or $P_{99.5}(h)$ of the point heights instead of $\max(h)$. This rejects isolated noisy points and thin straps or handles (if policy allows). The percentile is a design parameter tied to the measurand definition.

**Volume estimation:**
- Box volume: $V_{\text{box}} = L\,W\,H$ (what airlines' size rules usually refer to).
- Occupied volume: integrate the top-view height map, $V = \sum_{\text{cells}} h_{ij}\,A_{\text{cell}}$. This assumes no overhangs, because a downward-looking sensor cannot see under them.`,
    },
    {
      id: 'baggage-sync',
      title: 'Baggage: encoder synchronisation, integration, validation and feasibility',
      body: md`**Conveyor encoder synchronisation.** The belt speed varies with load. With an encoder (for example 1 pulse per 1 mm of belt travel):
- Line-based sensors trigger per *N* pulses, which gives a constant spatial pitch.
- Area cameras: trigger when the bag reaches a photo-eye, and record the encoder count at the exposure time. For multi-shot stitching, convert the encoder deltas to belt displacement $\Delta x = \text{counts} \times$ mm/count.
- For length from a light curtain: $L = (\text{count}_{\text{exit}} - \text{count}_{\text{entry}}) \times$ mm/count.

**Robot or gantry integration** (for example handling oversized bags or relabelling): the bag pose (centre and yaw from \`minAreaRect\`) is transformed into the robot base frame through the calibrated conveyor frame. It is then shifted by the belt travel between measurement and pick, $\Delta x = $ encoder counts × scale. This is the **conveyor tracking** feature offered by most robot controllers.

**Accuracy validation:**
1. Reference objects: rigid boxes of certified dimensions (several sizes, colours: black, white, glossy).
2. Real bags measured manually with a protocol that matches the measurand definition (straps excluded or included).
3. Tests at minimum/maximum belt speed, various rotations (0–90°), positions across the belt, and ambient-light conditions.
4. Report bias and repeatability per dimension, the fill rate (fraction of valid depth points) and the failure rate (no-read).

**Cost and practical feasibility (indicative, assumption):**

| Approach | Relative cost | Strengths | Risks |
|---|---|---|---|
| Light curtains (2–3 arrays) | Medium | Robust, simple, proven | Rotation handling, silhouette-only |
| Single ToF / active stereo camera | Low–medium | Simple installation, full 3D | Dark materials, multipath, FOV vs size |
| 2–4 laser line profilers + encoder | Medium–high | Accurate, motion-native | Shadowing (needs multiple heads), laser safety class |
| Commercial dimensioning system (certified) | High | Certified for trade (legal-for-trade) | Vendor lock-in |

> [!PRINCIPLE]
> Pick the technology by the dominant risk: black fabric and motion favour laser profilers or ToF; simple compliance checks favour light curtains; research prototyping can start with RealSense devices, but the production sensor must be chosen from validated measurements.`,
    },
    {
      id: 'integration',
      title: 'PLC, robot and gantry integration',
      body: md`A measurement only creates value when the machine acts on it. The integration layer defines **handshake**, **timing**, **data transfer** and **fault handling**.

**Typical signal handshake (digital I/O or fieldbus bits):**

| Signal | Direction | Meaning |
|---|---|---|
| \`Ready\` | Vision → PLC | System configured and able to accept triggers |
| \`Trigger\` | PLC → Vision (or hardware line) | Acquire now / part in position |
| \`Busy\` | Vision → PLC | Acquisition or processing running |
| \`ResultValid\` | Vision → PLC | Result data is valid for the current part ID |
| \`OK/NOK\` | Vision → PLC | Decision bits |
| \`Ack\` | PLC → Vision | PLC has read the result; vision may clear \`ResultValid\` |
| \`Error\` + code | Vision → PLC | Fault state, diagnostic code |

${F}text
PLC:    Trigger ─┐                    ┌─ Ack ─┐
                 ▼                    │       ▼
Vision:  Ready ─ Busy ─ (process) ─ ResultValid + data ─ clear
${F}

**Data transfer options:**

| Interface | Typical use | Notes |
|---|---|---|
| Digital I/O (24 V) | Trigger, OK/NOK, strobe | Deterministic, µs-level; few bits |
| PROFINET | Siemens PLCs | Cyclic process data (RT); the vision PC/smart camera acts as an IO device with a GSDML file |
| EtherNet/IP | Rockwell / Allen-Bradley PLCs | Implicit (cyclic I/O) messaging via an EDS file |
| Modbus TCP | Simple, vendor-neutral | Register reads/writes; not real-time deterministic |
| OPC UA | Structured data, MES integration | Rich information model; not for µs-level triggers |
| Robot-specific TCP/socket protocols | Sending poses to robots | Define units, frame and Euler-angle convention explicitly |

**Encoder integration:** the encoder signal (A/B quadrature) goes to the camera, the frame grabber or the PLC. The vision result is tagged with the encoder count of the exposure so that the PLC/robot can compute where the part is now.

**Coordinate convention checklist for robots/gantries:** units (mm vs m), frame (robot base vs tool vs conveyor), rotation representation (Euler ZYX vs XYZ, quaternion), handedness, and the time stamp/encoder count of the measurement.

> [!WARNING]
> Always include a **part ID** or trigger counter in the result data. Without it, a delayed result can be applied to the wrong part, which is the most dangerous integration error in reject systems.`,
    },
  ],
  keyFormulas: [
    { label: 'Exposure limit for motion blur', tex: String.raw`t_{\exp} \leq \frac{b_{\max}\, s}{v}` },
    { label: 'Profile pitch', tex: String.raw`\Delta y = \frac{v}{f_{\text{profile}}}` },
    { label: 'Stereo depth noise', tex: String.raw`\sigma_Z \approx \frac{Z^2}{f_{px}B}\,\sigma_d` },
    { label: 'Height above conveyor plane', tex: String.raw`h = \frac{\mathbf n\cdot\mathbf X + d}{\lVert\mathbf n\rVert}` },
    { label: 'Robot-scanner point transform', tex: String.raw`\mathbf P_{b} = T_{b\leftarrow f}(t_i)\,T_{f\leftarrow s}\,\mathbf p_s` },
    { label: 'AABB of a rotated rectangle', tex: String.raw`L_{aabb} = L\cos\theta + W\sin\theta` },
    { label: 'Height-map volume', tex: String.raw`V \approx \sum_{i,j} h_{ij}\,A_{\text{cell}}` },
  ],
  workedExamples: [
    {
      title: 'Robot scanner pitch and required frequency',
      problem: md`A robot carries a laser profiler at 2500 mm/s. (a) What is the pitch at 4 kHz? (b) What frequency gives 0.2 mm pitch? (c) What position error does a 0.4 ms pose-timing error cause?`,
      solution: md`(a) $\Delta y = 2500 / 4000 = 0.625$ mm.

(b) $f = 2500 / 0.2 = 12\,500$ Hz = 12.5 kHz.

(c) $e = 2500\ \text{mm/s} \times 0.0004\ \text{s} = 1.0$ mm.

Note: (c) is larger than the pitch, so timing synchronisation dominates.`,
    },
    {
      title: 'AABB inflation for a rotated bag',
      problem: md`A bag with a 70 × 45 cm footprint lies rotated 30° to the belt axis. Compare its AABB with its true footprint.`,
      solution: md`$\cos30° = 0.866$, $\sin30° = 0.5$.

$L_{\text{aabb}} = 70(0.866) + 45(0.5) = 60.62 + 22.5 = 83.1$ cm.

$W_{\text{aabb}} = 70(0.5) + 45(0.866) = 35 + 38.97 = 74.0$ cm.

The AABB area is $83.1 \times 74.0 = 6149$ cm² vs $70 \times 45 = 3150$ cm², which is 95 % larger. \`minAreaRect\` recovers about 70 × 45 cm.`,
    },
    {
      title: 'Conveyor exposure limit',
      problem: md`The belt runs at 0.8 m/s, the sampling is 0.25 mm/px, and the allowed blur is 0.5 px. What is the maximum exposure?`,
      solution: md`$b_{\max}\,s = 0.5 \times 0.25 = 0.125$ mm.

$t = 0.125\ \text{mm} / 800\ \text{mm/s} = 1.5625 \times 10^{-4}$ s = 156 µs.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why should requirement analysis start from measurement uncertainty rather than camera resolution?', a: 'Uncertainty determines the needed sampling and optics. Starting from a camera risks choosing a resolution or FOV that cannot meet the tolerance, and discovering it only during validation.' },
    { q: 'Why is an encoder trigger preferred over time-based triggering on conveyors?', a: 'Belt speed varies. Encoder triggering ties acquisition to position, giving constant spatial pitch and repeatable part position.' },
    { q: 'Why can the D405 be a good research tool but a poor production choice for baggage?', a: 'It is optimised for short range (~7–50 cm) with an 18 mm baseline. At the 1–2 m distances needed for baggage, stereo depth noise (which grows with Z²/B) becomes large.' },
    { q: 'Why use a height percentile instead of max height?', a: 'Max height is dominated by noise points, flying pixels and straps. A percentile matches a robust, defined measurand.' },
    { q: 'What dominates the accuracy of a fast robot-mounted scanner?', a: 'Usually the synchronisation between robot pose and profile timestamp, plus robot path accuracy, rather than sensor resolution.' },
    { q: 'What must every vision result sent to a PLC include?', a: 'A part ID or trigger counter (and ideally an encoder count) so the result is applied to the correct part.' },
  ],
  exercises: [
    {
      title: 'Design review: baggage dimensioner',
      task: md`Write a one-page comparison of a light-curtain system and a laser-profiler system for a belt at 0.5 m/s with bags up to 100 × 60 × 50 cm and ±1 cm target accuracy. Include sensor layout, encoder use, algorithm for L/W/H, failure modes on black and glossy bags, and a validation plan.`,
      hint: md`Compute the profile rate for a 5 mm pitch (100 Hz at 0.5 m/s), the light curtain beam pitch needed for ±1 cm, and how rotation is handled in each case.`,
    },
    {
      title: 'Bandwidth plan for your own line',
      task: md`Take a real machine at your company. List every camera, resolution, pixel format and frame rate. Compute per-interface and total bandwidth with the calculators, then identify the bottleneck and the headroom.`,
    },
  ],
  quiz: [
    { q: 'A robot at 2500 mm/s with a 5 kHz profile rate yields a pitch of:', options: ['0.05 mm', '0.5 mm', '5 mm', '2 mm'], answer: 1, explanation: '2500/5000 = 0.5 mm.' },
    { q: 'Which bounding method gives the tightest 2D footprint for a rotated bag?', options: ['AABB', 'Minimum-area rectangle', 'Bounding sphere', 'Max height'], answer: 1, explanation: 'minAreaRect finds the rotated rectangle of minimum area.' },
    { q: 'Four 5 MP Mono8 cameras at 30 fps on a single 1 GbE link is:', options: ['Fine', 'Fine with jumbo frames', 'Impossible: each camera alone needs ~150 MB/s', 'Fine with compression off'], answer: 2, explanation: 'Usable GigE is ~115–118 MB/s.' },
    { q: 'Which approach is most robust to black fabric and glossy surfaces for silhouette dimensions?', options: ['Passive stereo', 'Light curtains', 'Template matching', 'Colour thresholding'], answer: 1, explanation: 'Light curtains measure beam interruption, independent of colour or texture.' },
    { q: 'The temporal post-processing filter on a depth camera is risky for:', options: ['Stationary scenes', 'Moving objects', 'Calibration', 'Plane fitting'], answer: 1, explanation: 'It averages over time and smears moving surfaces.' },
    { q: 'Which signal confirms that the PLC has read the vision result?', options: ['Ready', 'Busy', 'Ack', 'Trigger'], answer: 2, explanation: 'Ack completes the handshake.' },
    { q: 'Why associate multi-camera frames by trigger counter?', options: ['It is faster', 'Arrival order varies per camera and transport', 'Timestamps are not available', 'SDKs require it'], answer: 1, explanation: 'The trigger ID is the invariant link between frames of the same event.' },
  ],
  flashcards: [
    { front: 'Requirement-first design order', back: 'Uncertainty → sampling (µm/px) → FOV & sensor → lens → illumination → interface.' },
    { front: 'Profile pitch', back: 'Δy = v / f_profile.' },
    { front: 'Robot scanner accuracy driver', back: 'Pose–profile time synchronisation and robot path accuracy.' },
    { front: 'AABB vs OBB', back: 'AABB is aligned to the frame axes (inflated by rotation); OBB is aligned to the object (PCA or minimum-area).' },
    { front: 'Height percentile', back: 'A robust height (e.g. P99) that rejects noise points and thin straps.' },
    { front: 'Conveyor tracking', back: 'A robot feature that shifts the target pose by the belt travel measured by an encoder.' },
    { front: 'D405 ideal range', back: '≈ 7–50 cm (short range); 18 mm baseline. Check the datasheet.' },
    { front: 'Result handshake', back: 'Trigger → Busy → ResultValid + data + part ID → Ack → clear.' },
    { front: 'Flying pixels', back: 'Spurious depth points between foreground edges and the background; they inflate dimensions.' },
    { front: 'Light-curtain length', back: 'L = encoder counts during interruption × mm per count.' },
  ],
  glossary: [
    { term: 'Light curtain (measuring)', definition: 'An array of emitter/receiver beams reporting which beams are interrupted, used for silhouette dimensions.' },
    { term: 'Hand–eye calibration', definition: 'Estimation of the fixed transform between a robot flange and a sensor mounted on it.' },
    { term: 'Conveyor frame', definition: 'A coordinate frame with Z normal to the belt plane and X along the belt motion.' },
    { term: 'AABB', definition: 'Axis-aligned bounding box: min/max extents along fixed frame axes.' },
    { term: 'OBB', definition: 'Oriented bounding box aligned with the principal axes of an object.' },
    { term: 'PCA', definition: 'Principal component analysis: eigen-decomposition of the point covariance to find dominant directions.' },
    { term: 'DBSCAN', definition: 'Density-based clustering that groups points with enough neighbours within a radius eps.' },
    { term: 'Fill rate', definition: 'Fraction of pixels or points with valid depth in a depth image.' },
    { term: 'GSDML / EDS', definition: 'Device description files for PROFINET (GSDML) and EtherNet/IP (EDS) integration.' },
    { term: 'Singulation', definition: 'Ensuring objects on a conveyor are separated so that each is measured individually.' },
  ],
  references: [
    { title: 'Intel RealSense Depth Camera D405 product page', url: 'https://www.intelrealsense.com/depth-camera-d405/', kind: 'datasheet' },
    { title: 'Intel RealSense D400 series datasheet', url: 'https://www.intelrealsense.com/wp-content/uploads/2023/07/Intel-RealSense-D400-Series-Datasheet-July-2023.pdf', kind: 'datasheet' },
    { title: 'librealsense (RealSense SDK 2.0) on GitHub', url: 'https://github.com/IntelRealSense/librealsense', kind: 'documentation' },
    { title: 'Open3D: Point cloud tutorial (plane segmentation, DBSCAN, bounding boxes)', url: 'https://www.open3d.org/docs/release/tutorial/geometry/pointcloud.html', kind: 'documentation' },
    { title: 'OpenCV: minAreaRect and structural analysis', url: 'https://docs.opencv.org/4.x/d3/dc0/group__imgproc__shape.html', kind: 'documentation' },
    { title: 'SinceVision 3D line laser profilers', url: 'https://www.sincevision.com/', kind: 'datasheet' },
    { title: 'PROFINET technology overview (PI International)', url: 'https://www.profibus.com/technology/profinet', kind: 'documentation' },
    { title: 'ODVA EtherNet/IP', url: 'https://www.odva.org/technology-standards/key-technologies/ethernet-ip/', kind: 'standard' },
  ],
};

export default chapter;
