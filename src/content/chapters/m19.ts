import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm19',
  module: 19,
  title: 'GigE Vision and Industrial Camera Interfaces',
  description:
    'Ethernet from PHY to UDP, GigE Vision (GVCP/GVSP), USB3 Vision, GenICam, MIPI CSI-2, Camera Link and CoaXPress compared bottom-up.',
  domain: 'Camera Hardware & Interfaces',
  difficulty: 'Advanced',
  readingMinutes: 55,
  prerequisites: ['m15', 'm17', 'm18'],
  related: ['m14', 'm15', 'm17', 'm18', 'm23', 'm25'],
  calculators: ['bandwidth', 'multi-camera-bandwidth', 'mipi-lane', 'fps-interval', 'raw-size'],
  simulators: ['bandwidth-pipeline', 'usb'],
  summary: String.raw`An industrial camera interface has to move a **continuous, deterministic stream of large buffers** from a camera's frame buffer into host RAM, and at the same time carry **control traffic** (register reads/writes, events, triggers). Every interface solves the same four problems differently:

1. **Physical layer** – how bits become voltages on copper or light in fibre (PHY, coding, cable).
2. **Link/transport** – how a frame is chopped into packets, checked (CRC) and reassembled.
3. **Device protocol** – how the host discovers the camera and reads/writes its registers (GVCP, USB3 Vision control endpoint, CoaXPress control channel, Camera Link serial).
4. **Feature model** – how the meaning of those registers is described to software (**GenICam** XML + SFNC naming).

GigE Vision uses standard Ethernet + IP + **UDP** with its own control (**GVCP**, UDP port 3956) and streaming (**GVSP**) protocols and optional packet resend. USB3 Vision uses USB bulk transfers. MIPI CSI-2 is a short-reach, chip-to-chip embedded interface. Camera Link and CoaXPress are point-to-point frame-grabber interfaces with deterministic latency. The right choice is a trade-off between **sustained throughput, cable length, latency/jitter, CPU load, cost, power and robustness** – never just the nominal line rate.`,
  sections: [
    {
      id: 'why-interfaces',
      title: 'Why dedicated camera interfaces exist',
      body: String.raw`A 5 MP Mono8 sensor at 60 fps generates $5\times10^6 \times 1\,\text{B} \times 60 = 300\,\text{MB/s}$ of payload, continuously, for hours. General-purpose networks are designed for **bursty** traffic where a late packet is merely annoying; a machine-vision link must deliver **every byte of every frame** into a pre-allocated buffer before the next one arrives, or the frame is incomplete.

Requirements that drive interface design:

| Requirement | Why it matters in a vision system |
|---|---|
| Sustained payload throughput | Frames are produced at a fixed rate; average bandwidth must exceed generation rate with headroom |
| Bounded latency / jitter | A reject gate or robot needs the result within a fixed time window |
| Low host CPU load | CPU cycles spent copying packets are not available for image processing |
| Cable length | Cameras sit on gantries, conveyors, robot arms – often 5–100 m from the PC |
| Power over the cable | Fewer cables in drag chains (PoE, USB VBUS, PoCL, PoCXP) |
| Triggering & synchronisation | Hardware triggers, timestamps, PTP (IEEE 1588) |
| Interoperability | Any compliant camera should work with any compliant software stack |

> [!PRINCIPLE]
> Every interface is a stack. Physical coding (PAM-5, 8b/10b, 64b/66b), framing (Ethernet frames, USB packets, CXP packets), reliability (CRC, resend, ACK) and the device model (registers + GenICam XML) are separate layers. Debug them separately.`,
    },
    {
      id: 'ethernet-phy',
      title: 'Ethernet PHY: from bits to symbols on twisted pairs',
      body: String.raw`The **PHY** (physical-layer transceiver) converts the MAC's digital bitstream into analog line symbols and back. It contains line drivers, receiver equalisers, an echo canceller, clock-and-data-recovery (CDR) and the coding logic.

**1000BASE-T (Gigabit over Cat5e copper)** transmits on **all four pairs simultaneously in both directions** (full duplex per pair using hybrid circuits and echo cancellation):

- Symbol rate: 125 Mbaud per pair.
- Modulation: **PAM-5** (five voltage levels −2,−1,0,+1,+2), carrying 2 data bits per symbol per pair plus coding redundancy (trellis coding).
- Throughput: $4 \text{ pairs} \times 125\,\text{Mbaud} \times 2\,\text{bit} = 1000\,\text{Mbit/s}$ per direction.

**Multi-gig (2.5G/5GBASE-T, IEEE 802.3bz)** and **10GBASE-T** use PAM-16 with LDPC coding, much heavier DSP and therefore more PHY power and heat – relevant when a camera has to dissipate its own heat in a small housing.

The PHY connects to the MAC through a digital interface (RGMII, SGMII, USXGMII). In a GigE camera the MAC is typically inside the FPGA or SoC; in a PC it is inside the NIC controller.

> [!MODEL]
> Treat the PHY as a black box that turns a reliable-looking stream of bytes into noisy analog waveforms and back, and that reports *link up, speed and duplex* through MDIO registers. When a 10GigE camera negotiates only 1 Gbit/s, the problem is in this layer (cable category, connector, auto-negotiation), not in your SDK.

> [!TROUBLESHOOT]
> Check link speed first (Windows: adapter status; Linux: ${'`'}ethtool eth0${'`'}). A damaged pair often makes 1000BASE-T fall back to 100BASE-TX, which uses only two pairs – the camera "works" but at one-tenth the bandwidth.`,
    },
    {
      id: 'ethernet-frames',
      title: 'Ethernet frames, MAC addresses and MTU',
      body: String.raw`The **MAC** layer packages data into **Ethernet frames**:

| Field | Bytes | Purpose |
|---|---|---|
| Preamble + SFD | 7 + 1 | Lets the receiver's CDR lock; marks frame start |
| Destination MAC | 6 | Hardware address of receiver |
| Source MAC | 6 | Hardware address of sender |
| EtherType (or 802.1Q tag + type) | 2 (6) | 0x0800 = IPv4 |
| Payload | 46 – 1500 (standard), up to ~9000 (jumbo) | IP packet |
| FCS (CRC-32) | 4 | Error detection – corrupted frames are silently dropped |
| Inter-frame gap | 12 (idle) | Mandatory gap between frames |

**MAC address** – a 48-bit hardware identifier burned into the camera's/NIC's Ethernet controller. Switches learn which port each MAC lives on and forward frames only there.

**MTU** (maximum transmission unit) is the largest IP packet a link carries: 1500 bytes by default. **Jumbo frames** raise it (typically 8–9 kB). Every frame costs fixed overhead on the wire (preamble 8 + header 14 + FCS 4 + IFG 12 = **38 bytes**) plus a per-packet interrupt/processing cost in the host. Bigger frames ⇒ fewer packets per image ⇒ lower overhead and CPU load.

> [!CALCULATED]
> Packet efficiency of GVSP over UDP/IPv4 (standard 8-byte GVSP header):
> - MTU 1500: payload = 1500 − 20 (IP) − 8 (UDP) − 8 (GVSP) = 1464 B; wire = 1500 + 38 = 1538 B ⇒ **95.2 %** ⇒ ≈ 119 MB/s of image data on 1 Gbit/s.
> - MTU 9000: payload = 8964 B; wire = 9038 B ⇒ **99.2 %** ⇒ ≈ 124 MB/s.
> These are upper bounds; real cameras also send leader/trailer packets and use inter-packet delay.

> [!WARNING]
> Jumbo frames must be enabled on **every hop**: camera (GevSCPSPacketSize), NIC driver ("Jumbo Packet" 9014) and every switch. A switch that does not support them drops the large frames – you see *zero* images, not slow images.`,
    },
    {
      id: 'ip-tcp-udp',
      title: 'IP, UDP and TCP – and why GigE Vision chose UDP',
      body: String.raw`**IPv4** adds a 20-byte header with source/destination **IP addresses** (logical addresses that can be routed between subnets) plus TTL, checksum and fragmentation fields. GigE Vision devices obtain an address by **persistent IP**, **DHCP** or **LLA** (link-local 169.254.x.x) – tried in that order by most cameras.

**UDP** adds only 8 bytes: ports, length, checksum. It is connectionless – no handshake, no acknowledgement, no retransmission, no congestion control.

**TCP** provides an ordered, reliable byte stream with ACKs, retransmission, windowing and congestion control – at the cost of more state, more latency variability and (in software) more CPU.

Why GigE Vision streams over UDP:

1. A camera produces data at a fixed rate; TCP's congestion control would *slow the sender*, which a sensor cannot do – it would just overflow its buffer.
2. UDP lets the camera be a simple hardware state machine (FPGA) that blasts packets with sequence numbers.
3. Reliability can be added **selectively**: the host requests only the missing packets (resend), only while the frame is still useful.

> [!PRINCIPLE]
> GigE Vision = Ethernet + IP + UDP + two application protocols: **GVCP** (control) and **GVSP** (stream). Some vendors also offer TCP-based or RDMA-based streaming in newer products and standard revisions; check the camera's datasheet and the standard version it claims.

> [!MISCONCEPTION]
> "UDP means images are unreliable." The transport is unreliable; the *protocol* is not. GVSP carries block IDs and packet IDs; the receiver detects gaps and issues **PACKETRESEND** commands over GVCP. A well-configured system delivers complete frames with a resend rate near zero.`,
    },
    {
      id: 'gigevision-gvcp-gvsp',
      title: 'GigE Vision: GVCP control and GVSP streaming',
      body: String.raw`**GigE Vision** is a standard hosted by the Association for Advancing Automation (A3). It defines four things: device discovery, the control protocol, the streaming protocol and the mandatory bootstrap registers.

**GVCP (GigE Vision Control Protocol)** – UDP port **3956**:

- *Discovery*: the host broadcasts DISCOVERY_CMD; every camera replies with MAC, IP, model, serial. (This is why cameras on a different subnet still show up but cannot be opened – the broadcast reaches them, unicast does not.)
- *FORCEIP*: assign a temporary IP using the MAC address.
- *READREG / WRITEREG / READMEM / WRITEMEM*: access device registers and memory (including downloading the GenICam XML file).
- *Control Channel Privilege (CCP)*: only one application holds exclusive/control access.
- *Heartbeat*: the controlling application must keep talking; if the heartbeat timeout (default ~3 s) expires, the camera releases control. Debugger breakpoints therefore "disconnect" GigE cameras – increase the heartbeat timeout while debugging.
- *PACKETRESEND*: request retransmission of missing stream packets.

**GVSP (GigE Vision Streaming Protocol)** – one UDP stream channel per stream:

| Packet | Content |
|---|---|
| Leader | Block (frame) ID, payload type, timestamp, pixel format, width, height, offsets |
| Payload (data) | Sequential chunks of the image, each with block ID + packet ID |
| Trailer | End of block, status, actual height (for variable-length line-scan frames) |

The host reassembles payload packets into the user buffer using packet ID × packet size as the offset. A **filter driver** or **performance driver** (vendor kernel driver) intercepts GVSP packets before the normal OS network stack and writes them straight into the destination buffers – reducing CPU load dramatically compared with the plain socket path.

> [!TROUBLESHOOT]
> Incomplete frames with a GigE camera: (1) enable jumbo frames end-to-end, (2) raise NIC *receive buffers/descriptors* to the maximum, (3) enable the vendor filter/performance driver, (4) set *interrupt moderation* appropriately, (5) for multiple cameras on one link, set **inter-packet delay** / **DeviceLinkThroughputLimit** so the sum stays below ~90 % of the link.`,
    },
    {
      id: 'nic-and-switches',
      title: 'NICs, switches and shared bandwidth',
      body: String.raw`**NIC (network interface controller)**: contains the MAC, PHY (or connects to one), DMA engines and receive descriptor rings. Incoming frames are DMA-written into host RAM ring buffers; the NIC raises an interrupt (moderated) and the driver processes them. If the CPU/driver does not drain the ring fast enough, the NIC drops frames ⇒ GVSP packets missing ⇒ resend or incomplete frames.

**Switches** are store-and-forward devices: each port has a finite buffer. Two 1 Gbit/s cameras each sending 100 MB/s through one switch to a single 1 Gbit/s uplink offer 200 MB/s into a ~119 MB/s pipe – the switch buffers overflow within milliseconds no matter how good the switch is.

| Topology | Behaviour |
|---|---|
| One camera per NIC port | Simplest, each link has its full bandwidth |
| Multiple cameras → switch → 10 GigE uplink | Good if uplink > sum of cameras with headroom |
| Multiple cameras → switch → 1 GigE uplink | Must throttle each camera (inter-packet delay / throughput limit) and/or stagger triggers |

> [!PRINCIPLE]
> Bandwidth is shared at **every bottleneck**: switch uplink, NIC, PCIe lanes to the NIC, memory bandwidth, and CPU. Calculate the worst-case simultaneous burst, not just the average – triggered cameras all fire at the same instant.

**PoE (Power over Ethernet, IEEE 802.3af/at/bt)** lets the switch or a PoE NIC power the camera over the same cable, typical class budgets 15.4 W (af) / 30 W (at) at the source.

**PTP (IEEE 1588)** synchronises camera clocks over Ethernet to sub-microsecond accuracy, enabling scheduled action commands (all cameras trigger at the same timestamp).`,
    },
    {
      id: 'usb3-vision',
      title: 'USB3 Vision',
      body: String.raw`**USB3 Vision** (A3 standard, 2013) maps the same concepts onto USB:

- **Control endpoint** pair for register read/write (the "GenCP" protocol), events endpoint, and one or more **bulk streaming endpoints**.
- Image frames are sent as **leader – payload – trailer** transfers, much like GVSP.
- USB bulk transfers are **acknowledged and retried at the link level** – there is no application-level resend; data either arrives or the transfer errors.
- Data goes via the **xHCI** host controller DMA directly into pinned host buffers – very low CPU load.

| Property | Typical value |
|---|---|
| Line rate (USB 3.2 Gen 1, "5Gbps") | 5 Gbit/s, 8b/10b coding ⇒ 4 Gbit/s ⇒ 500 MB/s raw |
| Practical sustained image payload | ≈ 350–400 MB/s per controller (vendor-dependent) |
| Cable length (passive) | ≈ 3–5 m; longer needs active/optical cables |
| Power | VBUS 5 V, 900 mA (4.5 W) for USB 3.x default |

> [!MISCONCEPTION]
> Two USB ports on the same PC are not two independent 5 Gbit/s links – they are often behind one xHCI controller or one hub chip that shares bandwidth. See Module 18 for USB internals and the troubleshooting of SuperSpeed fallback to USB 2.0.`,
    },
    {
      id: 'genicam',
      title: 'GenICam: the software contract that makes interfaces interchangeable',
      body: String.raw`**GenICam** (Generic Interface for Cameras, hosted by EMVA) separates *how you transport register accesses* from *what the registers mean*:

| GenICam module | Role |
|---|---|
| **GenApi** | Every camera provides an **XML description file**. It maps human features (${'`'}ExposureTime${'`'}, ${'`'}PixelFormat${'`'}, ${'`'}TriggerMode${'`'}) onto register addresses, types, min/max/increment, dependencies and access modes |
| **SFNC** (Standard Features Naming Convention) | Standardised names and semantics so ${'`'}ExposureTime${'`'} means the same on every vendor's camera |
| **PFNC** (Pixel Format Naming Convention) | Exact bit layouts of pixel formats (Mono12p, BayerRG10, …) |
| **GenTL** (Transport Layer) | Standard C API for producers (${'`'}.cti${'`'} files) that implement GigE Vision, USB3 Vision, CoaXPress, etc. Any GenTL consumer can use any producer |
| **GenCP** | Generic control protocol used by USB3 Vision / Camera Link HS |

The data path is therefore:

${'`'}App → SDK/GenTL consumer → GenApi (XML) → address+value → GenTL producer (.cti) → GVCP / USB control / CXP control → camera register → firmware/FPGA${'`'}

> [!PRINCIPLE]
> GigE Vision / USB3 Vision / CoaXPress define the **transport**; GenICam defines the **feature model**. This is why the same Python/C# code using ${'`'}ExposureTime${'`'} works across interfaces.`,
    },
    {
      id: 'mipi-csi2',
      title: 'MIPI CSI-2: the embedded sensor link',
      body: String.raw`**MIPI CSI-2** (Camera Serial Interface 2, MIPI Alliance) connects an image sensor directly to an SoC/ISP over a few centimetres of PCB trace or a short flex cable.

- **Physical layer**: **D-PHY** (one differential clock lane + 1–4 data lanes; high-speed differential mode plus low-power single-ended mode) or **C-PHY** (3-wire "trios", 3-phase symbols, embedded clock).
- **Protocol**: short packets (frame start/end, line start/end) and long packets carrying lines of pixels with a header (data identifier, word count, ECC) and CRC footer. **Virtual channels** multiplex several streams (e.g. HDR exposures, left/right stereo) on one link.
- **Throughput** scales with **lanes × lane rate**. Recent D-PHY versions reach 9 Gbit/s per lane on standard channels (D-PHY v3.0, per MIPI); earlier versions are lower – always check the specific sensor and SoC receiver.

> [!VERIFIED]
> MIPI Alliance states D-PHY v3.0 supports 9 Gbit/s per lane on the standard channel and 11 Gbit/s on the short channel (mipi.org, D-PHY specification page).

> [!WARNING]
> A **port** is a physical CSI-2 receiver (one connector/sensor); **lanes** are the differential pairs inside it. "4-lane port" ≠ "4 ports". An SoC listing "up to 16 lanes" may only allow particular lane groupings – read the SoC's reference manual. Use the *mipi-lane* calculator to compare required vs available lane bandwidth including the protocol and blanking overhead.

CSI-2 is not a cable standard: cable reach is typically well under 1 m (vendors extend it with SerDes like GMSL/FPD-Link or with MIPI A-PHY).`,
    },
    {
      id: 'camera-link',
      title: 'Camera Link',
      body: String.raw`**Camera Link** (A3, 2000) is a parallel-to-serial interface based on **Channel Link** LVDS serialisers. A frame grabber in the PC receives the data – there is no packetisation, only pixel-clock-synchronous data with FVAL/LVAL/DVAL qualifiers, which gives **very deterministic latency**.

| Configuration | Bits per clock | Bandwidth @ 85 MHz | Cables |
|---|---|---|---|
| Base | 24 | 2.04 Gbit/s (255 MB/s) | 1 |
| Medium | 48 | 4.08 Gbit/s (510 MB/s) | 2 |
| Full | 64 | 5.44 Gbit/s (680 MB/s) | 2 |
| Deca / 80-bit | 80 | 6.80 Gbit/s (850 MB/s) | 2 |

The arithmetic: $24\,\text{bit} \times 85\times10^6\,\text{Hz} = 2.04\,\text{Gbit/s} = 255\,\text{MB/s}$.

Additional lines: 4 camera-control lines (CC1–CC4, typically used for triggers) and a serial (UART-like) channel for configuration. **PoCL** powers the camera through the cable.

> [!VERIFIED]
> Bandwidth figures (255/510/680/850 MB/s at 85 MHz) and typical cable lengths of ~7–15 m depending on clock rate: Opto Engineering, *Camera Link basics*.

Camera Link remains common in **line-scan** and legacy high-speed systems; new designs mostly move to CoaXPress or 10/25 GigE.`,
    },
    {
      id: 'coaxpress',
      title: 'CoaXPress',
      body: String.raw`**CoaXPress (CXP)** sends high-speed serial data over **75 Ω coaxial cable** (the same physical medium as broadcast video), point-to-point into a frame grabber.

- Downlink (camera → host): high speed per cable. Uplink (host → camera): low-speed channel for control and **triggers with very low, deterministic latency**.
- Power over coax (PoCXP): up to ~13 W per cable.
- Link aggregation: 1, 2, 4 (or more) cables combine for higher bandwidth.

| Version / speed grade | Bit rate per cable | Payload per cable (8b/10b) | Typical max cable |
|---|---|---|---|
| CXP-6 (CoaXPress 1.x) | 6.25 Gbit/s | 625 MB/s | ~40 m |
| CXP-12 (CoaXPress 2.0) | 12.5 Gbit/s | 1.25 GB/s | ~35 m |
| CXP-25 (CoaXPress 2.1) | 25 Gbit/s | 3.125 GB/s | ~25 m |

> [!VERIFIED]
> Per-cable rates, 4-cable aggregates (CXP-12 ×4 ⇒ 5 GB/s), the ~13 W power figure and the 40/35/25 m cable lengths are from A3's *What is CoaXPress?* page. That page is internally inconsistent in places (it also quotes "6 GB/s" and "40–100 m"); treat cable lengths as cable-grade-dependent and confirm with the cable vendor.

> [!PRINCIPLE]
> Payload ≈ line rate × 8/10 because CXP-6/12 use 8b/10b coding; the A3 figures above already include that factor (12.5 Gbit/s × 0.8 / 8 = 1.25 GB/s). Protocol packet headers reduce it a little further.`,
    },
    {
      id: 'interface-comparison',
      title: 'Interface comparison: bandwidth, latency, distance, reliability',
      body: String.raw`| Interface | Nominal line rate | Realistic image payload | Cable reach (copper) | Host side | Latency/jitter | Typical use |
|---|---|---|---|---|---|---|
| GigE Vision (1 GbE) | 1 Gbit/s | ≈ 110–120 MB/s | 100 m (Cat5e/6) | Standard NIC | ms-level, jitter from OS stack; resend adds latency | Multi-camera, long cables, factory networks |
| 2.5/5 GigE | 2.5/5 Gbit/s | ≈ 280 / 580 MB/s (est.) | 100 m (Cat5e/6 for 2.5/5G) | Multi-gig NIC | similar to GigE | Upgrade path from GigE |
| 10 GigE | 10 Gbit/s | ≈ 1.1 GB/s | 100 m Cat6a, or fibre | 10G NIC | similar; CPU load matters | High-res, high-speed with long cables |
| USB3 Vision (5 Gbit/s) | 5 Gbit/s | ≈ 350–400 MB/s | 3–5 m passive | xHCI controller | low, low CPU | Benchtop, single/dual camera, cost-sensitive |
| Camera Link Base/Full/Deca | 2.04–6.8 Gbit/s | 255–850 MB/s | ~7–15 m | Frame grabber | very low, deterministic | Line-scan, legacy high-speed |
| CoaXPress CXP-12 ×4 | 4 × 12.5 Gbit/s | ≈ 5 GB/s | ~35 m | Frame grabber | very low, deterministic, fast uplink triggers | High-speed, high-resolution inspection |
| MIPI CSI-2 | lanes × lane rate | lanes × rate × efficiency | cm (PCB/flex) | SoC receiver | very low | Embedded vision, mobile, edge AI |

> [!ESTIMATE]
> The "realistic payload" column is an engineering estimate after coding and protocol overhead. Actual sustained throughput depends on packet size, host controller, driver, CPU, memory bandwidth and other traffic. Use the **bandwidth** calculator with a configurable efficiency factor and keep 20–30 % headroom.

**Selection rules of thumb**

1. Compute the required payload (W × H × bits/8 × fps × cameras).
2. Remove interfaces whose realistic payload < required × 1.25.
3. Remove those that cannot reach the required cable length without active extenders.
4. If you need deterministic microsecond-level trigger latency or > 1 GB/s per camera, prefer CoaXPress (or Camera Link for legacy).
5. If you need many cameras over long distances on standard IT hardware, prefer GigE / multi-gig.
6. For embedded edge devices, prefer MIPI CSI-2 into the SoC ISP.`,
    },
    {
      id: 'packet-loss',
      title: 'Packet loss, resend and buffer overflow – where data disappears',
      body: String.raw`Follow a GVSP packet and list every place it can be dropped:

1. **Camera**: internal frame buffer full because the link is slower than the sensor (camera reports *frames dropped* / *buffer overflow*).
2. **Cable/PHY**: bit errors ⇒ FCS (CRC) fails ⇒ frame discarded by the receiving MAC.
3. **Switch**: output-port buffer overflow when several inputs converge.
4. **NIC**: receive descriptor ring full because the driver did not service it in time.
5. **OS / filter driver**: socket buffer too small, CPU starved.
6. **SDK**: no free user buffer available (application holds all buffers too long) ⇒ frame discarded or overwritten.

Resend helps only for transient losses (1–5). If the **average** data rate exceeds capacity anywhere, resend makes it worse by adding traffic.

> [!TROUBLESHOOT]
> Collect: camera statistics (packets sent, resends requested, frames dropped), NIC statistics (${'`'}ethtool -S${'`'}, Windows adapter counters: *Receive discards*), SDK stream statistics (incomplete buffers, lost frames), CPU utilisation per core. Compare *where* the counters first increase – that layer is the bottleneck.`,
    },
    {
      id: 'interfaces-troubleshooting',
      title: 'Configuration checklist and troubleshooting by layer',
      body: String.raw`| Layer | Check | Typical fix |
|---|---|---|
| Physical | Link speed/duplex, cable category, connector seating, EMI near drives/servos | Industrial shielded Cat6a with screw-locking connectors; route away from motor cables |
| Addressing | Camera IP and NIC in the same subnet; no IP conflicts | Persistent IP per camera, dedicated NIC per subnet |
| Transport | MTU/jumbo, NIC receive buffers, interrupt moderation, firewall | Jumbo 9014, max RX descriptors, allow GVCP/GVSP or use filter driver |
| Device protocol | Heartbeat timeout, control privilege held by another app | Close vendor viewer; raise heartbeat while debugging |
| Feature model | Pixel format, ROI, acquisition frame rate, throughput limit | Set DeviceLinkThroughputLimit, choose packed formats |
| Application | Buffer count, processing time per frame, threading | More buffers, producer–consumer queue, process on worker threads |

> [!MISCONCEPTION]
> "Our camera is 10GigE so it delivers 1.25 GB/s." Nominal line rate (10 Gbit/s) is not usable payload. After coding/protocol overhead and host limits, plan for about 1.0–1.1 GB/s and validate with the SDK's stream statistics.`,
    },
  ],
  keyFormulas: [
    { label: 'Required payload rate', tex: String.raw`R = W \cdot H \cdot \frac{b}{8} \cdot f_{\text{fps}} \cdot N_{\text{cam}}` },
    { label: 'GVSP packet efficiency', tex: String.raw`\eta = \frac{\text{MTU} - 20 - 8 - h_{\text{GVSP}}}{\text{MTU} + 38}` },
    { label: 'Usable Ethernet payload', tex: String.raw`R_{\text{usable}} = \frac{\text{line rate}}{8} \cdot \eta` },
    { label: '8b/10b payload', tex: String.raw`R_{\text{payload}} = \text{line rate} \cdot \frac{8}{10}` },
    { label: 'Camera Link bandwidth', tex: String.raw`R = n_{\text{bits/clock}} \cdot f_{\text{clk}}` },
    { label: 'Headroom', tex: String.raw`\text{headroom} = 1 - \frac{R_{\text{required}}}{R_{\text{usable}}}` },
  ],
  workedExamples: [
    {
      title: 'Can a 5 MP camera run at 30 fps on GigE?',
      problem: String.raw`A 2448 × 2048 Mono8 camera should run at 30 fps on 1000BASE-T with jumbo frames (MTU 9000). Is it feasible?`,
      solution: String.raw`Required rate: $2448 \times 2048 = 5\,013\,504$ px; × 1 B × 30 = **150.4 MB/s**.

Usable GigE payload: $125\,\text{MB/s} \times 8964/9038 = 125 \times 0.9918 = $ **124.0 MB/s** (upper bound).

150.4 > 124.0 ⇒ **not feasible**. Max frame rate ≈ $124.0 / 5.0135 = 24.7$ fps theoretical; with 20 % headroom, plan ≈ 19–20 fps.

Options: ROI, Mono8 → keep, use 5GigE/USB3/10GigE, or binning.`,
    },
    {
      title: 'Four cameras through one switch',
      problem: String.raw`Four 1.3 MP (1280 × 1024) Mono8 cameras at 60 fps are connected through a switch with a single 1 GbE uplink to the PC. Check feasibility and propose a fix.`,
      solution: String.raw`Per camera: $1280 \times 1024 = 1\,310\,720$ B × 60 = 78.6 MB/s. Four cameras: **314.6 MB/s**.

1 GbE uplink usable ≈ 124 MB/s ⇒ overloaded by 2.5×. Even with throughput limits, the *average* cannot fit.

Fixes: (a) a 10 GbE uplink (≈ 1.1 GB/s usable ⇒ 28 % utilisation), or (b) a 4-port GigE NIC with one camera per port (78.6/124 = 63 % per link), or (c) reduce rate.`,
    },
    {
      title: 'CoaXPress lane count',
      problem: String.raw`A 25 MP (5120 × 5120) camera outputs Mono10 packed at 150 fps. How many CXP-12 cables are needed?`,
      solution: String.raw`Pixels: $5120^2 = 26\,214\,400$. Bytes per frame (10 bit packed = 1.25 B/px): 32.77 MB. × 150 = **4.92 GB/s**.

CXP-12 payload ≈ 1.25 GB/s per cable ⇒ $4.92/1.25 = 3.93$ ⇒ 4 cables *at 98 % utilisation* – too little headroom after packet overhead. Practical answer: reduce to ≈ 130 fps on 4 × CXP-12, or use CXP-25 (2 cables ≈ 6.25 GB/s ⇒ 79 % utilisation).`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does GigE Vision stream over UDP instead of TCP?', a: 'A sensor produces data at a fixed rate and cannot slow down for TCP congestion control; UDP allows a simple FPGA sender, and selective resend restores reliability only where needed.' },
    { q: 'What are GVCP and GVSP?', a: 'GVCP is the UDP-based control protocol on port 3956 (discovery, register access, heartbeat, resend requests). GVSP is the streaming protocol carrying leader, payload and trailer packets of each image block.' },
    { q: 'Why do jumbo frames help?', a: 'Fewer packets per image ⇒ less per-packet header/IFG overhead (≈95 % → 99 % efficiency) and far fewer interrupts and packet-processing operations in the host.' },
    { q: 'What does GenICam add on top of GigE Vision or USB3 Vision?', a: 'A self-describing feature model: the camera\'s XML maps standard feature names (SFNC) to registers; GenTL provides a standard transport API, so applications are interface-independent.' },
    { q: 'What is the difference between a MIPI port and a lane?', a: 'A port is one CSI-2 receiver/connection; lanes are the differential data pairs within it. Bandwidth = lanes × lane rate × efficiency.' },
    { q: 'Why is Camera Link latency so deterministic?', a: 'Data is clocked synchronously with frame/line/data-valid qualifiers directly into a frame grabber, with no packet switching, retransmission or OS network stack.' },
    { q: 'List four places a GigE packet can be dropped.', a: 'Camera buffer overflow, CRC error on the cable, switch buffer overflow, NIC receive ring overflow, OS/filter driver, or no free SDK buffer.' },
  ],
  exercises: [
    {
      title: 'Design a 6-camera GigE network',
      task: String.raw`Six 2 MP (1920 × 1080) Mono8 cameras, hardware-triggered simultaneously at 25 fps, cable runs of 40 m. Design the topology (NICs, switches, uplinks), set packet size and inter-packet delay strategy, and estimate per-link utilisation. State what statistics you will monitor during commissioning.`,
      hint: String.raw`Per camera: 1920 × 1080 × 25 = 51.8 MB/s (≈ 42 % of a GigE link). Simultaneous triggering means bursts: all six cameras try to send their 2.07 MB frame at once. Either one NIC port per camera, or a switch with a 10 GbE uplink. Monitor resend count, lost frames, NIC receive discards.`,
    },
    {
      title: 'Read a GenICam XML',
      task: String.raw`Using your camera vendor's viewer (or Aravis/harvesters), download the GenICam XML of a camera. Find the nodes for ExposureTime, PixelFormat and GevSCPSPacketSize. Record their register addresses, types and access modes.`,
    },
  ],
  quiz: [
    { q: 'Which UDP port does GVCP use?', options: ['80', '3956', '4840', '502'], answer: 1, explanation: 'GVCP uses UDP port 3956 for discovery and control.' },
    { q: '1000BASE-T achieves 1 Gbit/s by…', options: ['One pair at 1 GBaud', 'Four pairs at 125 Mbaud PAM-5, 2 bits/symbol each', 'Two pairs at 500 Mbaud NRZ', 'Fibre only'], answer: 1, explanation: '4 × 125 Mbaud × 2 bit = 1000 Mbit/s per direction, all pairs full duplex.' },
    { q: 'Approximate GVSP efficiency with MTU 9000?', options: ['80 %', '90 %', '95 %', '99 %'], answer: 3, explanation: '8964 / 9038 ≈ 99.2 %.' },
    { q: 'What is the effect of a switch without jumbo-frame support when the camera uses 9000-byte packets?', options: ['Slightly slower images', 'Frames are dropped – usually no images at all', 'Automatic fragmentation, no issue', 'Camera falls back to TCP'], answer: 1, explanation: 'Oversized frames are discarded by the switch; GVSP packets never arrive.' },
    { q: 'Camera Link Base bandwidth at 85 MHz?', options: ['85 MB/s', '255 MB/s', '680 MB/s', '1.25 GB/s'], answer: 1, explanation: '24 bit × 85 MHz = 2.04 Gbit/s = 255 MB/s.' },
    { q: 'CXP-12 payload per cable?', options: ['≈ 625 MB/s', '≈ 1.25 GB/s', '≈ 1.56 GB/s', '≈ 12.5 GB/s'], answer: 1, explanation: '12.5 Gbit/s × 8/10 ÷ 8 = 1.25 GB/s.' },
    { q: 'Which GenICam component defines exact pixel bit layouts?', options: ['GenTL', 'SFNC', 'PFNC', 'GenCP'], answer: 2, explanation: 'PFNC is the Pixel Format Naming Convention.' },
    { q: 'Why does a debugger breakpoint often disconnect a GigE camera?', options: ['The NIC resets', 'The GVCP heartbeat stops and the camera releases control after the timeout', 'UDP times out', 'GenICam XML is reloaded'], answer: 1, explanation: 'Heartbeat expiry (default a few seconds) releases the control channel.' },
  ],
  flashcards: [
    { front: 'GVCP', back: 'GigE Vision Control Protocol – UDP 3956; discovery, register access, heartbeat, resend requests.' },
    { front: 'GVSP', back: 'GigE Vision Streaming Protocol – leader, payload, trailer packets per block with block/packet IDs.' },
    { front: 'Jumbo frame', back: 'Ethernet frame with MTU > 1500 (≈9000 B); fewer packets and less overhead per image.' },
    { front: 'Ethernet per-frame wire overhead', back: 'Preamble+SFD 8 + header 14 + FCS 4 + IFG 12 = 38 bytes.' },
    { front: 'GenTL producer', back: 'A .cti library implementing a transport (GigE Vision, USB3 Vision, CXP) behind the standard GenTL C API.' },
    { front: 'SFNC', back: 'Standard Features Naming Convention – common feature names like ExposureTime, TriggerMode.' },
    { front: 'MIPI CSI-2 virtual channel', back: 'Identifier allowing several logical streams to share one physical CSI-2 link.' },
    { front: 'Camera Link Full bandwidth', back: '64 bit × 85 MHz = 5.44 Gbit/s = 680 MB/s.' },
    { front: 'CoaXPress uplink', back: 'Low-speed host→camera channel for control and low-latency triggers on the same coax.' },
    { front: 'Inter-packet delay', back: 'Gap the camera inserts between GVSP packets to cap its throughput on shared links.' },
  ],
  glossary: [
    { term: 'PHY', definition: 'Physical-layer transceiver converting digital bits to line signals and back (coding, equalisation, CDR).' },
    { term: 'MAC address', definition: '48-bit hardware address of an Ethernet interface used for frame delivery within a LAN.' },
    { term: 'MTU', definition: 'Maximum Transmission Unit – largest IP packet a link carries without fragmentation.' },
    { term: 'GigE Vision', definition: 'A3 standard for camera control and streaming over Ethernet/UDP with GVCP and GVSP.' },
    { term: 'USB3 Vision', definition: 'A3 standard for machine-vision cameras over USB 3.x bulk transfers using GenCP control.' },
    { term: 'GenICam', definition: 'EMVA standard providing a generic programming interface (GenApi XML, SFNC, PFNC, GenTL) for cameras.' },
    { term: 'CoaXPress', definition: 'High-speed point-to-point camera interface over 75 Ω coax with power and low-latency uplink.' },
    { term: 'Camera Link', definition: 'LVDS-based parallel-serialised camera-to-frame-grabber interface with Base/Medium/Full/Deca configurations.' },
    { term: 'MIPI CSI-2', definition: 'Chip-to-chip camera serial interface over D-PHY or C-PHY used in embedded systems.' },
    { term: 'PoE', definition: 'Power over Ethernet – powering a device through its Ethernet cable (IEEE 802.3af/at/bt).' },
    { term: 'PTP', definition: 'Precision Time Protocol (IEEE 1588) for sub-microsecond clock synchronisation over Ethernet.' },
    { term: 'Frame grabber', definition: 'PCIe card that receives camera data (Camera Link, CXP) and DMA-writes frames into host memory.' },
  ],
  references: [
    { title: 'A3 – What Is CoaXPress?', url: 'https://www.automate.org/vision/vision-standards/coaxpress', kind: 'standard' },
    { title: 'Opto Engineering – Camera Link basics', url: 'https://www.opto-e.com/en/basics/camera-link', kind: 'reference' },
    { title: 'MIPI Alliance – D-PHY specification overview', url: 'https://www.mipi.org/specifications/d-phy', kind: 'standard' },
    { title: 'EMVA – GenICam standard', url: 'https://www.emva.org/standards-technology/genicam/', kind: 'standard' },
    { title: 'pyGigEVision – GigE Vision protocol overview (GVCP/GVSP)', url: 'https://pygigevision.readthedocs.io/en/latest/protocol.html', kind: 'documentation' },
    { title: 'LUCID – TCP vs UDP for 10GigE image transfer', url: 'https://www.thinklucid.com/tech-briefs/tcp-for-10gige-reliable-image-transfer/', kind: 'article' },
    { title: 'Basler – Interface comparison', url: 'https://www.baslerweb.com/en/learning/interface-comparison/', kind: 'article' },
    { title: 'Wireshark – GVCP display filter reference', url: 'https://wireshark.org/docs/dfref/g/gvcp.html', kind: 'documentation' },
  ],
};

export default chapter;
