import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm15',
  module: 15,
  title: 'Camera Bandwidth Calculations',
  description:
    'From pixel format and frame rate to bits on the wire: data generation rate, line rate vs usable payload, protocol and encoding overhead, multi-camera sharing and headroom.',
  domain: 'Acquisition & Bandwidth',
  difficulty: 'Intermediate',
  readingMinutes: 50,
  prerequisites: ['m11', 'm12', 'm13', 'm14'],
  related: ['m16', 'm17', 'm18', 'm19', 'm25'],
  calculators: ['bandwidth', 'multi-camera-bandwidth', 'raw-size', 'packed-unpacked', 'fps-interval', 'mipi-lane', 'compression-ratio'],
  simulators: ['bandwidth-pipeline', 'usb'],
  summary: String.raw`A camera is a **data generator**. Its output rate is fixed by physics and configuration: pixels per frame × bits per pixel × frames per second. Every interface between the sensor and the application has a **nominal line rate** (the signalling speed on the wire) and a smaller **usable payload throughput** after line encoding, packet headers, protocol handshakes, and host/controller limitations. A design is safe only if the generation rate stays below the usable throughput of the *narrowest shared link* with a healthy margin.

This chapter computes data rates carefully with explicit units (bits vs bytes, decimal vs binary), shows where overhead comes from layer by layer, compares USB, GigE, MIPI, Camera Link and CoaXPress, and explains multi-camera sharing, packet loss and buffer overflow.`,
  sections: [
    {
      id: 'generation-rate',
      title: 'Image data generation rate',
      body: String.raw`The raw rate at which a camera produces pixel data:

$$R_{gen} = W \times H \times b_{pp} \times f_{fps} \quad [\text{bit/s}]$$

where $b_{pp}$ is the **stored** bits per pixel of the transmitted pixel format (not the ADC bit depth):

| Pixel format | Stored bits/pixel |
|---|---|
| Mono8 / BayerRG8 | 8 |
| Mono10p / BayerRG10p (packed) | 10 |
| Mono12p / BayerRG12p (packed) | 12 |
| Mono12 / Mono16 / BayerRG12 (unpacked, 16-bit container) | 16 |
| RGB8 (RGB24) | 24 |
| RGB16 (RGB48) | 48 |
| YUV422 8-bit | 16 |

**Example:** 2448 × 2048 BayerRG8 at 75 fps:

$$R = 2448 \times 2048 \times 8 \times 75 = 3.008\times10^{9}\ \text{bit/s} \approx 3.01\ \text{Gb/s} = 376\ \text{MB/s}$$

> [!WARNING]
> A common error is to use the ADC bit depth (12) when the camera actually sends Mono8, or to use 12 when the format is unpacked in a 16-bit container. Always use the **pixel format** actually selected (GenICam PixelFormat).`,
    },
    {
      id: 'units',
      title: 'Units: bit/s, byte/s, decimal and binary prefixes',
      body: String.raw`Networking and interface specifications use **bits per second with decimal prefixes**: 1 Gb/s = $10^9$ bit/s. Storage and many SDKs use **bytes**, sometimes with binary prefixes.

| Unit | Value |
|---|---|
| 1 Mbps (Mb/s) | $10^6$ bit/s |
| 1 Gbps (Gb/s) | $10^9$ bit/s |
| 1 MB/s | $10^6$ byte/s = 8 Mb/s |
| 1 MiB/s | $2^{20}$ byte/s = 1 048 576 byte/s ≈ 8.389 Mb/s |
| 1 GB/s | $10^9$ byte/s = 8 Gb/s |

Conversions:

$$\text{MB/s} = \frac{\text{Mb/s}}{8} \qquad \text{Gb/s} = \frac{\text{MB/s}\times 8}{1000}$$

> [!MISCONCEPTION]
> "GigE = 1 GB/s." No — Gigabit Ethernet is 1 Gb/s ≈ 125 MB/s of raw MAC data rate, and less after headers.`,
    },
    {
      id: 'line-rate-vs-payload',
      title: 'Theoretical bandwidth vs usable payload throughput',
      body: String.raw`Bandwidth shrinks at every layer:

$$R_{usable} = R_{line} \times \eta_{encoding} \times \eta_{protocol} \times \eta_{host}$$

1. **Line rate** — symbol rate on the wire (e.g. 5 Gbaud for USB 5Gbps).
2. **Encoding efficiency** $\eta_{encoding}$ — 8b/10b sends 10 line bits per 8 data bits (80%); 128b/132b → 96.97%; 64b/66b → 96.97%.
3. **Protocol efficiency** $\eta_{protocol}$ — packet headers, CRCs, link commands, flow control, inter-packet gaps.
4. **Host/implementation efficiency** $\eta_{host}$ — host controller scheduling, DMA, driver buffer turnaround, CPU interrupt load.

Only the first two are cleanly defined by specifications. The rest depend on implementation and **must be measured** or taken from the camera manufacturer's tested values.

> [!PRINCIPLE]
> Never equate nominal interface line rate with guaranteed application throughput. Design against the **usable throughput** for your specific camera + cable + host controller + driver combination, and keep headroom.`,
    },
    {
      id: 'interface-table',
      title: 'Interface comparison: line rate, encoding and typical usable payload',
      body: String.raw`| Interface | Nominal line rate | Line encoding | Max data after encoding | Typical usable payload (assumption) | Cable length (typical) |
|---|---|---|---|---|---|
| USB 2.0 High-Speed | 480 Mb/s | NRZI + bit stuffing | < 60 MB/s | 35–45 MB/s | 5 m |
| USB 5Gbps (USB 3.2 Gen 1) | 5 Gb/s | 8b/10b | 500 MB/s | 350–400 MB/s | 3–5 m passive |
| USB 10Gbps (USB 3.2 Gen 2) | 10 Gb/s | 128b/132b | ≈ 1212 MB/s | 800–1000 MB/s | 1–3 m passive |
| USB 20Gbps (USB 3.2 Gen 2×2) | 2 × 10 Gb/s | 128b/132b | ≈ 2424 MB/s | 1.6–2.0 GB/s (host dependent) | ≤ 1 m passive |
| USB4 20/40 Gbps (v1), 80 Gbps (v2) | 20/40/80 Gb/s | 64b/66b (Gen 2), 128b/132b (Gen 3); PAM-3 signalling for 80G (Gen 4) | tunnelled | USB 3.x traffic tunnelled at USB 3.x rates | Type-C, short |
| GigE (1000BASE-T) | 1 Gb/s | 4D-PAM5 on 4 pairs | 125 MB/s | 115–120 MB/s (jumbo frames) | 100 m Cat5e/6 |
| 2.5GBASE-T | 2.5 Gb/s | PAM-16 / 64b/65b | 312.5 MB/s | ≈ 280–300 MB/s | 100 m Cat5e |
| 5GBASE-T | 5 Gb/s | PAM-16 / 64b/65b | 625 MB/s | ≈ 560–600 MB/s | 100 m Cat6 |
| 10GBASE-T | 10 Gb/s | PAM-16 / 64b/65b | 1250 MB/s | ≈ 1100–1200 MB/s | 100 m Cat6a |
| MIPI CSI-2 over D-PHY | per lane: up to 2.5 Gb/s (v1.2), 4.5 Gb/s (v2.5), 9 Gb/s (v3.0, standard channel) | none on the HS lane (8-bit bytes) | lanes × rate | packet overhead small; per sensor config | cm (board/FFC) |
| MIPI CSI-2 over C-PHY | per trio: up to 13.7 Gb/s (6-wirestate), 17.8 Gb/s (18-wirestate, v3.0) | 3-phase symbol coding | trios × rate | per config | cm |
| Camera Link Base / Medium / Full / Deca | 85 MHz × 24 / 48 / 64 / 80 bit | parallel LVDS | 255 / 510 / 680 / 850 MB/s | ≈ nominal (no packets) | ≤ 10 m (lower at 85 MHz) |
| CoaXPress CXP-6 / CXP-12 (per link) | 6.25 / 12.5 Gb/s | 8b/10b | 625 / 1250 MB/s | ≈ 600 / 1200 MB/s per link; links aggregate | 35–100 m coax |

> [!ASSUMPTION]
> The "typical usable payload" column is an engineering estimate for planning, not a specification. It varies with camera firmware, host controller chipset, driver, packet size and CPU load. VisionLab's bandwidth calculator makes these efficiencies configurable for this reason.

> [!VERIFIED]
> USB-IF naming: "USB 5Gbps", "USB 10Gbps", "USB 20Gbps" correspond to USB 3.2 Gen 1, Gen 2 and Gen 2×2; USB4 versions are marketed as "USB 40Gbps" and "USB 80Gbps" (USB-IF announcement, October 2022). MIPI C-PHY v3.0 rates (13.7 and 17.8 Gb/s per trio) and D-PHY v3.0 (9 Gb/s standard channel, 11 Gb/s short channel) are from mipi.org.`,
    },
    {
      id: 'protocol-overhead',
      title: 'Protocol overhead worked bottom-up: GigE Vision streaming',
      body: String.raw`A GigE Vision camera streams image data with **GVSP** packets over UDP/IP/Ethernet. For each packet, bytes on the wire besides the image payload:

| Item | Bytes |
|---|---|
| Preamble + start frame delimiter | 8 |
| Ethernet header (dst MAC, src MAC, EtherType) | 14 |
| IPv4 header | 20 |
| UDP header | 8 |
| GVSP header (standard ID) | 8 |
| Frame check sequence (CRC-32) | 4 |
| Inter-frame gap (idle) | 12 |

With MTU (IP packet size) $M$, payload per packet $P = M - 20 - 8 - 8 = M - 36$; wire bytes per packet $= M + 38$.

$$\eta_{protocol} = \frac{M-36}{M+38}$$

| MTU | Payload | Wire bytes | Efficiency | Max payload at 1 Gb/s |
|---|---|---|---|---|
| 1500 | 1464 | 1538 | 95.19% | 119.0 MB/s |
| 9000 (jumbo) | 8964 | 9038 | 99.18% | 124.0 MB/s |

> [!CALCULATED]
> Jumbo frames raise the theoretical payload limit from ≈119 to ≈124 MB/s, but the larger benefit in practice is **fewer packets per second** (≈13 800/s instead of ≈81 000/s), which reduces host interrupt and CPU load — a major cause of packet loss.

Additional real-world overheads: leader/trailer packets per frame, resend traffic, control channel (GVCP) traffic, and inter-packet delay deliberately inserted to avoid switch buffer overflow.`,
    },
    {
      id: 'usb-overhead',
      title: 'Protocol overhead on USB 3.x',
      body: String.raw`USB 5Gbps uses 8b/10b: 5 Gbaud × 0.8 = 4 Gb/s = 500 MB/s of 8-bit data symbols. On top of this:

- Each data packet carries a header (Data Packet Header, 16 bytes incl. link control word) plus a 4-byte CRC-32 on a payload of up to 1024 bytes for bulk endpoints.
- Link-layer commands (flow control credits, acknowledgements) and SKP ordered sets for clock compensation consume symbols.
- Bulk transfers are scheduled by the **xHCI host controller**; bursts (up to 16 packets) and streams improve efficiency.

The result: well-designed USB3 Vision cameras on good host controllers typically reach about 350–400 MB/s for a single device. Shared controllers, hubs and older chipsets reduce this.

> [!MODEL]
> $1024/(1024+16+4) \approx 98\%$ per packet is an upper bound for header overhead; link-level flow control, SKPs and host scheduling usually dominate the remaining loss.`,
    },
    {
      id: 'multi-camera',
      title: 'Multiple cameras: shared USB controllers and Ethernet switches',
      body: String.raw`The relevant limit is the **narrowest shared link** on each camera's path:

$$\sum_{i \in \text{link}} R_{gen,i} \le R_{usable,link} \times (1 - m)$$

where $m$ is the safety margin (e.g. 0.2 = 20%).

**USB:** a PC may have several USB-A/C ports but only one xHCI controller behind them; ports on a hub share the hub's upstream link. A USB3 Vision camera at 300 MB/s plus another at 300 MB/s on the same controller exceed ~400 MB/s usable. Use separate controllers (PCIe USB cards with one controller per port).

**Ethernet:** four GigE cameras into a switch with a single 1 GigE uplink to the PC share 1 Gb/s. Options: a multi-port NIC (one port per camera), or a switch with a 10GigE uplink and a 10GigE NIC. Also consider simultaneous triggering: all cameras send their frames at the same moment, creating bursts that the switch must buffer.

> [!TROUBLESHOOT]
> Burst-induced packet loss at switches can occur even if the **average** rate is fine. Use GigE Vision inter-packet delay or frame-transmission delay per camera to stagger the bursts.`,
    },
    {
      id: 'loss-overflow',
      title: 'Packet loss, buffer overflow and bottlenecks',
      body: String.raw`**Packet loss** (Ethernet): a packet is discarded by a switch with a full buffer, a NIC with a full receive ring, or the host OS when the driver cannot service interrupts quickly enough. GigE Vision detects missing packet IDs and may issue **resend** requests; the camera must still hold the data in its frame memory.

**Buffer overflow** (any interface): when the generation rate exceeds the drain rate, the queue grows until it hits capacity:

$$t_{overflow} = \frac{C_{buffer}}{R_{in} - R_{out}}$$

Example: a camera with 256 MB frame memory generating 150 MB/s on a 115 MB/s link overflows after $256/(150-115)\approx 7.3$ s of continuous acquisition — useful for short bursts, not for sustained streaming.

**Sustained throughput** is the long-run rate at which the system delivers frames without growing queues. Burst capacity (buffers) only hides short-term excesses.

> [!PRINCIPLE]
> Bottleneck = the stage with the lowest capacity relative to its load. Everything upstream queues; everything downstream starves.`,
    },
    {
      id: 'headroom',
      title: 'Bandwidth headroom and safety margin',
      body: String.raw`**Utilisation** of a link:

$$U = \frac{R_{required}}{R_{usable}}$$

**Headroom** is $1-U$. Practical guidance:

| Utilisation | Assessment |
|---|---|
| < 60% | Comfortable |
| 60–80% | Acceptable with good hardware; test under load |
| 80–90% | Risky; sensitive to host load and cable quality |
| > 90% | Expect intermittent drops |

Reasons to keep margin: control traffic, resend traffic, temperature-dependent cable losses, host CPU spikes, OS updates, antivirus, and future feature additions (higher FPS, extra camera).`,
    },
    {
      id: 'compression',
      title: 'Compressed streams',
      body: String.raw`Some cameras (and most IP/consumer cameras) compress on board (JPEG, H.264/H.265). Then:

$$R = S_{compressed} \times f_{fps} \quad \text{or} \quad R = \frac{R_{uncompressed}}{CR}$$

The compression ratio varies with scene content and noise, so plan using the **worst-case** (largest) frame size, not the average. Lossy compression is usually unacceptable for metrology because it alters edge positions and grey levels (Module 12).`,
    },
    {
      id: 'mipi-lanes',
      title: 'MIPI CSI-2 lane bandwidth',
      body: String.raw`In embedded systems the sensor connects directly to a processor via MIPI CSI-2. Each **lane** is a differential pair carrying high-speed data; one additional pair carries the clock (D-PHY). Required lane rate:

$$R_{lane} = \frac{W \times H \times b_{pp} \times f_{fps} \times (1 + o_{blank})}{N_{lanes}}$$

where $o_{blank}$ accounts for horizontal/vertical blanking and packet headers (often 10–25%, sensor-dependent).

**Example:** 1920 × 1080 RAW10 at 60 fps, 4 lanes, 20% overhead:

$$\frac{1920\times1080\times10\times60\times1.2}{4} = 373\ \text{Mb/s per lane}$$

> [!WARNING]
> A **port** is a physical CSI-2 receiver/interface; a **lane** is one data pair within it. Processor documentation often lists maximum lanes per port, maximum per-lane rate and total throughput separately — all three must be satisfied.`,
    },
    {
      id: 'design-method',
      title: 'Bandwidth design method and troubleshooting',
      body: String.raw`1. Fix the **pixel format** and **packing** actually required by the application (do not send 16-bit containers when 8 bits suffice).
2. Compute $R_{gen}$ per camera at the target FPS.
3. Map each camera's path: camera → cable → hub/switch → controller/NIC → PCIe → RAM.
4. Sum loads per shared link; compare with usable throughput × (1 − margin).
5. Check bursts (simultaneous triggers) and buffer capacities.
6. Measure with the SDK: achieved frame rate, bandwidth counters, lost packets, resends.

> [!TROUBLESHOOT]
> Achieved FPS below expected? Check in this order: exposure limit → sensor readout limit (ROI) → camera's DeviceLinkThroughputLimit or packet delay settings → link speed negotiated (USB 2.0 fallback, 100 Mb Ethernet) → host controller sharing → host CPU/processing.`,
    },
  ],
  keyFormulas: [
    { label: 'Data generation rate', tex: String.raw`R_{gen} = W\,H\,b_{pp}\,f_{fps}` },
    { label: 'Bytes per second from bits', tex: String.raw`R_{B/s} = \frac{R_{bit/s}}{8}` },
    { label: 'Usable throughput', tex: String.raw`R_{usable} = R_{line}\,\eta_{enc}\,\eta_{prot}\,\eta_{host}` },
    { label: 'GigE Vision packet efficiency', tex: String.raw`\eta = \frac{M-36}{M+38}` },
    { label: 'Link utilisation', tex: String.raw`U = \frac{\sum R_{gen,i}}{R_{usable}}` },
    { label: 'MIPI per-lane rate', tex: String.raw`R_{lane} = \frac{W H b_{pp} f (1+o)}{N_{lanes}}` },
    { label: 'Buffer overflow time', tex: String.raw`t = \frac{C}{R_{in}-R_{out}}` },
  ],
  workedExamples: [
    {
      title: '5 MP Mono8 at 60 fps on USB 5Gbps',
      problem: String.raw`A 2448 × 2048 (5.01 MP) camera streams Mono8 at 60 fps over USB 5Gbps. Assume a usable throughput of 380 MB/s. Is it feasible? What about Mono12p and Mono16?`,
      solution: String.raw`- Pixels: $2448\times2048 = 5\,013\,504$.
- Mono8: $5\,013\,504 \times 1\ \text{B} \times 60 = 300.8$ MB/s (2.41 Gb/s). Utilisation $300.8/380 = 79\%$ — **feasible but tight**.
- Mono12p: ×1.5 → 451.2 MB/s → 119% — **not feasible** at 60 fps; max ≈ $380/(5.0135\times1.5) = 50.5$ fps.
- Mono16: ×2 → 601.6 MB/s → 158% — max ≈ 37.9 fps.

> [!CALCULATED]
> Choose Mono8 if 8-bit is sufficient, or reduce FPS/ROI, or move to USB 10Gbps / 10GigE / CoaXPress for 12-bit at 60 fps.`,
    },
    {
      title: 'Four GigE cameras through one switch',
      problem: String.raw`Four 1920 × 1200 Mono8 GigE cameras run at 30 fps each. They are connected to a switch whose uplink to the PC is 1 GigE. Usable payload assumed 115 MB/s. Feasible?`,
      solution: String.raw`- Per camera: $1920\times1200\times1\times30 = 69.12$ MB/s.
- Total: $4 \times 69.12 = 276.5$ MB/s.
- Uplink utilisation: $276.5/115 = 240\%$ — **not feasible**.

Options: (a) 4-port GigE NIC, one camera per port (each 60% utilised); (b) switch with 10GigE uplink + 10GigE NIC ($276.5/1100 \approx 25\%$); (c) reduce to 12 fps each ($4\times27.6=110.6$ MB/s ≈ 96% — too tight).`,
    },
    {
      title: 'Required MIPI lanes',
      problem: String.raw`A 4056 × 3040 RAW12 sensor must run at 30 fps over MIPI D-PHY lanes limited to 1.5 Gb/s each. Assume 15% overhead. How many lanes?`,
      solution: String.raw`- Data: $4056\times3040\times12\times30 = 4.439\times10^9$ bit/s.
- With overhead: $4.439\times1.15 = 5.105$ Gb/s.
- Lanes: $5.105/1.5 = 3.40$ → **4 lanes** (at ≈1.28 Gb/s each).`,
    },
  ],
  revisionQuestions: [
    { q: 'Why is the usable payload of USB 5Gbps far below 625 MB/s (5 Gb/s ÷ 8)?', a: '8b/10b encoding reduces it to 500 MB/s; packet headers, link commands, SKP sets, flow control and host scheduling reduce it further to ~350–400 MB/s in practice.' },
    { q: 'What bits-per-pixel value should be used for Mono12 unpacked?', a: '16 bits: the 12 valid bits occupy a 16-bit container.' },
    { q: 'Why do jumbo frames help GigE Vision even though they only raise efficiency from ~95% to ~99%?', a: 'They reduce the number of packets and interrupts per second by ~6×, lowering CPU load and the chance of packet drops.' },
    { q: 'What is the difference between a MIPI port and a lane?', a: 'A port is a CSI-2 receiver interface; a lane is one differential data pair within it.' },
    { q: 'Why should bandwidth be planned with worst-case compressed frame size?', a: 'Compression ratio depends on content and noise; a complex or noisy scene can produce much larger frames than the average.' },
    { q: 'Where is the bottleneck when four GigE cameras share a 1 GigE uplink?', a: 'The switch uplink to the host — all streams must fit within its usable throughput.' },
  ],
  exercises: [
    {
      title: 'Audit your own system',
      task: String.raw`List every camera in a system you work on, with resolution, pixel format, FPS and interface. Draw the path to host RAM, identify shared links, compute utilisation per link, and compare with measured SDK bandwidth statistics.`,
    },
    {
      title: 'Interface selection',
      task: String.raw`An application needs 12-bit 12 MP images at 40 fps with 15 m cable length. Compute the data rate and select candidate interfaces from the comparison table. Justify the choice.`,
      hint: String.raw`12 MP × 1.5 B × 40 = 720 MB/s (packed). 15 m rules out passive USB 10Gbps; candidates: 10GigE (~1100 MB/s usable), CoaXPress CXP-12 single link (~1200 MB/s), or 2× CXP-6.`,
    },
  ],
  quiz: [
    { q: '1 Gb/s equals how many MB/s (decimal)?', options: ['1000', '125', '128', '100'], answer: 1, explanation: '10^9 bits / 8 = 1.25×10^8 bytes = 125 MB/s.' },
    { q: 'USB 5Gbps line encoding is:', options: ['NRZI', '8b/10b', '128b/132b', 'PAM-4'], answer: 1, explanation: 'USB 3.2 Gen 1 uses 8b/10b.' },
    { q: 'USB 10Gbps line encoding is:', options: ['8b/10b', '64b/66b', '128b/132b', 'Manchester'], answer: 2, explanation: 'USB 3.2 Gen 2 introduced 128b/132b.' },
    { q: '1920×1080 Mono8 at 50 fps generates:', options: ['103.7 MB/s', '82.9 MB/s', '829 Mb/s and 103.7 MB/s', 'Both A and C'], answer: 3, explanation: '2 073 600 × 50 = 103.68 MB/s = 829.4 Mb/s.' },
    { q: 'Camera Link Base nominal throughput is about:', options: ['125 MB/s', '255 MB/s', '680 MB/s', '1.25 GB/s'], answer: 1, explanation: '85 MHz × 24 bits = 2.04 Gb/s = 255 MB/s.' },
    { q: 'Link utilisation 92% suggests:', options: ['Comfortable headroom', 'Risk of intermittent drops', 'Underused link', 'Encoding error'], answer: 1, explanation: 'Above ~90% small disturbances cause drops.' },
    { q: 'Which value goes into the data rate formula for BayerRG12p?', options: ['8 bits', '12 bits', '16 bits', '36 bits'], answer: 1, explanation: 'Packed 12-bit: 12 stored bits per pixel.' },
    { q: 'GigE Vision streaming protocol is:', options: ['GVCP', 'GVSP', 'TCP', 'RTSP'], answer: 1, explanation: 'GVSP carries image data over UDP; GVCP is control.' },
  ],
  flashcards: [
    { front: 'Data generation rate', back: 'W × H × stored bits/pixel × FPS.' },
    { front: 'Line rate', back: 'Nominal signalling rate on the physical link (e.g. 5 Gb/s), before encoding and protocol overhead.' },
    { front: '8b/10b efficiency', back: '80%: 10 line bits per 8 data bits.' },
    { front: '128b/132b efficiency', back: '≈ 96.97%.' },
    { front: 'GigE usable payload (typ.)', back: '≈ 115–120 MB/s with jumbo frames (assumption; measure).' },
    { front: 'USB 5Gbps usable (typ.)', back: '≈ 350–400 MB/s per device (assumption; measure).' },
    { front: 'Utilisation', back: 'Required / usable throughput; keep ≲ 80%.' },
    { front: 'Narrowest shared link', back: 'The link whose summed load relative to capacity is highest; sets feasibility.' },
    { front: 'Jumbo frame', back: 'Ethernet frame with MTU > 1500 (commonly 9000 bytes) to reduce per-packet overhead and interrupts.' },
    { front: 'MIPI lane', back: 'One differential high-speed data pair in a CSI-2 link.' },
  ],
  glossary: [
    { term: 'Usable throughput', definition: 'Payload rate achievable by the application after all encoding, protocol and implementation overheads.' },
    { term: 'Protocol overhead', definition: 'Bytes/time spent on headers, CRCs, handshakes and control rather than payload.' },
    { term: 'Encoding overhead', definition: 'Extra line bits added by line codes such as 8b/10b for DC balance and clock recovery.' },
    { term: 'Headroom', definition: 'Unused fraction of link capacity reserved for bursts and disturbances.' },
    { term: 'Inter-packet delay', definition: 'Deliberate gap between GigE Vision packets to limit burst rates.' },
    { term: 'MTU', definition: 'Maximum Transmission Unit: largest IP packet size on a link.' },
    { term: 'Sustained throughput', definition: 'Rate maintainable indefinitely without queue growth.' },
    { term: 'Bottleneck', definition: 'Stage or link with the least capacity relative to demand.' },
  ],
  references: [
    { title: 'USB-IF: USB 80Gbps announcement and simplified naming (Oct 2022)', url: 'https://www.usb.org/sites/default/files/2022-10/USB-IF%20USB%2080Gbps%20Announcement_FINAL.pdf', kind: 'standard' },
    { title: 'USB-IF Document Library (USB 3.2, USB4 specifications)', url: 'https://www.usb.org/documents', kind: 'standard' },
    { title: 'MIPI C-PHY specification overview', url: 'https://www.mipi.org/specifications/c-phy', kind: 'standard' },
    { title: 'MIPI D-PHY specification overview', url: 'https://www.mipi.org/specifications/d-phy', kind: 'standard' },
    { title: 'GigE Vision — A3 vision standards', url: 'https://www.automate.org/vision/vision-standards/vision-standards-gige-vision', kind: 'standard' },
    { title: 'Camera Link — A3 vision standards', url: 'https://www.automate.org/vision/vision-standards/vision-standards-camera-link', kind: 'standard' },
    { title: 'CoaXPress — JIIA / CoaXPress standard', url: 'https://www.coaxpress.com/', kind: 'standard' },
    { title: 'USB3 Vision — A3 vision standards', url: 'https://www.automate.org/vision/vision-standards/vision-standards-usb3-vision', kind: 'standard' },
  ],
};

export default chapter;
