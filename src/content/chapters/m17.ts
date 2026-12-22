import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm17',
  module: 17,
  title: 'Industrial Camera Internal Hardware',
  description:
    'What is inside an industrial camera: sensor, ADC, ISP, FPGA/SoC, memory, firmware, clocks, GPIO, I²C/SPI, MIPI CSI-2, interface controllers, PHYs, power and thermal — with the Intel RealSense Vision Processor D4 as a case study.',
  domain: 'Camera Hardware & Interfaces',
  difficulty: 'Advanced',
  readingMinutes: 55,
  prerequisites: ['m06', 'm07', 'm09', 'm14'],
  related: ['m18', 'm19', 'm20', 'm23'],
  calculators: ['mipi-lane', 'bandwidth', 'fps-interval'],
  simulators: ['sensor', 'bandwidth-pipeline'],
  summary: String.raw`An industrial camera is a small embedded computer specialised for one task: convert light into a stream of correctly timed, correctly formatted digital frames and push them through a standard interface. The **sensor** (usually with on-chip ADCs) produces digital pixel data over a high-speed serial link (MIPI CSI-2, LVDS/SLVS-EC or sub-LVDS). A **processing device** — FPGA, ASIC, SoC or dedicated vision processor — receives the data, applies corrections, formats it, buffers it in **DRAM**, and hands it to an **interface controller** (USB, Ethernet MAC, CoaXPress) whose **PHY** drives the cable. A **microcontroller or soft CPU** runs firmware that implements the control protocol (GenICam registers), configures the sensor over **I²C/SPI**, manages **GPIO triggers/strobes**, and monitors **power and temperature**.

The second half of the chapter studies the **Intel RealSense Vision Processor D4**, distinguishing what Intel's datasheet states from general architecture reasoning.`,
  sections: [
    {
      id: 'block-diagram',
      title: 'Generic block diagram of an industrial camera',
      body: String.raw`| Block | Main function | Input | Output |
|---|---|---|---|
| Lens mount + optical filter | Holds lens at flange distance; IR-cut/protective glass | Light | Focused light |
| Image sensor | Photon → charge → voltage → digital (on-chip ADC) | Light, control registers, clocks | Serial pixel data (MIPI/LVDS/SLVS-EC) |
| FPGA / ASIC / SoC | Deserialise, correct, format, timestamp, buffer | Sensor data | Formatted frames to interface controller |
| DRAM | Frame buffer for bursts, resend, processing | Frames | Frames |
| Flash | Firmware, FPGA bitstream, user sets, calibration data | — | Boot images, parameters |
| MCU / CPU core | Control protocol, register map, sensor configuration | Commands from host | I²C/SPI writes, status |
| Interface controller (USB/Ethernet/CXP) | Packetise and schedule data per protocol | Frames, control responses | Link-layer packets |
| PHY | Serialise and drive electrical signals | Parallel data from controller | Differential signals on cable |
| GPIO / opto-I/O | Trigger in, strobe out, encoder input | Electrical edges | Internal events / output signals |
| Clocks (crystal + PLLs) | Timing references | Crystal | Sensor, logic, interface clocks |
| Power regulators | Generate clean rails from bus/PoE/24 V | 5 V USB, PoE, 12–24 V | 0.8–3.3 V rails, analog rails |
| Thermal path | Move heat from sensor/FPGA to housing | Dissipated power | Heat to environment |

> [!PRINCIPLE]
> The data path (sensor → FPGA → DRAM → controller → PHY) runs at hundreds of MB/s in dedicated hardware. The control path (host command → firmware → I²C register write) runs at kHz–MHz rates in software. Keeping the two separate is why cameras can sustain high data rates with modest CPUs.`,
    },
    {
      id: 'sensor-adc',
      title: 'Image sensor and on-chip ADC',
      body: String.raw`Modern CMOS sensors integrate the **analog front end and ADCs on the same die** (column-parallel ADCs, typically single-slope ramp or SAR types). The sensor therefore outputs **digital** data, not analog voltages. Configuration (exposure, gain, ROI, bit depth, readout mode) is set by writing sensor registers over I²C (or SPI).

Sensor output interfaces:

- **MIPI CSI-2** (D-PHY or C-PHY) — common in embedded, mobile-derived and many industrial sensors.
- **SLVS-EC / SLVS / sub-LVDS** — common in high-speed industrial sensors (e.g. many Sony Pregius S models use SLVS-EC).
- **LVDS** parallel/serial lanes — older and high-speed sensors.

> [!PRINCIPLE]
> CCD sensors, in contrast, output an analog voltage per pixel through a single (or few) output amplifier, and the camera must include an external analog front end (correlated double sampling + gain + ADC). This is one reason CMOS cameras are smaller and cheaper.`,
    },
    {
      id: 'isp',
      title: 'ISP: Image Signal Processor',
      body: String.raw`An ISP applies a fixed pipeline of corrections: black-level subtraction, defective pixel correction, lens shading, white balance, demosaicing, colour correction matrix, gamma, noise reduction and sharpening (Module 9).

In **industrial machine-vision cameras**, the ISP is usually implemented in the FPGA and kept minimal — RAW or lightly processed data is preferred because the host algorithms need linear, predictable pixel values. In **embedded/consumer** cameras, a hardened ISP (in an SoC or a dedicated ISP chip) performs full processing and often outputs YUV or compressed video.

> [!MISCONCEPTION]
> "More on-camera processing is always better." For metrology, processing such as sharpening, noise reduction or gamma changes edge profiles and linearity. Disable them unless you have characterised their effect.`,
    },
    {
      id: 'fpga-dsp-soc',
      title: 'FPGA, DSP, SoC, microcontroller and vision processor',
      body: String.raw`| Device | Strength | Typical role in a camera |
|---|---|---|
| **FPGA** | Massive parallel, deterministic, reprogrammable logic | Sensor deserialisation, pixel pipeline, packing, timestamping, triggers, DMA to DRAM, protocol engines |
| **ASIC** | Lowest power and cost at volume, fixed function | Mass-produced cameras; dedicated USB3 Vision/GigE Vision bridge chips |
| **DSP** | Efficient multiply–accumulate in software | Filtering, compression, legacy smart cameras |
| **SoC** (ARM + GPU/NPU + ISP) | Runs Linux, flexible algorithms | Smart cameras, embedded vision, on-camera AI |
| **Microcontroller** | Low-power control and I/O | Housekeeping, power sequencing, temperature monitoring |
| **Vision processor** | Hardened accelerators for a specific vision task | Depth computation (e.g. RealSense D4), feature extraction |

Many industrial cameras combine an FPGA with a hard or soft CPU (e.g. FPGA SoCs with ARM cores) — the FPGA handles the data path, the CPU handles control and the GenICam register map.`,
    },
    {
      id: 'memory',
      title: 'RAM and flash memory',
      body: String.raw`**DRAM (DDR3/DDR4/LPDDR):** volatile, high-bandwidth memory for frame buffering. Size ranges from tens of MB to several GB. Required for:

- absorbing bursts when the link is momentarily slower than the sensor;
- **packet resend** in GigE Vision (the camera must keep sent data until the host confirms or the resend window expires);
- multi-frame features (sequencer, burst capture, on-camera averaging).

**Flash (SPI NOR / eMMC):** non-volatile storage for boot code, FPGA bitstream, firmware, factory calibration (defect maps, flat-field data), and user sets.

> [!TROUBLESHOOT]
> A camera that "forgets" its settings after power-up usually has the settings only in volatile registers. Save to a user set and select it as the default user set (GenICam UserSetSave / UserSetDefault).`,
    },
    {
      id: 'frame-buffer',
      title: 'Frame buffer: structure and behaviour',
      body: String.raw`The **frame buffer** is a region of camera DRAM organised as a queue (usually a ring) of frame slots:

1. The FPGA writes incoming pixel lines into the current *write slot*.
2. When a frame is complete, the slot is marked *ready* and metadata (frame ID, timestamp, size) is stored.
3. The interface controller reads from the oldest *ready* slot and transmits it.
4. When transmission (and, for GigE, the resend window) completes, the slot is freed.

Capacity in frames:

$$N_{slots} = \left\lfloor\frac{C_{DRAM,buffer}}{S_{frame}}\right\rfloor$$

Example: 512 MB buffer with 12 MP Mono8 frames (12 MB) → 42 slots.

If all slots are occupied when a new frame arrives, the camera must drop it (and typically increments a counter or emits an event). Buffer **depth** only delays overflow when the average generation rate exceeds the link rate:

$$t_{overflow} = \frac{C_{buffer}}{R_{gen}-R_{link}}$$

> [!PRINCIPLE]
> The camera frame buffer smooths **short-term** mismatches (bursts, retransmission, host hiccups). It cannot fix a **sustained** bandwidth deficit.`,
    },
    {
      id: 'firmware',
      title: 'Camera firmware and the register map',
      body: String.raw`Firmware runs on the camera's CPU and implements:

- **Boot:** load FPGA bitstream from flash, initialise DRAM, sensor, PHYs.
- **Control protocol:** GigE Vision GVCP or USB3 Vision control endpoint; reads/writes to a **register map**.
- **GenICam XML:** a description file stored in the camera that maps human-readable features (ExposureTime, PixelFormat) to register addresses, types, limits and dependencies. The host's GenApi parses it.
- **Feature logic:** when ExposureTime is written, firmware converts µs into sensor line counts and writes sensor registers via I²C.
- **Housekeeping:** temperature monitoring, error counters, firmware update.

> [!PRINCIPLE]
> The host never touches sensor registers directly. Path: Application → SDK/GenApi → write register 0x… over the control channel → firmware → I²C transaction → sensor register.`,
    },
    {
      id: 'clocks',
      title: 'Clock generation',
      body: String.raw`A camera usually has one or a few **crystal oscillators** (e.g. 24, 25 or 125 MHz). **PLLs** (phase-locked loops) multiply these to the frequencies needed:

- Sensor master clock (INCK/MCLK) and its internal PLLs for pixel and line timing.
- FPGA logic clocks.
- DDR memory clock.
- Interface reference clocks: USB 3.x SerDes and Ethernet PHY require accurate references (USB 3 allows ±300 ppm; Ethernet ±100 ppm).
- Timestamp counter (e.g. 1 GHz-equivalent tick in GigE Vision, often derived and/or PTP-disciplined).

Clock jitter on the SerDes reference directly degrades eye opening and bit error rate on the link.`,
    },
    {
      id: 'gpio',
      title: 'GPIO, trigger inputs and strobe outputs',
      body: String.raw`Industrial cameras expose **opto-isolated inputs/outputs** (galvanically isolated, tolerate 5–24 V industrial signals) and sometimes non-isolated fast GPIO.

- **Trigger input:** an edge (from a photo-sensor, PLC, encoder) is debounced/filtered in the FPGA and starts exposure after an optional delay.
- **Strobe / exposure-active output:** a signal asserted during exposure, used to fire LED strobes or trigger other cameras.
- **Encoder inputs (A/B quadrature):** some cameras count encoder pulses to trigger per distance.

Electrical considerations: opto-couplers add propagation delay (µs) and have limited switching speed; use the manufacturer's timing diagrams. Sink/source (NPN/PNP) compatibility with the PLC must be checked.`,
    },
    {
      id: 'spi-i2c',
      title: 'SPI and I²C: the configuration buses',
      body: String.raw`| Bus | Wires | Topology | Typical speed | Camera usage |
|---|---|---|---|---|
| I²C | 2 (SDA, SCL), open-drain with pull-ups | Multi-drop, 7-bit addresses | 100 kHz / 400 kHz / 1 MHz | Sensor register configuration, EEPROMs, temperature sensors, lens controllers |
| SPI | 4 (SCLK, MOSI, MISO, CS) | One master, chip-select per device | MHz to tens of MHz | Flash memory (firmware), some sensors, ADCs |

These buses carry **configuration**, not image data. A full sensor configuration may be hundreds of register writes taking milliseconds — one reason why changing some settings (e.g. bit depth, ROI) requires stopping acquisition.`,
    },
    {
      id: 'mipi-csi2',
      title: 'MIPI CSI-2: ports vs lanes',
      body: String.raw`**MIPI CSI-2** is a protocol for sending image data from a sensor to a processor over short distances (board traces, flex cables). Layers:

1. **PHY:** D-PHY (one clock lane + 1–4 data lanes, each a differential pair; high-speed and low-power modes) or C-PHY (trios of three wires using 3-phase symbol encoding; clock embedded).
2. **Lane management:** bytes are distributed round-robin across lanes and merged at the receiver.
3. **Protocol:** short packets (frame start/end, line start/end) and long packets (one image line each) with a header containing a **virtual channel** ID and **data type** (RAW8, RAW10, RAW12, YUV422…), word count, ECC, and payload CRC.

**Port vs lane:** a *port* is one CSI-2 receiver interface (e.g. "CSI port A"); a *lane* is one data pair. A processor might offer 3 ports with a total of 8 lanes, configurable as 4+2+2. Virtual channels allow multiple streams (e.g. two sensors via an aggregator) over one port.

> [!VERIFIED]
> MIPI D-PHY v3.0 supports up to 9 Gb/s (standard channel) and 11 Gb/s (short channel); C-PHY v3.0 up to 13.7 Gb/s per trio in 6-wirestate mode and 17.8 Gb/s in 18-wirestate mode (mipi.org). Actual devices implement lower maxima — always check the SoC and sensor datasheets.`,
    },
    {
      id: 'interface-controllers',
      title: 'Interface controllers: USB device controller, Ethernet MAC, PHY',
      body: String.raw`The **interface controller** implements the link and protocol layers; the **PHY** implements the electrical layer.

**USB3 Vision camera:**

- USB **device controller** (ASIC like a USB 3.x peripheral controller, or IP inside the FPGA/SoC) implements USB protocol and link layers, endpoint FIFOs and DMA from camera memory.
- USB **PHY** (SuperSpeed SerDes + USB 2.0 transceiver) performs 8b/10b or 128b/132b encoding, scrambling, serialisation and differential driving on the TX/RX pairs, plus the separate USB 2.0 D+/D− pair for High-Speed fallback.
- Firmware maps USB3 Vision control (U3V command/acknowledge) to register access, and streams via bulk endpoints with leader/payload/trailer blocks.

**GigE Vision camera:**

- Ethernet **MAC** (in FPGA or SoC) builds Ethernet frames, computes CRC-32 (FCS), implements pause frames. A hardware **GVSP packet engine** in the FPGA builds UDP/IP/GVSP headers so that the CPU is not involved per packet.
- Ethernet **PHY** chip (e.g. 1000BASE-T) converts MAC data (via RGMII/SGMII) into 4-pair PAM-5 signalling, with echo cancellation and equalisation; connected through magnetics (isolation transformers) to the RJ45.
- **PoE** (IEEE 802.3af/at) powered device controller extracts power from the cable.

**CoaXPress:** CXP device IP + high-speed transceivers + coaxial drivers, with power over coax.

> [!PRINCIPLE]
> The controller deals in **packets and bytes**; the PHY deals in **symbols and voltages**. The interface between them is a parallel or SerDes bus (PIPE for USB, RGMII/SGMII/XGMII for Ethernet).`,
    },
    {
      id: 'power-thermal',
      title: 'Power regulation and thermal considerations',
      body: String.raw`Input power (USB VBUS 5 V, PoE ~48 V, or 12–24 V I/O connector) is converted by **switching regulators (DC-DC)** for digital rails (0.8–1.2 V core, 1.8 V I/O, 1.35 V DDR) and **low-noise LDOs** for sensor analog rails (2.8–3.3 V), because switching ripple on analog rails appears as fixed-pattern noise.

Power sequencing matters: FPGAs and sensors specify the order in which rails come up.

**Thermal:** typical industrial cameras dissipate 2–5 W (USB/GigE) to 10+ W (10GigE, CXP). Heat raises sensor temperature, which increases **dark current** (roughly doubling every 6–8 °C for silicon, sensor dependent) and hot pixels. Mount cameras to a heat-conducting bracket, observe the specified housing temperature, and monitor DeviceTemperature.

> [!WARNING]
> USB 2.0 ports supply 500 mA and USB 3.x ports 900 mA at 5 V (4.5 W) by default. A camera drawing more needs a powered port, USB Power Delivery negotiation (Type-C) or external power; brown-outs cause random disconnects.`,
    },
    {
      id: 'realsense-d4',
      title: 'Case study: Intel RealSense Vision Processor D4',
      body: String.raw`The D4 is the custom vision processor at the heart of the RealSense D400 depth camera family (D415, D435, D455, D405, …). Unlike a typical industrial camera FPGA, it is a dedicated ASIC that computes stereo **depth** in hardware.

> [!VERIFIED]
> From the RealSense D400 Series Datasheet (section on the Vision Processor D4) and Intel's product page:
> - Fabricated in **28 nm** CMOS; flip-chip CSP package **6.4 × 6.4 mm**, 225 balls (15 × 15 grid).
> - **MIPI camera ports** for the imagers, with each lane supporting **up to 750 Mb/s**; imager interfaces are listed with two data lanes plus a clock lane each.
> - Performs **depth stereo vision processing** and **image rectification** to compensate for optics and alignment.
> - **IR projector (laser) control**, **SPI** to an external serial flash (firmware; 16 Mb part recommended), **I²C**, **GPIO**, and **active power gating**.
> - Host interfaces: **USB 3.1 Gen 1** (SuperSpeed TX/RX pairs) plus **USB 2.0** D+/D−, and a MIPI host interface option.
> - Single **24 MHz** reference clock; nominal 0.9 V core rails, 1.8 V and 3.3 V (USB) rails.
> - D400-series cameras support depth streaming **up to 90 fps**; the D405 supports depth up to 1280 × 720 with a stated range of 7 cm to 1 m (varies with lighting conditions), dual global-shutter depth imagers.

> [!ASSUMPTION]
> Colour path: the datasheet lists an RGB ISP for colour-equipped models, but the text reviewed for this chapter did not state unambiguously where it sits relative to D4. Check the block diagram for your specific model before relying on it. The D405 has no IR projector (confirmed by RealSense support documentation; see Module 20).

**Data flow (D400 camera with D4):**

1. Two global-shutter imagers (left/right) expose simultaneously (hardware-synchronised; the datasheet section reviewed does not detail how) — optionally under an IR dot projector (active stereo; not present on D405).
2. Each imager sends RAW pixel data over MIPI to D4.
3. D4 **rectifies** both images using factory calibration so that epipolar lines become horizontal rows.
4. D4's hardware stereo engine searches for correspondences along rows to compute **disparity** per pixel.
5. Disparity is converted to **depth** (Z16 format, 16-bit depth units) using baseline and focal length: $Z = f\,B/d$.
6. Depth (and optionally rectified IR / colour streams) is packetised and sent over **USB** (RealSense devices present their streams through standard UVC video interfaces, which is why librealsense can use the OS UVC drivers — general RealSense documentation, not the D4 datasheet section); the host **librealsense** SDK receives frames, applies optional post-processing filters, and deprojects pixels to XYZ points.

> [!MODEL]
> The internal implementation of the stereo engine (search range, cost function, sub-pixel method, internal memory) is **not fully disclosed** in the datasheet. RealSense documentation describes tunable parameters (e.g. disparity shift, "advanced mode" presets) but descriptions beyond those are general stereo-vision principles, not verified D4 internals.

**Engineering lessons for an industrial engineer:**

- Depth is computed **in the camera**, so host CPU load is low — but you cannot change the matching algorithm, only its parameters.
- USB 3 is mandatory for high depth resolution/FPS; on a USB 2 fallback the available modes shrink.
- Depth accuracy depends on calibration, baseline, texture, and distance (error grows with $Z^2$; Module 20).`,
    },
    {
      id: 'troubleshooting',
      title: 'Troubleshooting camera hardware',
      body: String.raw`> [!TROUBLESHOOT]
> - **Camera not enumerating:** check power (current limit), cable, firmware boot LEDs; try a different controller; look for USB 2 fallback.
> - **Random disconnects under load:** brown-out (insufficient power), overheating, EMI on unshielded cables, ground loops between camera and PC via machine frame.
> - **Hot pixels increase with time:** sensor temperature rising — improve heat sinking, reduce exposure, apply defect pixel correction.
> - **Trigger misses:** check opto-input voltage levels, pulse width minimum, input filter (debounce) settings, and trigger overlap rules (trigger during readout may be ignored).
> - **Frame drops at high FPS only:** frame buffer overflow → link bandwidth insufficient; check camera's throughput limit setting.`,
    },
  ],
  keyFormulas: [
    { label: 'Frame buffer slots', tex: String.raw`N_{slots} = \left\lfloor \frac{C_{buf}}{S_{frame}} \right\rfloor` },
    { label: 'Buffer overflow time', tex: String.raw`t_{ov} = \frac{C_{buf}}{R_{gen} - R_{link}}` },
    { label: 'MIPI aggregate bandwidth', tex: String.raw`R_{MIPI} = N_{lanes}\, R_{lane}` },
    { label: 'Stereo depth (in D4 pipeline)', tex: String.raw`Z = \frac{f\,B}{d}` },
    { label: 'USB 3 port power budget', tex: String.raw`P = 5\,\text{V}\times 0.9\,\text{A} = 4.5\,\text{W}` },
  ],
  workedExamples: [
    {
      title: 'Can the D4 MIPI inputs carry the imager data?',
      problem: String.raw`Assume one imager outputs 1280 × 800 RAW10 at 90 fps (assumed figures for illustration), sent over 2 MIPI lanes at up to 750 Mb/s each, with 20% blanking/protocol overhead. Is the lane capacity sufficient?`,
      solution: String.raw`- Payload: $1280\times800\times10\times90 = 921.6$ Mb/s.
- With overhead: $921.6\times1.2 = 1105.9$ Mb/s.
- Capacity: $2\times750 = 1500$ Mb/s.
- Utilisation: $1105.9/1500 = 73.7\%$ — **fits**.

> [!ASSUMPTION]
> Imager resolution, bit depth and overhead are illustrative; the lane-rate limit (750 Mb/s) is from the datasheet.`,
    },
    {
      title: 'Frame buffer depth during a host stall',
      problem: String.raw`A GigE camera has 256 MB of frame buffer, streams 5 MP Mono8 at 22 fps (110 MB/s). The host stops reading for 1.5 s (e.g. a GC pause on the PC while the NIC buffers are also full). Will frames be lost?`,
      solution: String.raw`- During the stall the link drains ~0 MB/s, so the buffer fills at 110 MB/s.
- Data accumulated: $110\times1.5 = 165$ MB < 256 MB → **no loss**, if the camera can later catch up.
- Catch-up: the link must then transmit faster than 110 MB/s; at 118 MB/s usable, the 165 MB backlog clears at 8 MB/s → about 21 s. During this time another stall would cause drops.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why is image data processed in FPGA/ASIC logic rather than by the camera CPU?', a: 'Data rates of hundreds of MB/s require parallel, deterministic hardware; the CPU only handles control and configuration.' },
    { q: 'What travels over I²C between camera processor and sensor?', a: 'Register reads/writes for configuration (exposure, gain, ROI, modes) — not image data.' },
    { q: 'What is the difference between a MIPI port and a lane?', a: 'A port is a CSI-2 receiver interface; a lane is one differential data pair; ports contain one or more lanes.' },
    { q: 'Why does a GigE Vision camera need DRAM for packet resend?', a: 'Lost packets can only be retransmitted if the camera still holds the original data.' },
    { q: 'What does the RealSense D4 compute in hardware?', a: 'Image rectification and stereo depth (disparity/depth) from the two imagers; it also controls the IR projector and outputs over USB.' },
    { q: 'Why are sensor analog rails powered from LDOs?', a: 'LDOs have low output ripple and noise; switching ripple on analog rails creates fixed-pattern or temporal noise.' },
  ],
  exercises: [
    {
      title: 'Draw your camera',
      task: String.raw`For a camera you use (e.g. Baumer VCXU, Basler ace, RealSense D405), find the datasheet and draw its internal block diagram as far as published: sensor model and interface, processing device, buffer size, interface, I/O, power. Mark which blocks are verified from the datasheet and which are inferred.`,
    },
    {
      title: 'Trace a feature write',
      task: String.raw`Describe every step from calling camera.ExposureTime.SetValue(500) in C# to the sensor applying the new exposure, naming the layer (SDK, GenApi, transport, firmware, I²C) at each step.`,
    },
  ],
  quiz: [
    { q: 'In a modern CMOS industrial camera the ADC is usually located:', options: ['On the host PC', 'In the PHY', 'On the sensor die', 'In the lens'], answer: 2, explanation: 'Column-parallel ADCs are integrated on the sensor.' },
    { q: 'I²C in a camera is mainly used for:', options: ['Image streaming', 'Sensor configuration', 'Ethernet framing', 'Power delivery'], answer: 1, explanation: 'Low-speed register access.' },
    { q: 'The GenICam XML file describes:', options: ['Pixel data layout only', 'Mapping of features to registers', 'USB descriptors', 'The FPGA bitstream'], answer: 1, explanation: 'It maps named features to register addresses, types and constraints.' },
    { q: 'Per-lane rate of the D4 MIPI camera ports per the datasheet:', options: ['250 Mb/s', '750 Mb/s', '2.5 Gb/s', '5 Gb/s'], answer: 1, explanation: 'The datasheet states up to 750 Mb/s per lane.' },
    { q: 'The D4 host interface is:', options: ['GigE', 'USB 3.1 Gen 1 (+USB 2.0)', 'CoaXPress', 'Camera Link'], answer: 1, explanation: 'D4 provides USB 3.1 Gen 1 SuperSpeed and USB 2.0 signals.' },
    { q: 'Which component converts MAC frames into PAM-5 signals on 1000BASE-T?', options: ['FPGA', 'Ethernet PHY', 'Sensor', 'Flash'], answer: 1, explanation: 'The PHY performs line coding and analog signalling.' },
    { q: 'Higher sensor temperature mainly increases:', options: ['Quantum efficiency', 'Dark current', 'Pixel pitch', 'ADC bit depth'], answer: 1, explanation: 'Dark current roughly doubles every several °C.' },
  ],
  flashcards: [
    { front: 'Data path vs control path', back: 'Data path: sensor→FPGA→DRAM→controller→PHY in hardware. Control: host→firmware→I²C in software.' },
    { front: 'Frame buffer role', back: 'Absorbs short-term rate mismatch and enables resend; cannot fix sustained bandwidth deficit.' },
    { front: 'PHY', back: 'Physical layer: encoding, serialisation and electrical signalling.' },
    { front: 'MAC', back: 'Media Access Control: builds/parses Ethernet frames, CRC, addressing.' },
    { front: 'MIPI CSI-2 long packet', back: 'Carries one image line; header has virtual channel, data type, word count, ECC; payload CRC.' },
    { front: 'D4 vision processor', back: 'Intel ASIC: rectification + stereo depth, MIPI imager inputs (≤750 Mb/s/lane), USB 3.1 Gen1 output, 28 nm, 6.4×6.4 mm.' },
    { front: 'Opto-isolated input', back: 'Trigger input galvanically isolated via an optocoupler; tolerant of industrial voltages; adds µs delay.' },
    { front: 'User set', back: 'Saved camera configuration in flash, loadable at boot.' },
    { front: 'PLL', back: 'Phase-locked loop: multiplies a reference clock to generate higher-frequency clocks.' },
  ],
  glossary: [
    { term: 'FPGA', definition: 'Field-Programmable Gate Array: reconfigurable logic used for parallel pixel processing.' },
    { term: 'ASIC', definition: 'Application-Specific Integrated Circuit: fixed-function chip.' },
    { term: 'SoC', definition: 'System on Chip: CPU cores plus peripherals/accelerators on one die.' },
    { term: 'Vision processor', definition: 'Chip with hardened accelerators for vision tasks such as stereo depth.' },
    { term: 'DRAM', definition: 'Dynamic RAM: volatile high-bandwidth memory for frame buffers.' },
    { term: 'SPI NOR flash', definition: 'Serial non-volatile memory holding firmware and bitstreams.' },
    { term: 'I²C', definition: 'Two-wire multi-drop serial bus for configuration.' },
    { term: 'SPI', definition: 'Four-wire synchronous serial bus with chip selects.' },
    { term: 'GPIO', definition: 'General-purpose input/output pin.' },
    { term: 'Strobe output', definition: 'Camera output asserted during exposure to fire illumination.' },
    { term: 'LDO', definition: 'Low-dropout linear regulator with low noise.' },
    { term: 'Virtual channel (CSI-2)', definition: 'Identifier allowing multiple streams to share one CSI-2 link.' },
  ],
  references: [
    { title: 'RealSense D400 Series Datasheet (Mar 2026)', url: 'https://www.realsenseai.com/wp-content/uploads/2026/03/RealSense-D400-Series-Datasheet-Mar-2026.pdf', kind: 'datasheet' },
    { title: 'Intel RealSense Vision Processor D4 — product specifications', url: 'https://www.intel.com/content/www/us/en/products/sku/126367/intel-realsense-vision-processor-d4/specifications.html', kind: 'datasheet' },
    { title: 'librealsense SDK (GitHub)', url: 'https://github.com/IntelRealSense/librealsense', kind: 'documentation' },
    { title: 'MIPI CSI-2 specification overview', url: 'https://www.mipi.org/specifications/csi-2', kind: 'standard' },
    { title: 'MIPI D-PHY specification overview', url: 'https://www.mipi.org/specifications/d-phy', kind: 'standard' },
    { title: 'GenICam standard — EMVA', url: 'https://www.emva.org/standards-technology/genicam/', kind: 'standard' },
    { title: 'NXP UM10204 — I²C-bus specification and user manual', url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf', kind: 'standard' },
  ],
};

export default chapter;
