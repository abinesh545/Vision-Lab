import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm18',
  module: 18,
  title: 'USB Hardware and Communication Mechanisms',
  description:
    'USB from copper to callback: connectors and pinouts, versions and naming, differential signalling, SerDes, clock recovery, NRZI, bit stuffing, 8b/10b, 128b/132b, scrambling, packets and CRC, xHCI, DMA, drivers and SDKs.',
  domain: 'Camera Hardware & Interfaces',
  difficulty: 'Advanced',
  readingMinutes: 70,
  prerequisites: ['m15', 'm17'],
  related: ['m19', 'm23', 'm25'],
  calculators: ['bandwidth', 'multi-camera-bandwidth'],
  simulators: ['usb', 'bandwidth-pipeline'],
  summary: String.raw`USB is a layered system. At the bottom, **voltages on twisted differential pairs** change in time; a **PHY** turns these into bits by equalising the signal, recovering a clock from the transitions, deserialising and **decoding** (NRZI + bit-stuffing in USB 2.0, 8b/10b in USB 5Gbps, 128b/132b in USB 10/20Gbps). The **link layer** checks CRCs and acknowledges packets; the **protocol layer** groups packets into transfers addressed to endpoints. In the PC, the **xHCI host controller** performs all of this in hardware and moves payload directly into RAM by **DMA**, following descriptors (TRBs) that the **driver** placed in memory. The driver then notifies the **SDK**, which hands an image buffer to your **application**.

This chapter walks the path physically and logically, and the USB simulator lets you encode and decode bits yourself.`,
  sections: [
    {
      id: 'layer-model',
      title: 'The USB layer model at a glance',
      body: String.raw`| Layer | Camera side | Cable | Host side | Data unit |
|---|---|---|---|---|
| Application | Firmware (U3V/UVC device logic) | — | Application + SDK | Images, features |
| Function / class | USB3 Vision, UVC class | — | Class/vendor driver | Transfers, blocks |
| Protocol | Device controller | — | xHCI controller + USB stack | Transactions, packets |
| Link | Device controller | — | xHCI controller | Packets, link commands, CRC |
| Physical (PHY) | SerDes + drivers | Twisted pairs, shields | SerDes + receivers | Symbols / voltages |

> [!PRINCIPLE]
> Electrical decoding into bits and bytes happens **inside the PHY of the host controller** (a chip on the motherboard, in the chipset/CPU, or on a PCIe card). The CPU never sees voltages or line codes; it sees bytes already sitting in RAM.`,
    },
    {
      id: 'connectors',
      title: 'Connectors: Type-A, Type-B, Mini, Micro and Type-C',
      body: String.raw`A **connector** is the mechanical/electrical plug; it is not the same thing as a **communication standard**. The same Type-C connector can carry USB 2.0, USB 5/10/20Gbps, USB4, DisplayPort or only power.

| Connector | Contacts | Typical use | Max standard commonly carried |
|---|---|---|---|
| Type-A (USB 2.0) | 4 | Host ports | USB 2.0 |
| Type-A (USB 3.x, often blue) | 9 | Host ports | USB 10Gbps |
| Type-B (USB 2.0) | 4 | Printers, devices | USB 2.0 |
| Type-B (USB 3.x) | 9 | Devices | USB 5Gbps |
| Mini-B | 5 | Older devices | USB 2.0 |
| Micro-B (USB 2.0) | 5 | Phones (older), small devices | USB 2.0 |
| Micro-B (USB 3.x) | 10 | Some industrial cameras, external drives | USB 5Gbps |
| Type-C | 24 | Modern hosts and devices, reversible | USB 2.0 … USB4 80Gbps |

**USB 3.x Type-A pinout**

| Pin | Signal | Purpose |
|---|---|---|
| 1 | VBUS | +5 V |
| 2 | D− | USB 2.0 differential pair |
| 3 | D+ | USB 2.0 differential pair |
| 4 | GND | Power ground |
| 5 | SSRX− | SuperSpeed receive pair (host side) |
| 6 | SSRX+ | SuperSpeed receive pair |
| 7 | GND_DRAIN | Signal ground / shield drain |
| 8 | SSTX− | SuperSpeed transmit pair |
| 9 | SSTX+ | SuperSpeed transmit pair |

**Micro-B / Mini-B (USB 2.0):** 1 VBUS, 2 D−, 3 D+, 4 ID (OTG role detection), 5 GND.

**Type-C receptacle (side A; side B mirrored)**

| Pin | A side | B side |
|---|---|---|
| 1 | GND | GND |
| 2 | TX1+ | TX2+ |
| 3 | TX1− | TX2− |
| 4 | VBUS | VBUS |
| 5 | CC1 | CC2 |
| 6 | D+ | D+ |
| 7 | D− | D− |
| 8 | SBU1 | SBU2 |
| 9 | VBUS | VBUS |
| 10 | RX2− | RX1− |
| 11 | RX2+ | RX1+ |
| 12 | GND | GND |

Type-C reversibility: the **CC** (configuration channel) pins detect plug orientation and attachment (via pull-up Rp on the source and pull-down Rd on the sink); a multiplexer then routes the active SuperSpeed lane. Two SuperSpeed lanes (TX1/RX1 and TX2/RX2) exist; USB 20Gbps (Gen 2×2) and USB4 use both.

> [!WARNING]
> Industrial cameras often use **screw-locking** Micro-B or Type-C connectors. Unlocked consumer connectors are a frequent cause of intermittent link drops on vibrating machines.`,
    },
    {
      id: 'power',
      title: 'Power and data lines, USB Power Delivery',
      body: String.raw`**VBUS** carries +5 V nominal from host to device. Default current budgets (without negotiation):

| Mode | Current | Power at 5 V |
|---|---|---|
| USB 2.0 port | 500 mA | 2.5 W |
| USB 3.x port | 900 mA | 4.5 W |
| Type-C Current @ 1.5 A (advertised via CC) | 1.5 A | 7.5 W |
| Type-C Current @ 3.0 A | 3.0 A | 15 W |

**USB Power Delivery (PD)** negotiates higher voltages/currents by exchanging messages over the **CC wire** using BMC (biphase mark) coding: up to 20 V × 5 A = 100 W (Standard Power Range) and, since PD 3.1, up to 48 V × 5 A = 240 W (Extended Power Range, requires EPR-rated cables).

Data lines are **separate** from power: D+/D− (USB 2.0) and TX/RX pairs (SuperSpeed). Ground return and shield matter for signal integrity: the shield should be bonded to chassis at the connector.

> [!TROUBLESHOOT]
> Camera disconnects when exposure or frame rate increases → power draw spikes (sensor/FPGA activity) causing VBUS sag across long thin cables; measure VBUS at the camera under load or use a powered hub/external supply.`,
    },
    {
      id: 'versions',
      title: 'USB versions and naming conventions',
      body: String.raw`| Specification name | Old/alternative names | Marketing name (USB-IF) | Signalling rate | Line code | Lanes |
|---|---|---|---|---|---|
| USB 1.0 / 1.1 | Low Speed / Full Speed | — | 1.5 Mb/s / 12 Mb/s | NRZI + bit stuffing | D+/D− |
| USB 2.0 | High Speed | — | 480 Mb/s | NRZI + bit stuffing | D+/D− |
| USB 3.2 Gen 1 | USB 3.0, USB 3.1 Gen 1, "SuperSpeed" | USB 5Gbps | 5 Gb/s | 8b/10b | 1 × (TX+RX) |
| USB 3.2 Gen 2 | USB 3.1 Gen 2, "SuperSpeed+ 10Gbps" | USB 10Gbps | 10 Gb/s | 128b/132b | 1 |
| USB 3.2 Gen 2×2 | "SuperSpeed USB 20Gbps" | USB 20Gbps | 2 × 10 Gb/s | 128b/132b | 2 (Type-C only) |
| USB4 v1 | — | USB 20Gbps / USB 40Gbps | 2 × 10 / 2 × 20 Gb/s | 64b/66b, 128b/132b | 2 |
| USB4 v2 | — | USB 80Gbps | 2 × 40 Gb/s (120 Gb/s asymmetric option) | PAM-3 based | 2 |

> [!VERIFIED]
> In 2022 USB-IF simplified consumer branding to performance-based names (USB 5Gbps, 10Gbps, 20Gbps, 40Gbps, 80Gbps) and dropped "SuperSpeed" from logos (USB-IF announcement, October 2022). The underlying specification names (USB 3.2 Gen 1/Gen 2/Gen 2×2) remain in technical documents.

> [!MISCONCEPTION]
> "USB 3.1" does not identify a speed — it may mean 5 or 10 Gb/s. Always ask for the **Gen** or the Gbps number. And "USB-C" is a connector, not a speed.

**USB4 and cameras:** USB4 *tunnels* USB 3.x traffic. A USB3 Vision camera on a USB4 port still communicates using USB 3.x protocol, at most at the tunnelled USB 3.x rate (10 Gb/s, or 20 Gb/s on USB4 hosts supporting USB 3.2 Gen 2×2 tunnelling).`,
    },
    {
      id: 'electrical-basics',
      title: 'Electrons vs electromagnetic signals, voltage and current',
      body: String.raw`A common mental error is to imagine bits as electrons travelling from camera to PC. In reality:

- **Electron drift velocity** in a copper conductor is tiny — on the order of fractions of a millimetre per second for typical currents.
- What travels quickly is the **electromagnetic wave** guided by the pair of conductors. In a cable it propagates at roughly 60–80% of the speed of light (the cable's velocity factor), ≈ 0.2 m/ns.
- A **bit** is a pattern of voltage between the two wires of a pair that moves along the cable as a wave.

At 5 Gb/s a bit lasts **200 ps**; at 0.2 m/ns the bit occupies $0.2\times200 = 40$ mm of cable. A 3 m cable therefore holds ~75 bits "in flight".

**Voltage** is the potential difference that drives current; **current** is the flow of charge. A USB 2.0 HS transmitter is a **current-mode driver**: it steers ≈17.78 mA into one wire or the other of the pair; with 45 Ω termination at each end (≈ 22.5 Ω effective), this produces ≈400 mV on the selected line.

> [!PRINCIPLE]
> At gigabit rates, cables are **transmission lines**: their characteristic impedance (90 Ω differential for USB) must match the terminations, or reflections distort the waveform. That is why USB 3 cable quality, length and connectors matter so much.`,
    },
    {
      id: 'differential-signaling',
      title: 'Differential signalling',
      body: String.raw`USB (all versions except Low/Full Speed control states) transmits each bit on a **differential pair**: two conductors carrying complementary signals, $V_+$ and $V_-$. The receiver evaluates only the **difference**:

$$V_{diff} = V_+ - V_-$$

Why this works:

1. **Common-mode noise rejection:** interference couples almost equally onto both twisted wires ($V_{noise}$ on each); it cancels in $V_+ - V_-$.
2. **Low emissions:** equal and opposite currents create fields that largely cancel.
3. **Low swing, high speed:** small voltage swings (hundreds of mV) can be detected reliably because noise is rejected, so edges can be fast.

| Link | Differential impedance | Typical differential swing |
|---|---|---|
| USB 2.0 High-Speed | 90 Ω | ≈ 400 mV (single-ended high level) |
| USB 5/10Gbps | 90 Ω (AC-coupled) | ≈ 0.8–1.2 V peak-to-peak differential at transmitter |

USB 2.0 uses **one** pair (D+/D−) for both directions. SuperSpeed adds **two dedicated pairs**: one TX, one RX per lane.

> [!TROUBLESHOOT]
> A damaged or poorly shielded USB 3 cable often still works at **USB 2.0** because D+/D− (480 Mb/s) is more tolerant than the 5 Gb/s pairs. The device then enumerates as High-Speed — the classic "SuperSpeed falls back to USB 2.0" symptom.`,
    },
    {
      id: 'tx-rx-equalization',
      title: 'Transmitter, receiver and signal equalisation',
      body: String.raw`Cables attenuate high frequencies more than low ones (skin effect and dielectric loss). A fast edge becomes a slow ramp, and neighbouring bits smear into each other (**inter-symbol interference**, ISI). Countermeasures:

- **Transmitter de-emphasis / pre-shoot (FIR equalisation):** the transmitter reduces the amplitude of repeated bits (or boosts transitions) so that after cable loss the spectrum is flatter.
- **Receiver CTLE** (continuous-time linear equaliser): an analog high-pass/peaking filter that boosts high frequencies.
- **DFE** (decision-feedback equaliser, at 10 Gb/s and above): subtracts the estimated ISI from previous decided bits.

The quality of the received signal is visualised as an **eye diagram**: overlaying many bit periods. A wide-open eye means reliable sampling; a closed eye means bit errors.

**Link training:** USB 3 links perform a training sequence (Polling.LFPS, TS1/TS2 ordered sets) at power-up to establish symbol lock and equaliser settings before any data flows.`,
    },
    {
      id: 'duplex',
      title: 'Half-duplex and full-duplex physical links',
      body: String.raw`**USB 2.0 is half-duplex:** a single pair is shared, so only one side transmits at a time. The host **polls** devices (sends an IN token); the device answers with data or NAK; the host acknowledges. Turnaround times and polling overhead are part of why USB 2.0 rarely exceeds ~40 MB/s.

**USB 3.x is dual-simplex (full-duplex):** separate TX and RX pairs allow simultaneous transmission in both directions. Data flow is asynchronous: the device notifies the host when it is ready (ERDY), credits-based flow control manages buffer space, and many packets can be in flight ("bursting").

> [!PRINCIPLE]
> USB is **host-centric** in all versions: devices only transmit in response to host scheduling. Even a camera streaming at 380 MB/s is technically answering the host's continuous stream of IN requests (bulk transfers).`,
    },
    {
      id: 'phy',
      title: 'The PHY: SerDes, PLL and clock-and-data recovery',
      body: String.raw`The **PHY** (physical layer device) sits between the cable and the link-layer logic. On the receive side:

1. **Analog front end:** termination (90 Ω), CTLE equaliser, amplifier.
2. **Clock and Data Recovery (CDR):** there is **no clock wire** in USB. The receiver must extract timing from the data transitions. A CDR is a phase-tracking loop that adjusts a local sampling clock so that it samples each bit in the middle of the eye.
3. **Sampler/slicer:** decides 0 or 1 at each recovered clock edge.
4. **Deserialiser:** collects serial bits into parallel words (e.g. 10 bits for 8b/10b → one symbol; or 32/40-bit parallel buses at lower clock rate).
5. **Symbol alignment:** finds symbol boundaries (comma detection K28.5 in 8b/10b; block sync headers in 128b/132b).
6. **Decoder and descrambler:** 10b→8b decoding / 132b→128b, then descrambling, yielding data bytes for the link layer.
7. **Elastic buffer:** compensates the small frequency difference (ppm) between the sender's clock and the receiver's local clock by inserting/removing SKP symbols.

On the transmit side the order is reversed: scrambler → encoder → **serialiser** clocked by a **PLL** (multiplying a reference such as 25 or 100 MHz up to 5 or 10 GHz-equivalent bit clock) → driver with de-emphasis.

**PLL (phase-locked loop):** a feedback circuit containing a voltage-controlled oscillator (VCO), a phase-frequency detector comparing the divided VCO output with a reference crystal, and a loop filter. When locked, the VCO frequency is exactly N × reference.

> [!PRINCIPLE]
> **SerDes** = serialiser + deserialiser. It converts wide, slow parallel data inside chips into a single very fast serial stream on the wire, and back — because routing one fast differential pair over metres is easier than routing 32 slow wires.

Interface between PHY and controller: the **PIPE** specification (PHY Interface for PCI Express, SATA, USB) defines a parallel interface between the PHY and the MAC/controller logic.`,
    },
    {
      id: 'nrzi',
      title: 'NRZI encoding (USB 1.x/2.0)',
      body: String.raw`USB 2.0 uses **NRZI** (Non-Return-to-Zero Inverted) encoding with the USB-specific convention:

> [!VERIFIED]
> In USB 2.0 NRZI, a **0 bit is represented by a transition** (the line state toggles between J and K), and a **1 bit is represented by no transition** (the line state stays the same). (USB 2.0 Specification, chapter 7.)

**Why:** the receiver recovers the clock from transitions. NRZI makes the signal independent of polarity (only changes matter).

**Example:** data **0 1 1 0 1 0 0 0**, starting line level High (H):

| Bit | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
|---|---|---|---|---|---|---|---|---|
| Action | toggle | hold | hold | toggle | hold | toggle | toggle | toggle |
| Line | L | L | L | H | H | L | H | L |

**Decoding:** compare each line level with the previous one: changed → 0, unchanged → 1.

**Problem:** a long run of 1s produces no transitions, so the receiver's clock could drift. Hence bit stuffing.

Every USB 2.0 packet starts with a **SYNC** field (KJKJ…KK: alternating, i.e. a run of 0s, then two Ks) that gives the receiver's CDR transitions to lock onto, and ends with an **EOP** (end of packet) signal.`,
    },
    {
      id: 'bit-stuffing',
      title: 'Bit stuffing',
      body: String.raw`**Rule (USB 2.0):** after **six consecutive 1s** in the data stream (before NRZI encoding), the transmitter inserts a **0** bit. The 0 forces a transition in NRZI, guaranteeing at least one transition every 7 bit times. The receiver removes any 0 that follows six 1s.

**Example:** data 0111 1111 1100 (twelve bits; nine 1s in a row):

- Bits: 0, then six 1s → insert **0** → then the remaining three 1s and 0 0
- Stuffed stream: 0 111111 **0** 111 00 (13 bits)

**Overhead:** worst case (all 1s) one extra bit per six → $7/6 = 16.7\%$ overhead; for random data the average overhead is ~0.8%.

> [!WARNING]
> If the receiver sees **seven** consecutive 1s (no transition for 7 bit times) in received data, it is a **bit stuffing error** — USB uses this deliberately in the EOP and to signal errors.`,
    },
    {
      id: '8b10b',
      title: '8b/10b encoding (USB 5Gbps)',
      body: String.raw`USB 3.2 Gen 1 encodes every 8-bit byte into a 10-bit **symbol**. Each byte is split into 5 low bits (EDCBA → 6-bit code abcdei) and 3 high bits (HGF → 4-bit code fghj). Data symbols are named **Dx.y** where x = value of the 5 low bits, y = value of the 3 high bits. Control symbols are **Kx.y**.

Goals:

1. **DC balance:** over time equal numbers of 1s and 0s — required because SuperSpeed links are AC-coupled (capacitors in series).
2. **Transition density:** at most five identical bits in a row → CDR always has edges.
3. **Special control symbols (K codes):** e.g. **K28.5** (COM) contains a unique "comma" pattern used for symbol alignment.

**Running disparity (RD):** each symbol has either equal numbers of 1s and 0s (disparity 0) or ±2. The encoder tracks RD (− or +) and chooses the variant that pushes the running total back toward zero.

| Symbol | Byte (hex) | RD− (abcdei fghj) | RD+ (abcdei fghj) |
|---|---|---|---|
| D0.0 | 00 | 100111 0100 | 011000 1011 |
| D21.5 | B5 | 101010 1010 | 101010 1010 |
| K28.5 | BC (control) | 001111 1010 | 110000 0101 |

D21.5 is balanced (five 1s, five 0s), so it is the same in both columns and does not change RD; D0.0 and K28.5 are unbalanced, and their encoding alternates RD.

**Efficiency:** 8/10 = 80%. 5 Gb/s × 0.8 = 4 Gb/s = 500 MB/s of byte data before protocol overhead.

> [!TROUBLESHOOT]
> Receivers flag a **disparity error** (wrong running disparity) or **invalid symbol** (10-bit pattern not in the code table) — both indicate signal integrity problems. USB 3 hosts count these link errors; frequent errors lead to recovery and possible fallback.`,
    },
    {
      id: '128b132b',
      title: '128b/132b encoding and scrambling (USB 10Gbps and 20Gbps)',
      body: String.raw`USB 3.2 Gen 2 replaced 8b/10b with **128b/132b**: each **block** carries 128 bits (16 bytes) of payload preceded by a **4-bit block header** that tells whether the block contains data or control symbols.

$$\eta = \frac{128}{132} = 96.97\% \qquad 10\,\text{Gb/s}\times\frac{128}{132} = 9.697\,\text{Gb/s} \approx 1212\,\text{MB/s}$$

Because the payload itself is not 8b/10b-balanced, DC balance and transitions rely on **scrambling**.

**Scrambling:** the transmitter XORs data with a pseudo-random sequence from a **linear-feedback shift register (LFSR)**; the receiver runs an identical LFSR (synchronised at known points) and XORs again to recover data:

$$c_k = d_k \oplus s_k, \qquad d_k = c_k \oplus s_k$$

Scrambling also spreads the signal's spectral energy, reducing EMI peaks. USB 5Gbps scrambles too (before 8b/10b encoding) using a 16-bit LFSR with polynomial $x^{16}+x^5+x^4+x^3+1$; Gen 2 uses a longer LFSR, the same as PCI Express 3.0.

> [!MODEL]
> Scrambling does not *guarantee* transitions the way 8b/10b does — it makes long runs statistically very unlikely. The block headers (which always contain a transition) help the receiver maintain block alignment.`,
    },
    {
      id: 'packets-crc',
      title: 'Packetisation, CRC and error detection',
      body: String.raw`**USB 2.0 packets:** SYNC | **PID** (8 bits: 4-bit type + its complement) | fields | CRC | EOP.

| Packet | Examples | Content | CRC |
|---|---|---|---|
| Token | IN, OUT, SETUP, SOF | Address (7 bits) + endpoint (4 bits) | CRC5 ($x^5+x^2+1$) |
| Data | DATA0, DATA1, DATA2, MDATA | 0–1024 bytes payload | CRC16 ($x^{16}+x^{15}+x^2+1$) |
| Handshake | ACK, NAK, STALL, NYET | — | none (PID check) |

**USB 3.x packets:** Link Management, Transaction, Data Packet, Isochronous Timestamp. A Data Packet = **Data Packet Header** (with CRC-16 and a link control word protected by CRC-5) + **Data Packet Payload** up to 1024 bytes + **CRC-32**.

**Transfer types:** control (configuration, endpoint 0), bulk (reliable, as-available bandwidth — USB3 Vision streaming), interrupt (small periodic), isochronous (reserved bandwidth, no retry — commonly used by UVC webcams and the RealSense UVC streams).

**CRC (cyclic redundancy check):** the sender treats the bits as a polynomial, divides by a generator polynomial, and appends the remainder. The receiver repeats the division; a non-zero remainder means corruption. CRCs detect all single-bit errors, all burst errors shorter than the CRC length, and most others.

**Recovery:** in USB 3, a header packet with a bad CRC is not acknowledged and is retried at the link layer; a data payload with a bad CRC-32 is retried for bulk transfers (via protocol-level retry), but not for isochronous transfers (data is lost).`,
    },
    {
      id: 'xhci',
      title: 'The host controller and xHCI',
      body: String.raw`The **host controller** is the chip (or chipset/CPU block) that contains the host PHYs, link and protocol engines, and a **PCIe** connection to the CPU and RAM. Modern PCs use controllers compliant with Intel's **eXtensible Host Controller Interface (xHCI)** specification, which defines how software talks to the controller — one interface for all USB speeds.

Key xHCI data structures (in **host RAM**, shared between driver and controller):

| Structure | Purpose |
|---|---|
| **Device Context** | Per-device state: slot, endpoints, speeds |
| **Transfer Ring** (per endpoint) | Circular list of **TRBs** (Transfer Request Blocks); each Normal TRB points to a data buffer in RAM and its length |
| **Command Ring** | Commands from driver to controller (enable slot, configure endpoint…) |
| **Event Ring** | Completion events written by the controller back to RAM |
| **Doorbell registers** | MMIO registers the driver writes to tell the controller "new TRBs are ready on endpoint X" |

**Receive flow for a camera bulk-IN endpoint:**

1. Driver allocates buffers in RAM and writes TRBs pointing to them on the transfer ring.
2. Driver rings the endpoint's doorbell.
3. Controller schedules IN transactions to the device; packets arrive via the PHY and link layer, CRC-checked.
4. Controller **DMA-writes** payload bytes directly into the RAM buffer of the current TRB.
5. When a TRB (or a TRB with interrupt-on-completion) completes, the controller writes a **Transfer Event** to the event ring and raises an **MSI/MSI-X interrupt**.
6. The driver's interrupt handler processes events and completes the I/O request to the upper driver.

> [!PRINCIPLE]
> All ports driven by the same xHCI controller share its scheduling and its PCIe link. That is the physical reason two USB3 cameras on "different ports" may still compete for bandwidth.`,
    },
    {
      id: 'dma',
      title: 'DMA and RAM: how bytes reach memory without the CPU',
      body: String.raw`**Direct Memory Access (DMA):** a device (here the xHCI controller, a PCIe endpoint) acts as **bus master** and writes data directly into system RAM over PCIe, without the CPU copying bytes.

Path of one payload byte:

$$\text{cable} \rightarrow \text{PHY} \rightarrow \text{link/protocol engine} \rightarrow \text{controller FIFO} \rightarrow \text{PCIe write TLPs} \rightarrow \text{root complex/IOMMU} \rightarrow \text{memory controller} \rightarrow \text{DRAM}$$

Consequences:

- CPU load for streaming is low; the CPU only handles completion events.
- Buffers must be **physically accessible** to the device: the OS locks (pins) the pages and maps them through the IOMMU; scatter-gather lists describe non-contiguous physical pages.
- **Cache coherency:** after DMA, the CPU must see the new data (x86 PCIe is cache-coherent by default; some embedded platforms require explicit cache invalidation).

> [!PRINCIPLE]
> "Zero-copy" in a camera SDK means the SDK hands you a pointer to the very buffer the controller DMA'd into; "copy mode" means the SDK copies it into a managed buffer (costing CPU time and memory bandwidth).`,
    },
    {
      id: 'driver-sdk',
      title: 'USB driver stack, camera driver and SDK',
      body: String.raw`On Windows, a typical USB 3 stack is:

| Layer | Example component | Role |
|---|---|---|
| Host controller driver | usbxhci.sys (+ UCX) | Programs xHCI rings and handles events |
| Hub driver | usbhub3.sys | Enumeration, port status, power management |
| Client/function driver | Vendor USB3 Vision driver, WinUSB, or usbvideo.sys (UVC) | Talks to the camera's interfaces/endpoints |
| User-mode library | GenTL producer (.cti), libusb, Media Foundation | Exposes streams/buffers to applications |
| SDK | Vendor SDK (e.g. Baumer neoAPI, Pylon, Spinnaker) / librealsense | GenICam features, buffer queues, callbacks |
| Application | Your C#/C++/Python program | Processing and decisions |

**Enumeration:** when a device is attached, the hub detects it, resets the port, the host reads descriptors over control endpoint 0 (device, configuration, interface, endpoint descriptors), assigns an address, and loads the driver matching the vendor/product ID or class code.

**USB3 Vision specifics:** the camera exposes a control interface (register read/write commands), an event interface and a streaming interface (bulk IN). Each image is sent as a **leader**, **payload** (the image data, possibly split across transfers) and **trailer**.`,
    },
    {
      id: 'where-decoded',
      title: 'Exactly where signals are decoded and how data reaches the application',
      body: String.raw`Follow one pixel from camera to application:

1. **Camera FPGA/controller** places pixel bytes into a bulk-IN packet; the camera PHY scrambles, 8b/10b-encodes (5Gbps), serialises and drives the TX pair.
2. **Cable:** a differential voltage wave propagates at ~0.2 m/ns.
3. **Host PHY receiver** (inside the xHCI controller chip): termination → equaliser → **CDR recovers the clock** → slicer decides bits → deserialiser forms 10-bit symbols → comma alignment → **10b→8b decoding** → descrambling. ⇐ *This is where analog becomes digital bytes.*
4. **Link layer** (controller): checks header CRC-16 / payload CRC-32, sends link acknowledgements, manages flow-control credits.
5. **Protocol layer** (controller): matches the packet to the device/endpoint and the active TRB.
6. **DMA** (controller → PCIe → RAM): bytes written into the driver-provided buffer.
7. **Event + interrupt:** controller writes a transfer event and raises MSI.
8. **Kernel drivers** complete the request; the camera/GenTL driver reassembles leader + payload + trailer into a complete image buffer.
9. **SDK** marks the buffer as filled, pushes it into the output queue, and invokes your **callback** (or your Grab/Wait call returns).
10. **Application** reads the pixel from memory (and must return/requeue the buffer).

> [!PRINCIPLE]
> The camera **never** writes directly into your C# array. Your managed object usually wraps or copies a native buffer that was filled by DMA from the host controller.`,
    },
    {
      id: 'troubleshooting',
      title: 'USB troubleshooting from the bottom up',
      body: String.raw`> [!TROUBLESHOOT]
> **SuperSpeed falls back to USB 2.0** — Check in order: cable rated for USB 3 and length (passive ≤ 3 m recommended for 5Gbps); connector seated/locked; port actually USB 3 (and its controller); hubs; EMI near motors/VFDs; Type-C plugged into a USB 2.0-only port; device firmware. In Windows Device Manager / USBView check the negotiated speed.
>
> **Bandwidth lower than expected** — Shared xHCI controller; other devices on the same controller; power-saving (USB selective suspend, link power management U1/U2) — disable for cameras; CPU/DMA starvation.
>
> **Intermittent disconnects** — Power (VBUS sag), ESD, ground loops, cable flex; check Windows event logs for resets.
>
> **Frames incomplete** — Insufficient host buffers, too-small transfer size, driver not optimised (use the vendor's driver instead of a generic one where recommended).`,
    },
  ],
  keyFormulas: [
    { label: '8b/10b payload rate', tex: String.raw`R_{data} = R_{line}\times\frac{8}{10}` },
    { label: '128b/132b payload rate', tex: String.raw`R_{data} = R_{line}\times\frac{128}{132}` },
    { label: 'Bit time', tex: String.raw`t_{bit} = \frac{1}{R_{line}}` },
    { label: 'Bits in flight on a cable', tex: String.raw`N = \frac{L}{v_p\, t_{bit}}` },
    { label: 'Differential signal', tex: String.raw`V_{diff} = V_+ - V_-` },
    { label: 'Bit stuffing worst case', tex: String.raw`\text{overhead}_{max} = \frac{1}{6}\approx 16.7\%` },
    { label: 'Scrambling', tex: String.raw`c_k = d_k \oplus s_k` },
  ],
  workedExamples: [
    {
      title: 'NRZI + bit stuffing by hand',
      problem: String.raw`Encode the data bits 1111 1110 for USB 2.0 (bit stuffing, then NRZI). Start line level: High.`,
      solution: String.raw`1. Bit stuffing: after six 1s insert 0 → 111111 **0** 10 (9 bits).
2. NRZI (0 = toggle, 1 = hold), starting at H:

| Bit | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|---|
| Line | H | H | H | H | H | H | L | L | H |

The stuffed 0 forces a transition after six bit times without one. The receiver decodes transitions back to bits and removes the 0 that follows six 1s.`,
    },
    {
      title: 'Payload ceilings of USB 5Gbps and 10Gbps',
      problem: String.raw`Compute the maximum byte rate after line encoding for USB 5Gbps and USB 10Gbps. Compare with a 5 MP Mono8 camera at 90 fps.`,
      solution: String.raw`- 5Gbps: $5\times0.8 = 4$ Gb/s = **500 MB/s**.
- 10Gbps: $10\times128/132 = 9.697$ Gb/s = **1212 MB/s**.
- Camera: $5.0135\times90 = 451.2$ MB/s.

> [!CALCULATED]
> On USB 5Gbps the camera would need 90% of the *encoding-limited* ceiling and ~119% of a typical usable 380 MB/s → not feasible. On USB 10Gbps it is 37% of the ceiling and ~50% of an assumed 900 MB/s usable → feasible.`,
    },
    {
      title: 'Signal timing on a cable',
      problem: String.raw`A 5 m USB cable has a velocity factor of 0.7. How long does a signal take to traverse it, and how many 5 Gb/s bits are in flight?`,
      solution: String.raw`- $v_p = 0.7\times3\times10^8 = 2.1\times10^8$ m/s.
- Delay: $5/2.1\times10^8 = 23.8$ ns.
- Bit time: 200 ps → bits in flight: $23.8\ \text{ns}/0.2\ \text{ns} = 119$ bits.`,
    },
  ],
  revisionQuestions: [
    { q: 'Where exactly is the analog USB signal converted into data bytes on a PC?', a: 'In the PHY of the host controller: equalisation, clock and data recovery, deserialisation, symbol alignment, line decoding and descrambling all occur in hardware before the link layer.' },
    { q: 'State the USB NRZI convention.', a: 'A 0 bit causes a transition; a 1 bit keeps the previous level.' },
    { q: 'Why is bit stuffing needed with NRZI?', a: 'Long runs of 1s produce no transitions; the receiver CDR would lose lock. Inserting a 0 after six 1s forces a transition.' },
    { q: 'What does running disparity achieve in 8b/10b?', a: 'It keeps the long-term count of 1s and 0s balanced (DC balance), needed for AC-coupled links.' },
    { q: 'How does a USB 3 receiver work without a clock wire?', a: 'Its CDR circuit derives a sampling clock from data transitions, guaranteed by line coding/scrambling.' },
    { q: 'What is a TRB and who reads it?', a: 'A Transfer Request Block in RAM describing a buffer; the xHCI controller reads it and DMA-writes data into that buffer.' },
    { q: 'Why can USB 2.0 work when USB 3.0 fails over the same cable?', a: 'USB 2.0 uses a separate, slower pair (480 Mb/s) that tolerates more loss and poorer shielding than the 5 Gb/s SuperSpeed pairs.' },
    { q: 'Why is a Type-C port not a guarantee of 10 Gb/s?', a: 'Type-C is a connector; the supported protocol and speed depend on the host controller and wiring behind it.' },
  ],
  exercises: [
    {
      title: 'Encode and decode in the simulator',
      task: String.raw`Open the USB simulator. Enter the byte 0xFF followed by 0x00. Observe bit stuffing and NRZI levels; then introduce a single flipped line level and observe how the decoder and CRC react.`,
    },
    {
      title: 'Map your PC’s USB topology',
      task: String.raw`Use USBView (Windows SDK) or lsusb -t (Linux) to map which ports share which host controller. Mark where your cameras are connected and whether they negotiated 5 Gb/s or 480 Mb/s.`,
      hint: String.raw`On Linux, lsusb -t shows the speed (480M, 5000M, 10000M) for each device and the bus (controller) it belongs to.`,
    },
  ],
  quiz: [
    { q: 'In USB NRZI, a transition represents:', options: ['A 1 bit', 'A 0 bit', 'A stuffed bit only', 'End of packet'], answer: 1, explanation: 'USB defines 0 = transition, 1 = no transition.' },
    { q: 'Bit stuffing inserts a 0 after:', options: ['Five 1s', 'Six 1s', 'Seven 1s', 'Eight 1s'], answer: 1, explanation: 'Six consecutive 1s trigger insertion.' },
    { q: 'USB 5Gbps maximum data after encoding:', options: ['625 MB/s', '500 MB/s', '400 MB/s', '1212 MB/s'], answer: 1, explanation: '5 Gb/s × 0.8 / 8 = 500 MB/s.' },
    { q: 'The 4-bit header in 128b/132b indicates:', options: ['Packet CRC', 'Data or control block', 'Device address', 'Running disparity'], answer: 1, explanation: 'It identifies block type and aids block alignment.' },
    { q: 'Which xHCI structure does the controller write completions to?', options: ['Transfer Ring', 'Command Ring', 'Event Ring', 'Doorbell'], answer: 2, explanation: 'Completions are posted as events on the Event Ring.' },
    { q: 'Which pins detect Type-C orientation?', options: ['SBU1/SBU2', 'CC1/CC2', 'D+/D−', 'VBUS'], answer: 1, explanation: 'The configuration channel pins detect attach and orientation.' },
    { q: 'USB3 Vision streams image data using:', options: ['Isochronous transfers', 'Bulk transfers', 'Interrupt transfers', 'Control transfers'], answer: 1, explanation: 'Bulk transfers guarantee delivery with retries.' },
    { q: 'K28.5 in 8b/10b is used for:', options: ['Payload data', 'Symbol alignment (comma)', 'CRC', 'Power negotiation'], answer: 1, explanation: 'It contains the comma sequence used to find symbol boundaries.' },
    { q: 'DMA means that:', options: ['The CPU copies each byte', 'The device writes RAM directly as bus master', 'Data is compressed', 'The driver polls the cable'], answer: 1, explanation: 'The host controller writes payload into RAM over PCIe without CPU copies.' },
  ],
  flashcards: [
    { front: 'USB NRZI rule', back: '0 → transition; 1 → no transition.' },
    { front: 'Bit stuffing rule', back: 'Insert a 0 after six consecutive 1s (before NRZI).' },
    { front: '8b/10b', back: '8 data bits → 10 line bits; DC balanced; max run length 5; 80% efficient.' },
    { front: '128b/132b', back: '4-bit header + 128-bit block; ≈97% efficient; relies on scrambling.' },
    { front: 'CDR', back: 'Clock and Data Recovery: extracts sampling clock from data transitions.' },
    { front: 'SerDes', back: 'Serialiser/deserialiser converting parallel words to/from a fast serial stream.' },
    { front: 'xHCI TRB', back: 'Transfer Request Block: descriptor in RAM pointing to a data buffer.' },
    { front: 'Doorbell register', back: 'MMIO register the driver writes to notify xHCI of new work.' },
    { front: 'Differential signalling benefit', back: 'Common-mode noise rejection and low emissions.' },
    { front: 'USB naming', back: '5Gbps = 3.2 Gen1; 10Gbps = Gen2; 20Gbps = Gen2×2; USB4 = 40/80Gbps.' },
    { front: 'Where analog→digital happens', back: 'In the host controller PHY (CDR, slicer, deserialiser, decoder).' },
  ],
  glossary: [
    { term: 'PHY', definition: 'Physical layer: analog signalling, clocking, serialisation and line coding.' },
    { term: 'NRZI', definition: 'Non-Return-to-Zero Inverted: information encoded in presence/absence of transitions.' },
    { term: 'Running disparity', definition: 'State in 8b/10b tracking the imbalance of 1s vs 0s to select code variants.' },
    { term: 'Comma', definition: 'Unique bit pattern used for symbol boundary alignment.' },
    { term: 'LFSR', definition: 'Linear-feedback shift register producing pseudo-random sequences for scrambling and CRC.' },
    { term: 'CTLE', definition: 'Continuous-time linear equaliser that boosts high frequencies at the receiver.' },
    { term: 'Eye diagram', definition: 'Overlay of many bit periods showing timing and voltage margins.' },
    { term: 'xHCI', definition: 'eXtensible Host Controller Interface: register/memory interface standard for USB host controllers.' },
    { term: 'DMA', definition: 'Direct Memory Access: device writes to RAM without CPU copying.' },
    { term: 'Enumeration', definition: 'Process by which the host discovers, addresses and configures a new device.' },
    { term: 'Endpoint', definition: 'Addressable data source/sink inside a USB device.' },
    { term: 'USB PD', definition: 'USB Power Delivery: negotiation of higher voltage/current over the CC line.' },
    { term: 'LFPS', definition: 'Low-Frequency Periodic Signalling used in USB 3 link initialisation and power management.' },
  ],
  references: [
    { title: 'USB-IF Document Library (USB 2.0, USB 3.2, USB4, Type-C, PD specifications)', url: 'https://www.usb.org/documents', kind: 'standard' },
    { title: 'USB-IF: USB 80Gbps announcement and naming (Oct 2022)', url: 'https://www.usb.org/sites/default/files/2022-10/USB-IF%20USB%2080Gbps%20Announcement_FINAL.pdf', kind: 'standard' },
    { title: 'Intel eXtensible Host Controller Interface (xHCI) specification', url: 'https://www.intel.com/content/www/us/en/products/docs/io/universal-serial-bus/extensible-host-controler-interface-usb-xhci.html', kind: 'standard' },
    { title: 'USB3 Vision standard — A3', url: 'https://www.automate.org/vision/vision-standards/vision-standards-usb3-vision', kind: 'standard' },
    { title: 'Microsoft — USB driver stack architecture', url: 'https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/usb-3-0-driver-stack-architecture', kind: 'documentation' },
    { title: 'Widmer & Franaszek, "A DC-Balanced, Partitioned-Block, 8B/10B Transmission Code", IBM J. Res. Dev. 1983', url: 'https://doi.org/10.1147/rd.275.0440', kind: 'reference' },
    { title: 'Linux kernel — USB documentation (lsusb, xHCI)', url: 'https://docs.kernel.org/usb/index.html', kind: 'documentation' },
  ],
};

export default chapter;
