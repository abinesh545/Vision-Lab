import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm14',
  module: 14,
  title: 'FPS, Exposure and Acquisition',
  description:
    'How a frame is born in time: exposure, readout, transmission, triggering, ROI, binning, buffering, latency and the overlap between pipeline stages.',
  domain: 'Acquisition & Bandwidth',
  difficulty: 'Intermediate',
  readingMinutes: 45,
  prerequisites: ['m06', 'm07', 'm11'],
  related: ['m15', 'm16', 'm17', 'm21', 'm23'],
  calculators: ['fps-interval', 'motion-blur', 'bandwidth', 'raw-size', 'laser-frequency'],
  simulators: ['bandwidth-pipeline', 'sensor'],
  summary: String.raw`A camera does not "take a picture" in one instant. Every frame passes through a **timeline**: the pixels integrate light (exposure), the sensor reads the accumulated charge out row by row or all at once (readout), the camera moves the digitised data through its frame buffer and interface (transmission), and the host receives, processes and possibly stores it. The **frame rate** is limited by the *slowest stage that cannot overlap* with the others, not by the exposure alone.

This chapter builds the timing model bottom-up: from the electrical meaning of exposure, through sensor readout time, to triggering, synchronisation, ROI/binning/decimation and frame buffering. It ends with latency vs throughput and a troubleshooting method for dropped frames and motion blur.`,
  sections: [
    {
      id: 'frame-timeline',
      title: 'The frame timeline: what actually happens during one frame',
      body: String.raw`Consider a single frame acquired by an industrial CMOS camera. Internally, the following stages occur:

| Stage | Where it happens | What physically/electrically happens | Output |
|---|---|---|---|
| 1. Reset | Pixel array | Photodiode charge is cleared to a reference level | Empty pixel wells |
| 2. Exposure (integration) | Photodiode | Photons create electron–hole pairs; electrons accumulate | Charge per pixel |
| 3. Charge-to-voltage | Pixel / column circuit | Charge on the sense node produces a voltage | Analog voltage |
| 4. Readout + ADC | Column ADCs / readout chain | Rows are addressed, sampled, digitised | Digital codes (e.g. 12-bit) |
| 5. Formatting | FPGA / ISP | Pixel format packing, optional processing, timestamps | Frame in camera buffer |
| 6. Transmission | Interface controller + PHY | Packetisation, encoding, serialisation over the cable | Bits on the wire |
| 7. Host reception | Host controller + DMA | Packets reassembled into host RAM buffers | Buffer in host RAM |
| 8. Delivery | Driver + SDK | Buffer handed to the application (callback/queue) | Image object |

The quantities we care about are durations:

- $t_{exp}$ — exposure (integration) time
- $t_{read}$ — sensor readout time (time to digitise the whole active area)
- $t_{tx}$ — transmission time (frame size / usable link throughput)
- $t_{proc}$ — host processing time per frame

> [!PRINCIPLE]
> The **frame period** $T = 1/\text{FPS}$ is the time between the starts of successive frames. A sustained frame rate is only possible if *every* stage can, on average, complete its work for one frame within $T$ — either because the stages overlap (pipelining) or because their sum fits within $T$.`,
    },
    {
      id: 'fps-and-interval',
      title: 'Frames per second and acquisition interval',
      body: String.raw`**Frames per second (FPS)** is the rate at which frames are produced. The **acquisition interval** (frame period) is its reciprocal:

$$T = \frac{1}{f_{fps}}$$

| FPS | Frame period |
|---|---|
| 10 | 100 ms |
| 30 | 33.33 ms |
| 60 | 16.67 ms |
| 120 | 8.333 ms |
| 1000 | 1 ms |

Why it matters:

1. **Throughput** — the number of parts inspected per second cannot exceed the FPS (if one frame per part).
2. **Bandwidth** — data rate = frame size × FPS (Module 15).
3. **Processing budget** — the host has at most $T$ per frame on average, or a queue grows.
4. **Motion** — the distance an object travels between frames is $v \cdot T$.

> [!MISCONCEPTION]
> "The datasheet says 60 fps, so my system will run at 60 fps." The datasheet maximum is usually measured at full resolution, a specific pixel format (often 8-bit), minimum exposure, and a specific interface with no other devices. Increasing exposure time, using 12-bit formats, sharing a USB controller, or enabling on-camera processing can all lower the achievable rate.`,
    },
    {
      id: 'exposure',
      title: 'Exposure and integration time',
      body: String.raw`**Exposure time** (integration time) is the interval during which the photodiode is allowed to accumulate photo-generated charge. Physically:

$$N_e = \eta \cdot \Phi \cdot A_{pix} \cdot t_{exp}$$

where $\eta$ is quantum efficiency, $\Phi$ the photon flux density on the pixel (photons/(µm²·s)), $A_{pix}$ the light-sensitive area and $t_{exp}$ the exposure time. Doubling exposure doubles the collected signal (until full well).

**Inputs:** light flux, exposure setting. **Output:** charge per pixel → voltage → digital code.

Engineering trade-offs:

| Longer exposure | Shorter exposure |
|---|---|
| More signal, better shot-noise SNR ($\text{SNR}\propto\sqrt{N_e}$) | Less motion blur |
| More motion blur | Needs more light (strobe, brighter LEDs) |
| More dark current accumulated | Gain may be raised → amplifies noise |
| May limit maximum FPS | Enables higher FPS |

> [!PRINCIPLE]
> Prefer adding **light** over adding **gain**. Gain amplifies signal *and* noise already present; extra photons improve the true SNR.

**Exposure vs frame period.** In non-overlapped mode, $T \ge t_{exp} + t_{read}$. In overlapped mode (common for global-shutter CMOS), exposure of frame $n+1$ can occur while frame $n$ is being read out, so $T \ge \max(t_{exp}, t_{read})$ approximately (plus small sensor-specific overheads).`,
    },
    {
      id: 'readout-time',
      title: 'Sensor readout time',
      body: String.raw`Readout is the process of converting the charge held in each pixel into digital values. In a modern CMOS sensor, **one row at a time** (or a few rows) is connected to an array of column ADCs. The time to read one row is the **line time** $t_{line}$. Then:

$$t_{read} \approx N_{rows} \cdot t_{line}$$

Consequences:

- **Reducing the number of rows (vertical ROI)** directly shortens readout and raises the maximum FPS.
- **Reducing columns (horizontal ROI)** often does *not* raise FPS proportionally, because the column ADCs work in parallel; it mainly reduces data volume.
- **Higher ADC bit depth** may increase line time on some sensors (more conversion steps for ramp ADCs).

> [!MODEL]
> $t_{read} = N_{rows} \cdot t_{line}$ is a simplified model. Real sensors add frame overhead (blanking lines, dummy rows) and may read multiple rows in parallel. Use the camera's own maximum-FPS calculation (often exposed as a GenICam feature such as AcquisitionFrameRate limits) for decisions.

**Global vs rolling shutter readout.** In a global-shutter sensor, all pixels stop integrating at the same time and their charge is held in an in-pixel storage node until it is read. In a rolling-shutter sensor, each row's exposure window is shifted by $t_{line}$ relative to the previous row, so the top and bottom of the image are captured at different instants — which skews moving objects.`,
    },
    {
      id: 'transmission-time',
      title: 'Frame transmission time',
      body: String.raw`Once a frame is in the camera's buffer, it must travel over the interface:

$$t_{tx} = \frac{S_{frame}\,[\text{bits}]}{R_{usable}\,[\text{bit/s}]}$$

Example: a 5 MP Mono8 frame is $5\times10^6$ bytes $=4\times10^7$ bits. Over a GigE link with an assumed usable payload of ~115 MB/s (≈ 920 Mb/s):

$$t_{tx} = \frac{4\times10^{7}}{9.2\times10^{8}} \approx 43.5\ \text{ms}$$

So the interface alone limits this camera to about 23 fps, regardless of how fast the sensor is.

> [!ASSUMPTION]
> "Usable payload ≈ 115 MB/s on GigE" is a typical figure for GigE Vision with jumbo frames; the exact value depends on packet size, inter-packet delay, the NIC and the host. Always measure.

**Where transmission sits in the pipeline:** most industrial cameras transmit frame $n$ while exposing/reading frame $n+1$, so the long-run frame rate is limited by $\max(t_{exp}, t_{read}, t_{tx})$ if the frame buffer is large enough to absorb short-term differences.`,
    },
    {
      id: 'pipeline-overlap',
      title: 'How acquisition, readout, processing and transmission overlap',
      body: String.raw`Industrial imaging is a **pipeline**. Each stage operates on a different frame at the same time:

| Time slot | Sensor exposing | Sensor reading | Interface sending | Host processing |
|---|---|---|---|---|
| 1 | F1 | — | — | — |
| 2 | F2 | F1 | — | — |
| 3 | F3 | F2 | F1 | — |
| 4 | F4 | F3 | F2 | F1 |

In the steady state:

$$f_{max} \approx \frac{1}{\max(t_{exp},\ t_{read},\ t_{tx},\ t_{proc})}$$

while the **latency** for a single frame (from start of exposure to result) is approximately the *sum*:

$$L \approx t_{exp} + t_{read} + t_{tx} + t_{queue} + t_{proc}$$

> [!PRINCIPLE]
> Pipelining raises **throughput** but does not reduce **latency**. A 4-stage pipeline at 50 fps can deliver 50 results/s, while each result may still be 60–80 ms old.

**Bottleneck identification:** the stage with the largest per-frame time sets the frame rate. Buffers placed *before* a slow stage fill up; buffers *after* it starve. Use the **Bandwidth pipeline simulator** to see queue build-up.`,
    },
    {
      id: 'motion-blur',
      title: 'Motion blur',
      body: String.raw`If an object moves at speed $v$ during the exposure, its image is smeared over a distance:

$$b_{object} = v \cdot t_{exp} \qquad b_{px} = \frac{v \cdot t_{exp}}{s_{obj}}$$

where $s_{obj}$ is the object-space pixel size (mm/px).

**Example:** conveyor at $v=500$ mm/s, exposure $t_{exp}=1$ ms, object-space pixel size $0.05$ mm/px:

$$b = 500 \times 0.001 = 0.5\ \text{mm} \Rightarrow \frac{0.5}{0.05} = 10\ \text{px}$$

Ten pixels of blur makes edge measurement unreliable. A common rule of thumb is to keep blur **below 1 px** (or below 0.5 px for subpixel metrology). Rearranging:

$$t_{exp,max} = \frac{b_{px,max}\cdot s_{obj}}{v} = \frac{1 \times 0.05}{500} = 100\ \mu\text{s}$$

Solutions: shorter exposure with **strobed** high-intensity light, global shutter, or tracking the motion (TDI / line-scan).

> [!MISCONCEPTION]
> A short strobe pulse inside a longer exposure also freezes motion: the effective exposure is the **overlap** between the light pulse and the integration window (assuming ambient light is negligible).`,
    },
    {
      id: 'triggering',
      title: 'Free-running, software and hardware triggering',
      body: String.raw`**Free-running (continuous) acquisition:** the camera generates frames on its internal clock at a configured rate. Simple, but frames are not aligned to events (a part may be captured anywhere in its travel).

**Software trigger:** the application sends a command (e.g. GenICam TriggerSoftware via the control channel). Path: application → SDK → driver → USB/Ethernet → camera firmware → sensor. The latency is variable (**jitter** in the ms range on a non-real-time OS) because it goes through the OS scheduler, the bus and firmware.

**Hardware trigger:** an electrical edge on an opto-isolated or GPIO input (from a photoelectric sensor, PLC output or encoder) is detected by camera logic (often an FPGA) which starts exposure. Latency is typically in the µs range and jitter very small.

| Mode | Typical latency | Jitter | Use case |
|---|---|---|---|
| Free-run | n/a | n/a | Live view, continuous web inspection |
| Software | ms | ms (OS dependent) | Lab testing, slow processes |
| Hardware | µs | sub-µs to µs | Conveyors, robots, multi-camera sync |

> [!VERIFIED]
> The GenICam Standard Features Naming Convention (SFNC) defines standard feature names such as TriggerMode, TriggerSource, TriggerActivation, TriggerDelay, ExposureMode and AcquisitionFrameRate. Manufacturers map these to their hardware; the exact availability and limits are camera-specific.

**Trigger delay:** a programmable delay between the trigger edge and the start of exposure, used to compensate for the distance between a photo-sensor and the camera's field of view: $t_{delay} = d/v$.`,
    },
    {
      id: 'synchronisation',
      title: 'Frame synchronisation and multi-camera timing',
      body: String.raw`Multiple cameras looking at the same object must expose at the **same instant** (stereo, multi-view measurement) or at a **known offset**. Methods:

1. **Common hardware trigger** — one signal wired to all trigger inputs. Simplest and most deterministic.
2. **Master/slave** — one camera's strobe/exposure-active output triggers the others.
3. **Precision Time Protocol (IEEE 1588)** — GigE Vision cameras can synchronise clocks over Ethernet and schedule actions (e.g. GigE Vision "action commands") at a common time.
4. **Encoder-based triggering** — frames are triggered per distance travelled, not per time (Module 21).

Timestamps: most industrial cameras attach a timestamp (camera clock ticks) to each frame. Comparing timestamps reveals drift, dropped frames (gaps > T) and jitter.

> [!TROUBLESHOOT]
> If two "synchronised" cameras disagree on the position of a moving object, compare their frame timestamps and exposure start times. Different exposure settings or trigger delays shift the effective sampling instant (centre of exposure).`,
    },
    {
      id: 'roi-binning-decimation',
      title: 'Region of Interest, binning and decimation',
      body: String.raw`These three features reduce the amount of data per frame and can raise frame rate.

**Region of Interest (ROI / AOI):** only a rectangular sub-area is read out. Vertical reduction shortens readout time on most CMOS sensors; horizontal reduction mostly reduces data.

**Binning:** combines adjacent pixels into one *super-pixel*. On CCDs, charge binning sums charge before readout (better SNR — read noise added once). On most CMOS sensors, binning is digital (summing or averaging after the ADC) — reduces data but the SNR gain is smaller because each pixel contributed its own read noise. 2×2 binning reduces resolution by 2 in each direction and data by 4.

**Decimation (subsampling/skipping):** reads only every $n$th row/column. Reduces data and readout time without improving SNR; causes aliasing of fine detail.

| Technique | Resolution | Data | SNR | FPS |
|---|---|---|---|---|
| ROI | Same pixel size, smaller field | ↓ | same | ↑ (vertical) |
| Binning 2×2 | ½ × ½ | ÷4 | ↑ | often ↑ |
| Decimation 2×2 | ½ × ½ | ÷4 | same | often ↑ |

> [!WARNING]
> Changing binning or decimation changes the **effective pixel size** and invalidates your calibration (mm/px, intrinsic parameters). Recalibrate or scale intrinsics explicitly.`,
    },
    {
      id: 'buffers-and-drops',
      title: 'Frame buffers, dropped frames and their causes',
      body: String.raw`A **frame buffer** is memory that holds complete or partial frames while the next stage is busy. There are buffers on both sides:

- **Camera-side** (DRAM attached to an FPGA/SoC): absorbs bursts when the link is momentarily slower; required for packet resend in GigE Vision.
- **Host-side** (driver/SDK buffers in RAM, filled by DMA): absorbs variations in application processing time.

A frame is **dropped** when a buffer has no free slot. Typical causes:

1. **Link bottleneck** — generation rate > usable link throughput (camera buffer overflows).
2. **Host bottleneck** — processing slower than FPS (host queue full; SDK discards oldest/newest depending on policy).
3. **Packet loss** — network congestion or NIC interrupt starvation causing incomplete frames.
4. **USB scheduling** — shared host controller, power-saving states, poor cables.

The queue grows at the rate difference:

$$\frac{dQ}{dt} = f_{in} - f_{out} \quad \Rightarrow \quad t_{overflow} = \frac{N_{buffers}}{f_{in} - f_{out}}$$

**Example:** camera at 60 fps, processing at 50 fps, 20 host buffers: $t = 20/(60-50) = 2$ s until drops begin.

> [!TROUBLESHOOT]
> Use the SDK's statistics (lost frames, incomplete frames, resend requests, buffer underruns) to distinguish link drops from host drops. Camera-side frame counters with gaps but no incomplete buffers point to host-side drops; incomplete buffers point to the link.`,
    },
    {
      id: 'latency-throughput',
      title: 'Acquisition latency vs throughput',
      body: String.raw`**Throughput** = results per second. **Latency** = time from the physical event to the result being available (e.g. to the PLC).

$$L_{total} = t_{trig} + t_{delay} + t_{exp} + t_{read} + t_{tx} + t_{host\,queue} + t_{proc} + t_{io}$$

For a reject gate positioned at distance $d$ downstream on a conveyor moving at $v$, the decision must arrive before $d/v$. Latency — not FPS — determines whether this is possible.

Ways to reduce latency:

- Hardware trigger instead of software trigger.
- Shorter exposure (more light).
- ROI to reduce readout and transmission.
- Higher-bandwidth interface; avoid deep queues (process the newest frame).
- Real-time I/O (fieldbus or digital I/O) for the result.

> [!PRINCIPLE]
> Deep buffers protect against drops but increase worst-case latency. For control loops (robot guidance), prefer small queues and "latest frame" policies; for inspection logging, prefer larger queues.`,
    },
    {
      id: 'engineering-selection',
      title: 'Selecting and configuring acquisition parameters',
      body: String.raw`A practical order of decisions:

1. From motion speed and required pixel size, compute **maximum exposure** (motion blur ≤ 0.5–1 px).
2. From part rate and timing, choose **trigger mode** and FPS; compute the **frame period**.
3. Check that sensor **readout** fits: use the camera's max-FPS at the chosen ROI.
4. Compute **data rate** and check against **usable** interface throughput (Module 15).
5. Estimate host processing time; ensure average $t_{proc} < T$ with margin.
6. Size buffers to absorb jitter; compute worst-case latency.
7. Choose illumination intensity/strobe to give adequate SNR at that exposure.

> [!TROUBLESHOOT]
> **Symptom checklist:** blurred edges → exposure too long or rolling-shutter skew; frame rate lower than set → exposure or bandwidth limit (check the camera's resulting frame rate feature); periodic drops → host processing spikes (GC pauses, disk writes); intermittent incomplete frames → link/packet problems.`,
    },
  ],
  keyFormulas: [
    { label: 'Frame period', tex: String.raw`T = \frac{1}{f_{fps}}` },
    { label: 'Pipelined maximum frame rate', tex: String.raw`f_{max} \approx \frac{1}{\max(t_{exp}, t_{read}, t_{tx}, t_{proc})}` },
    { label: 'Readout time (simplified)', tex: String.raw`t_{read} \approx N_{rows}\, t_{line}` },
    { label: 'Transmission time', tex: String.raw`t_{tx} = \frac{S_{frame}}{R_{usable}}` },
    { label: 'Motion blur in pixels', tex: String.raw`b_{px} = \frac{v\, t_{exp}}{s_{obj}}` },
    { label: 'Time to buffer overflow', tex: String.raw`t_{overflow} = \frac{N_{buf}}{f_{in} - f_{out}}` },
    { label: 'Trigger delay for offset sensor', tex: String.raw`t_{delay} = \frac{d}{v}` },
  ],
  workedExamples: [
    {
      title: 'Maximum exposure for a moving conveyor',
      problem: String.raw`A conveyor moves at 800 mm/s. The camera images a 40 mm wide field on 2048 pixels. Allow at most 0.5 px of motion blur. What is the maximum exposure time?`,
      solution: String.raw`1. Object-space pixel size: $s = 40/2048 = 0.01953$ mm/px.
2. Allowed blur distance: $0.5 \times 0.01953 = 0.009766$ mm.
3. $t_{exp,max} = 0.009766 / 800 = 1.221\times10^{-5}$ s $\approx 12.2\ \mu$s.

> [!CALCULATED]
> About **12 µs** — requires strobed, high-intensity illumination.`,
    },
    {
      title: 'Which stage limits the frame rate?',
      problem: String.raw`A 5 MP Mono8 global-shutter camera: exposure 5 ms, readout 13 ms, overlapped exposure, link usable throughput 380 MB/s (USB 5Gbps, assumed), host processing 12 ms/frame. What is the maximum sustained frame rate and what limits it?`,
      solution: String.raw`- Frame size: $5\times10^6$ B.
- $t_{tx} = 5\times10^6 / 380\times10^6 = 13.16$ ms.
- Stage times: exposure 5 ms, readout 13 ms, transmission 13.16 ms, processing 12 ms.
- $f_{max} = 1/13.16\ \text{ms} \approx 76$ fps.

> [!CALCULATED]
> Transmission (13.16 ms) narrowly beats readout (13 ms) as the bottleneck; the system sustains ≈ **76 fps**. Single-frame latency ≈ 5 + 13 + 13.2 + 12 ≈ 43 ms plus queueing.`,
    },
    {
      title: 'Buffer overflow time',
      problem: String.raw`A camera runs at 100 fps; the host occasionally slows to 70 fps during database writes lasting 0.5 s. The SDK has 16 buffers. Will frames be dropped?`,
      solution: String.raw`Queue growth rate: $100 - 70 = 30$ frames/s. Over 0.5 s the queue grows by $30 \times 0.5 = 15$ frames, which is less than 16 buffers — **no drops**, but only 1 buffer of margin. A 0.6 s stall would add 18 frames → drops. Increase buffers or move writes to a separate thread.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does reducing vertical ROI usually increase frame rate more than reducing horizontal ROI?', a: 'CMOS sensors read rows sequentially using parallel column ADCs; readout time scales with the number of rows, while the number of columns mostly affects data volume.' },
    { q: 'What is the difference between latency and throughput in a pipelined acquisition system?', a: 'Throughput is set by the slowest stage (max of stage times); latency is approximately the sum of all stage times plus queueing.' },
    { q: 'Why does hardware triggering have lower jitter than software triggering?', a: 'The electrical edge is detected directly by camera logic, bypassing the OS scheduler, driver stack, bus scheduling and firmware command parsing.' },
    { q: 'How can a short strobe freeze motion even if the exposure window is longer?', a: 'With negligible ambient light, only the photons during the strobe pulse are collected; the effective exposure is the overlap of the pulse and the integration window.' },
    { q: 'Why must calibration be redone after enabling binning?', a: 'Binning changes the effective pixel size and the image coordinates, so mm/px scales and camera intrinsics change.' },
    { q: 'Name two causes of dropped frames and how to distinguish them.', a: 'Link bottleneck/packet loss (incomplete frames, resend counters) vs host processing bottleneck (complete frames missing, host queue full).' },
  ],
  exercises: [
    {
      title: 'Timing budget for a reject gate',
      task: String.raw`Parts move at 1.2 m/s. A reject air-jet is 300 mm downstream from the camera's optical axis. The camera exposure is 200 µs, readout 8 ms, transmission 10 ms, processing 25 ms, PLC I/O 5 ms. Is there enough time? What is the margin?`,
      hint: String.raw`Available time = 0.3/1.2 = 250 ms. Latency ≈ 0.2 + 8 + 10 + 25 + 5 = 48.2 ms (plus queueing). Margin ≈ 200 ms.`,
    },
    {
      title: 'Measure your real frame period',
      task: String.raw`Using your camera SDK, log the camera timestamp and host arrival time for 1000 frames. Plot the frame-to-frame difference. Identify the nominal period, jitter and any gaps (dropped frames).`,
    },
  ],
  quiz: [
    { q: 'A camera runs at 40 fps. What is the frame period?', options: ['4 ms', '25 ms', '40 ms', '2.5 ms'], answer: 1, explanation: 'T = 1/40 = 0.025 s = 25 ms.' },
    { q: 'Which change most directly shortens CMOS readout time?', options: ['Reducing the number of columns', 'Reducing the number of rows', 'Lowering gain', 'Using a longer exposure'], answer: 1, explanation: 'Readout is row-sequential: fewer rows means fewer line times.' },
    { q: 'Object moves at 250 mm/s, exposure 2 ms, pixel size 0.1 mm. Blur?', options: ['0.5 px', '2 px', '5 px', '50 px'], answer: 2, explanation: '250 × 0.002 = 0.5 mm; 0.5/0.1 = 5 px.' },
    { q: 'Pipelining stages mainly improves:', options: ['Latency', 'Throughput', 'Exposure', 'Quantum efficiency'], answer: 1, explanation: 'Stages work on different frames simultaneously, so results per second increase; each frame still traverses all stages.' },
    { q: 'Typical hardware trigger jitter is in the range of:', options: ['Seconds', 'Tens of milliseconds', 'Microseconds or below', 'Minutes'], answer: 2, explanation: 'The edge is handled by dedicated logic, giving µs-level determinism.' },
    { q: 'CMOS digital 2×2 binning reduces data by:', options: ['2×', '4×', '8×', 'Not at all'], answer: 1, explanation: 'Four pixels become one.' },
    { q: 'Host buffers: 10, inflow 50 fps, outflow 45 fps. Time to overflow from empty?', options: ['0.2 s', '2 s', '5 s', '10 s'], answer: 1, explanation: '10 / (50 − 45) = 2 s.' },
    { q: 'Rolling-shutter skew is caused by:', options: ['ADC quantisation', 'Rows exposed at different times', 'Lens distortion', 'Bayer interpolation'], answer: 1, explanation: 'Each row starts integration one line time after the previous.' },
  ],
  flashcards: [
    { front: 'Frame period', back: 'T = 1/FPS; time between starts of consecutive frames.' },
    { front: 'Exposure (integration) time', back: 'Interval during which photodiodes accumulate photo-generated charge.' },
    { front: 'Readout time', back: 'Time to convert all rows of the active area to digital values; ≈ rows × line time.' },
    { front: 'Pipeline throughput limit', back: 'f_max ≈ 1/max(stage times).' },
    { front: 'Latency', back: 'Event-to-result time; ≈ sum of stage times + queueing.' },
    { front: 'Motion blur (px)', back: 'v · t_exp / object pixel size.' },
    { front: 'Hardware trigger', back: 'Electrical edge at a camera input starts exposure with µs latency and low jitter.' },
    { front: 'Binning vs decimation', back: 'Binning combines pixels (can improve SNR); decimation skips pixels (no SNR gain, aliasing).' },
    { front: 'Trigger delay', back: 'Programmable delay between trigger and exposure; d/v for an offset sensor.' },
    { front: 'Dropped frame', back: 'A frame discarded because no buffer slot was available or it arrived incomplete.' },
  ],
  glossary: [
    { term: 'Acquisition interval', definition: 'Time between successive frame acquisitions (frame period).' },
    { term: 'Line time', definition: 'Time for a CMOS sensor to read and digitise one row.' },
    { term: 'Overlapped exposure', definition: 'Mode where the next exposure runs while the previous frame is read out.' },
    { term: 'Free-running', definition: 'Acquisition driven by the camera’s internal timer without external trigger.' },
    { term: 'ROI / AOI', definition: 'Region/Area of Interest: a sub-window of the sensor that is read out.' },
    { term: 'Binning', definition: 'Combining neighbouring pixels into one output pixel.' },
    { term: 'Decimation', definition: 'Skipping pixels or rows to reduce resolution and data.' },
    { term: 'Jitter', definition: 'Variation of a timing interval around its nominal value.' },
    { term: 'Timestamp', definition: 'Camera-clock value attached to a frame, used to measure timing and detect gaps.' },
    { term: 'PTP (IEEE 1588)', definition: 'Precision Time Protocol for synchronising clocks over Ethernet.' },
  ],
  references: [
    { title: 'GenICam Standard Features Naming Convention (SFNC) — EMVA', url: 'https://www.emva.org/standards-technology/genicam/genicam-downloads/', kind: 'standard' },
    { title: 'EMVA 1288 Standard for Characterization of Image Sensors and Cameras', url: 'https://www.emva.org/standards-technology/emva-1288/', kind: 'standard' },
    { title: 'GigE Vision standard — A3 (Association for Advancing Automation)', url: 'https://www.automate.org/vision/vision-standards/vision-standards-gige-vision', kind: 'standard' },
    { title: 'IEEE 1588 Precision Time Protocol', url: 'https://standards.ieee.org/ieee/1588/6825/', kind: 'standard' },
    { title: 'Teledyne Vision Solutions — Global vs rolling shutter (learning centre)', url: 'https://www.teledynevisionsolutions.com/learn/learning-center/', kind: 'article' },
  ],
};

export default chapter;
