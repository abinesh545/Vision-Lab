import type { Chapter } from '../types';

const chapter: Chapter = {
  id: 'm16',
  module: 16,
  title: 'Image Recording and Storage Calculations',
  description:
    'Capacity planning for image logging: bytes per image to terabytes per month, duty cycle, compression, retention, decimal vs binary units, and sustained disk write speed.',
  domain: 'Acquisition & Bandwidth',
  difficulty: 'Intermediate',
  readingMinutes: 35,
  prerequisites: ['m12', 'm13', 'm15'],
  related: ['m14', 'm23', 'm25'],
  calculators: ['storage', 'recording-time', 'disk-throughput', 'raw-size', 'compression-ratio', 'jpeg-estimate'],
  simulators: ['bandwidth-pipeline'],
  summary: String.raw`Recording images is the final stage of many vision pipelines — for traceability, AI training data, or failure analysis. Storage planning starts with the **size of one stored image** (pixel buffer or compressed file plus metadata) and multiplies it by **images per unit time**, then by **duration** and **retention**. Two numbers matter: **capacity** (how many bytes the disk must hold) and **sustained write throughput** (how fast the disk must accept data without falling behind). Both must include margin, and both must be stated in consistent units — disks are sold in decimal TB while operating systems often display binary TiB.`,
  sections: [
    {
      id: 'storage-per-image',
      title: 'Storage per image',
      body: String.raw`$$S_{img} = \frac{W \times H \times b_{pp}}{8 \times CR} + S_{meta}$$

- $b_{pp}$: stored bits per pixel of the saved format (e.g. 8 for Mono8, 24 for RGB24, 16 for 12-bit data saved in 16-bit TIFF).
- $CR$: compression ratio (1 for uncompressed; ~1.5–3 for lossless PNG/TIFF-LZW on typical industrial images; 5–20+ for JPEG depending on quality and content).
- $S_{meta}$: file header, EXIF/TIFF tags, sidecar JSON, database rows.

| Format | Typical size of a 5 MP Mono8 image |
|---|---|
| Raw buffer (.raw/.bin) | 5.01 MB |
| BMP (8-bit + palette, 4-byte row alignment) | ≈ 5.01 MB + 1078 B header |
| TIFF uncompressed | ≈ 5.01 MB + tags |
| PNG (lossless) | content dependent; often 2–4 MB |
| JPEG q=90 | content dependent; often 0.5–1.5 MB |

> [!ESTIMATE]
> Compression ratios are scene-dependent. Measure on representative images (including noisy, cluttered and worst-case scenes) before committing to a storage budget. The VisionLab playground can measure real PNG/JPEG sizes for your own images.`,
    },
    {
      id: 'rates-over-time',
      title: 'Storage per second, minute, hour, shift, day and month',
      body: String.raw`With $N_{cam}$ cameras each saving $f_{save}$ images per second and recording duty cycle $D$ (fraction of time actually recording):

$$R_{store} = N_{cam} \times f_{save} \times S_{img} \times D \quad [\text{B/s}]$$

Then:

| Period | Multiply $R_{store}$ by |
|---|---|
| Minute | 60 |
| Hour | 3 600 |
| 8 h shift | 28 800 |
| Day | 86 400 |
| Month (30 d) | 2 592 000 |

Total images: $N_{img} = N_{cam} \times f_{save} \times t \times D$.

> [!ASSUMPTION]
> "Month" is taken as 30 days in VisionLab's calculators. State your own convention in reports (calendar month, 4 weeks, or production days per month).`,
    },
    {
      id: 'duty-cycle',
      title: 'Recording duty cycle and selective saving',
      body: String.raw`Few systems save every frame continuously. Typical strategies:

- **Save on NG only** — duty is the reject rate (e.g. 2%).
- **Save every N-th image** — sampling for statistics.
- **Ring buffer + event save** — keep the last X seconds in RAM; on an alarm, flush them to disk.
- **Production schedule** — e.g. 2 shifts × 8 h per day → D = 16/24.

$$D = \frac{t_{recording}}{t_{calendar}}$$

> [!PRINCIPLE]
> Average rate determines **capacity**; peak rate determines **write throughput**. A system saving only NG images can still experience bursts (e.g. a batch of defective parts) that must be absorbed by RAM buffers or the disk's peak speed.`,
    },
    {
      id: 'units',
      title: 'Decimal vs binary units (TB vs TiB)',
      body: String.raw`Disk manufacturers use **decimal SI prefixes**: 1 TB = $10^{12}$ bytes. Windows Explorer reports sizes in **binary** units but labels them "TB": 1 TiB = $2^{40}$ = 1 099 511 627 776 bytes.

| Advertised | Bytes | Shown in binary |
|---|---|---|
| 1 TB | $10^{12}$ | 0.909 TiB |
| 4 TB | $4\times10^{12}$ | 3.638 TiB |
| 16 TB | $1.6\times10^{13}$ | 14.55 TiB |

The difference grows with prefix size: KB vs KiB 2.4%, MB vs MiB 4.9%, GB vs GiB 7.4%, TB vs TiB 10.0%.

> [!MISCONCEPTION]
> "My 4 TB disk only has 3.6 TB, so 10% is missing." Nothing is missing; the same bytes are displayed in binary units. Filesystem metadata and reserved space do consume a further small amount.`,
    },
    {
      id: 'capacity',
      title: 'Required SSD/HDD capacity and retention',
      body: String.raw`$$C_{required} = R_{store} \times t_{retention} \times (1 + m)$$

where $t_{retention}$ is how long images are kept before deletion or archiving, and $m$ is a margin (commonly 20–30%) covering filesystem overhead, fragmentation, logs, database growth and future increases.

Additionally:

- Do not plan to fill an SSD to 100%: write performance and endurance degrade when nearly full. Plan for ≤ 80% fill.
- For retention policies, implement **automatic deletion** (oldest first) and monitor free space — a full disk can stop the application or the OS.

Reverse calculation — how long can I record?

$$t_{max} = \frac{C_{available}\times(1-m)}{R_{store}}$$`,
    },
    {
      id: 'write-throughput',
      title: 'Required sustained disk write speed',
      body: String.raw`The disk must accept data at least as fast as it is produced, **sustained**, not in short bursts:

$$R_{disk,required} = R_{store,peak}\times(1 + m)$$

Typical sustained sequential write speeds (order of magnitude; verify for your model):

| Device | Sustained write (typical range) |
|---|---|
| 7200 rpm HDD | 150–280 MB/s (outer to inner tracks) |
| SATA SSD | 400–530 MB/s (may drop after SLC cache fills) |
| NVMe PCIe 3.0 SSD | 1–3 GB/s (may drop after SLC cache fills) |
| NVMe PCIe 4.0 SSD | 2–7 GB/s (cache dependent) |
| 1 GigE network share | ≤ ~110 MB/s |

> [!ESTIMATE]
> Consumer SSDs often write fast into an SLC cache and then slow down sharply (sometimes below HDD speed) once it is full. For continuous logging use drives specified for sustained write, and test for longer than the cache size.

Small files also hurt throughput: each file requires metadata operations. Saving thousands of small JPEGs per second can be filesystem-bound rather than bandwidth-bound; batching (e.g. container files, video, or HDF5) helps.`,
    },
    {
      id: 'pipeline',
      title: 'Where storage sits in the data pipeline',
      body: String.raw`Camera → interface → host RAM (driver buffers) → application → **encoder (PNG/JPEG/TIFF)** → filesystem cache → disk.

Important interactions:

1. **Encoding cost:** PNG compression is CPU-intensive. A 5 MP PNG may take tens of ms per image per core — at 50 fps this needs multiple threads.
2. **Write queue:** use a producer–consumer queue so acquisition is not blocked by disk I/O.
3. **OS cache:** writes first fill RAM cache; when it is full, write speed drops to true disk speed — tests that are too short look falsely good.
4. **Network storage:** adds network bandwidth limits and latency.

> [!TROUBLESHOOT]
> Frames dropped only while recording → storage path too slow. Check: encoder CPU usage, queue length over time, disk sustained write (e.g. with a long write test), antivirus scanning of new files, and whether the disk is near full.`,
    },
    {
      id: 'selection',
      title: 'Engineering selection checklist',
      body: String.raw`1. Decide what must be stored (every image / NG only / sample), format (raw, lossless, lossy) and metadata.
2. Measure real compressed sizes on representative images.
3. Compute average and peak storage rates; total capacity for retention; add margin.
4. Choose disk technology for sustained write and endurance (TBW rating for SSDs: daily writes × days of service life must be below TBW).
5. Implement retention cleanup, free-space monitoring, and alarms.
6. Validate with a long-duration test at peak load.

Endurance estimate:

$$\text{Years} = \frac{\text{TBW}}{R_{store,day}\ [\text{TB/day}] \times 365}$$`,
    },
  ],
  keyFormulas: [
    { label: 'Stored size per image', tex: String.raw`S_{img} = \frac{W H b_{pp}}{8\,CR} + S_{meta}` },
    { label: 'Storage rate', tex: String.raw`R_{store} = N_{cam}\, f_{save}\, S_{img}\, D` },
    { label: 'Required capacity', tex: String.raw`C = R_{store}\, t_{ret}\,(1+m)` },
    { label: 'Maximum recording time', tex: String.raw`t_{max} = \frac{C_{avail}(1-m)}{R_{store}}` },
    { label: 'Binary vs decimal', tex: String.raw`1\,\text{TiB} = 2^{40}\,\text{B} \approx 1.0995\,\text{TB}` },
    { label: 'SSD endurance (years)', tex: String.raw`Y = \frac{TBW}{365\, R_{day}}` },
  ],
  workedExamples: [
    {
      title: '24-hour recording of two 5 MP cameras',
      problem: String.raw`Two cameras, 2448 × 2048 Mono8, each save 10 images/s continuously for 24 h. Uncompressed (raw), metadata negligible. Compute per-image size, storage rate, per-hour and per-day storage, and the required sustained write speed with 25% margin.`,
      solution: String.raw`1. $S_{img} = 2448\times2048\times8/8 = 5\,013\,504$ B ≈ 5.014 MB.
2. $R = 2 \times 10 \times 5.0135 = 100.27$ MB/s.
3. Per hour: $100.27 \times 3600 = 360\,972$ MB ≈ 361.0 GB.
4. Per day: $100.27 \times 86\,400 = 8\,663\,335$ MB ≈ 8.663 TB (= 7.879 TiB).
5. Write speed with margin: $100.27\times1.25 = 125.3$ MB/s — an HDD would manage on outer tracks but not reliably; a SATA SSD or NVMe is safer.

> [!CALCULATED]
> With lossless compression at an assumed CR = 2, daily storage halves to ≈ 4.33 TB, but CPU must encode 20 PNGs/s of 5 MP.`,
    },
    {
      title: 'How long will a 4 TB disk last?',
      problem: String.raw`A single camera saves NG images only: 1920 × 1200 RGB24 JPEG measured at 0.9 MB average including metadata, 3 NG images per minute, 2 shifts of 8 h per day. Disk 4 TB, keep 20% free.`,
      solution: String.raw`- Images per day: $3 \times 60 \times 16 = 2880$.
- Per day: $2880\times0.9 = 2592$ MB = 2.592 GB.
- Usable: $4000\ \text{GB}\times0.8 = 3200$ GB.
- Days: $3200/2.592 \approx 1235$ days ≈ 3.4 years.`,
    },
  ],
  revisionQuestions: [
    { q: 'Why does a 4 TB disk show about 3.64 TB in Windows?', a: 'Windows displays binary units (TiB) labelled as TB; 4×10^12 B / 2^40 ≈ 3.638 TiB.' },
    { q: 'Which rate sizes capacity and which sizes disk speed?', a: 'Average rate × retention → capacity; peak sustained rate → disk write throughput.' },
    { q: 'Why can a short disk benchmark be misleading for logging?', a: 'OS RAM cache and SSD SLC caches absorb short bursts; sustained speed after caches fill can be much lower.' },
    { q: 'How does duty cycle affect storage?', a: 'It scales the average storage rate linearly: only the fraction of time actually recording contributes.' },
    { q: 'Why can many small files be slower than one large stream?', a: 'Each file needs filesystem metadata operations (create, allocate, close); this overhead dominates for small files.' },
  ],
  exercises: [
    {
      title: 'Storage budget for a traceability system',
      task: String.raw`Design storage for 6 cameras (5 MP Mono8), 20 fps each, save every image as PNG (measure CR on 20 sample images), 3 shifts/day, 90-day retention. Compute capacity, sustained write speed and SSD endurance for a 3500 TBW drive.`,
    },
  ],
  quiz: [
    { q: '1 TiB in bytes is:', options: ['10^12', '2^40', '2^30', '10^9'], answer: 1, explanation: 'Tebibyte = 2^40 bytes.' },
    { q: 'A 1 MB image saved at 5 fps for 1 hour requires:', options: ['5 GB', '18 GB', '300 MB', '1.8 TB'], answer: 1, explanation: '1 × 5 × 3600 = 18 000 MB = 18 GB.' },
    { q: 'Doubling the compression ratio changes required capacity by:', options: ['×2', '×0.5', 'No change', '×4'], answer: 1, explanation: 'Size per image is inversely proportional to CR.' },
    { q: 'The percentage difference between TB and TiB is about:', options: ['2.4%', '4.9%', '7.4%', '10%'], answer: 3, explanation: '2^40/10^12 = 1.0995.' },
    { q: 'Recording 8 h out of 24 h gives a duty cycle of:', options: ['8%', '33.3%', '50%', '66.7%'], answer: 1, explanation: '8/24 = 0.333.' },
    { q: 'Which disk metric matters for continuous logging speed?', options: ['Burst write', 'Sustained sequential write', 'Read latency', 'Capacity'], answer: 1, explanation: 'Continuous logging needs sustained write.' },
  ],
  flashcards: [
    { front: 'Storage rate', back: 'N_cam × save rate × image size × duty cycle.' },
    { front: 'Capacity', back: 'Storage rate × retention × (1 + margin).' },
    { front: 'TB vs TiB', back: '10^12 B vs 2^40 B; 1 TiB ≈ 1.0995 TB.' },
    { front: 'Duty cycle', back: 'Fraction of time actually recording.' },
    { front: 'SLC cache', back: 'Fast SSD write buffer; speed drops once it fills.' },
    { front: 'TBW', back: 'Terabytes Written: SSD endurance rating.' },
    { front: 'Retention period', back: 'How long recorded images are kept before deletion/archiving.' },
    { front: 'Producer–consumer write queue', back: 'Decouples acquisition from disk I/O so slow writes do not block acquisition.' },
  ],
  glossary: [
    { term: 'Retention', definition: 'Time stored data is kept before it is deleted or archived.' },
    { term: 'Duty cycle', definition: 'Ratio of recording time to total time.' },
    { term: 'Sustained write speed', definition: 'Write rate a disk can maintain indefinitely after caches are full.' },
    { term: 'TBW', definition: 'Manufacturer endurance rating: total terabytes that can be written over the warranty life.' },
    { term: 'Binary prefix', definition: 'Kibi, mebi, gibi, tebi: powers of 1024 (IEC 80000-13).' },
    { term: 'Ring buffer', definition: 'Fixed-size circular buffer keeping the most recent N frames.' },
  ],
  references: [
    { title: 'NIST — Prefixes for binary multiples', url: 'https://physics.nist.gov/cuu/Units/binary.html', kind: 'reference' },
    { title: 'PNG specification (W3C)', url: 'https://www.w3.org/TR/png/', kind: 'standard' },
    { title: 'TIFF 6.0 specification (Adobe)', url: 'https://www.itu.int/itudoc/itu-t/com16/tiff-fx/docs/tiff6.pdf', kind: 'standard' },
    { title: 'JPEG (ITU-T T.81) specification', url: 'https://www.w3.org/Graphics/JPEG/itu-t81.pdf', kind: 'standard' },
  ],
};

export default chapter;
