# VisionLab — Machine Vision Engineering

**From photons to pixels, intelligence and industrial integration.**

VisionLab is a self-contained, offline-capable web application for learning, revising and applying machine-vision engineering. It goes bottom-up: physics of light → optics → sensor → ADC → pixel formats → interfaces → drivers/SDK → algorithms → PLC/robot integration. It runs entirely in the browser and deploys as a static site on GitHub Pages: no backend, accounts or API keys.

## What's inside

| Area | Contents |
|---|---|
| **Knowledge base** | 25 modules (≈300 sections) covering every topic in the specification, each with summary, deep sections, key formulas, worked examples, revision questions, practical exercises, quiz, flashcards, glossary and references. Claims are classified as *verified spec / principle / simplified model / calculated / assumption / estimate / measured*. |
| **Calculator laboratory** | 30 calculators (image size, packing, ADC, compression, FPS, bandwidth, multi-camera, storage, disk, focal length, FOV, working distance, magnification, sampling, motion blur, stereo depth & uncertainty, laser pitch/frequency, MIPI lanes, GUM uncertainty budget). Each one shows the formula, variables, units, intermediate steps, presets, assumptions and theory-vs-practice notes. Reverse modes are included where valid, and results export to TXT/JSON/CSV and the history log. |
| **Simulation laboratory** | Optical bench (thin-lens ray tracing, CoC), camera sensor (photon → DN with Monte-Carlo noise), Bayer & demosaicing (per-photosite inspection, NN vs bilinear), image memory inspector (PFNC & MIPI packing, stride), USB line coding (bit stuffing, NRZI, clock recovery, 8b/10b with running disparity), stereo triangulation, laser profile scanner with 3D point cloud, and a bandwidth pipeline queue simulation. |
| **Image playground** | Load your own images (they never leave the browser). Real algorithms run in a Web Worker: grayscale, channels, Gaussian, median, fixed/Otsu/adaptive threshold, Sobel, Canny, morphology, connected components & blob analysis, crop ROI, resize, histograms and pixel inspection. A compression lab measures actual encoded sizes, ratio, KB/MP, PSNR and amplified artifacts, and an editable RAW buffer decoder handles Mono8/Mono12/Mono12p/MIPI RAW12/BayerRG8. |
| **Formula library** | 92 formulas in 15 categories, with variables, units, assumptions, worked example, use case, common mistakes and a link to the matching calculator. |
| **Troubleshooting** | 24 diagnostic workflows organised by system layer, each with causes, ordered diagnostic steps, data to collect, expected observations and solutions. |
| **System map** | An interactive 24-stage data journey from physical object to PLC/robot, colour-coded by layer (physical, electrical, digital, hardware, firmware, protocol, driver, SDK, application), plus a layered debugging model. |
| **Learning management** | Progress, completion, bookmarks, notes (Markdown), recently viewed, quizzes, mixed revision sessions, Leitner flashcards, exercises, saved calculator configs, calculation history, JSON backup/restore (merge or replace). |

UI features: light/dark mode, responsive layout, keyboard navigation, global search (`Ctrl K` or `/`), breadcrumbs, print-friendly chapters (Print → Save as PDF), and offline PWA.

## Requirements

- **Node.js ≥ 20.19** (22 LTS or 24 recommended) and npm.
- A modern browser (Chrome, Edge, Firefox, Safari).

## Just open it (no installation)

Double-click **`VisionLab.html`** in the project folder. It is a single self-contained file (≈4 MB) with all content, calculators, simulators and the playground, and it works from disk, a USB stick or a network share without Node.js or internet. The only difference from the hosted version is that offline caching (PWA) and the background image worker are disabled on `file://`; everything else is identical.

> The `index.html` in the project root is the **source template** for Vite. It shows a blank page if opened directly, because browsers cannot run TypeScript. Use `VisionLab.html`, `npm run dev`, or a built `dist/`.

Rebuild the standalone file after changing the source with `npm run build:standalone` (output: `standalone/index.html`, which you can copy to `VisionLab.html`).

## Quick start (Windows PowerShell, macOS or Linux)

```bash
cd D:\Vision\Virtual_Lab        # or wherever the project lives
npm install
npm run dev                     # http://localhost:5173
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and produce the production bundle in `dist/` |
| `npm run build:standalone` | Single-file `standalone/index.html` that opens by double-click |
| `npm run preview` | Serve the production build locally (http://localhost:4173) |
| `npm run typecheck` | TypeScript only |
| `npm test` | Unit and integration tests (Vitest, ~440 tests) |
| `npm run test:e2e` | Browser tests (Playwright). First run: `npx playwright install chromium` |
| `npm run test:all` | Everything above in sequence |

The Playwright suite builds the app under the sub-path `/visionlab/` and serves it with `vite preview`. It then tests every route, all 25 chapters (including KaTeX parsing), every calculator preset and every simulator control. It also covers the playground with a real uploaded PNG, backup export/import, a mobile viewport, axe-core accessibility (WCAG 2 A/AA) on every page, colour contrast in both themes, and offline operation through the service worker.

## Deploying to GitHub Pages

1. Create a GitHub repository (e.g. `visionlab`) and push this folder to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "VisionLab"
   git branch -M main
   git remote add origin https://github.com/<you>/visionlab.git
   git push -u origin main
   ```
2. Make sure the workflow file is at `.github/workflows/deploy.yml`. An identical copy is kept at `deploy/github-pages-workflow.yml`; if your copy of the project is missing the `.github` folder, run:
   ```powershell
   mkdir .github\workflows -Force; copy deploy\github-pages-workflow.yml .github\workflows\deploy.yml
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. The workflow `.github/workflows/deploy.yml` runs type-check, unit tests and Playwright tests, then builds with `BASE_PATH=/<repository-name>/` and publishes. The site appears at `https://<you>.github.io/<repository-name>/`.

**Sub-paths and refresh.** The app uses hash routing (`…/visionlab/#/learn/m07`), so GitHub Pages only ever has to serve `index.html`. Deep links and page refreshes therefore never return 404, under any sub-path. The default build uses a relative base (`./`), so the same `dist/` also works from any folder or file server. Set `BASE_PATH` only when you want absolute asset URLs.

**Manual deployment (no Actions).** Run `npm run build`, then publish the contents of `dist/` to a `gh-pages` branch, or to any static host (IIS, nginx, a shared drive served over HTTP).

## Offline use

After the first visit the service worker precaches the whole application, including all content. VisionLab then works without a network connection and can be installed as an app from the browser address bar. Opening `dist/index.html` directly from disk (`file://`) is not supported by browsers for service workers and Web Workers; use `npm run preview` or any local web server.

## Your data

Progress, notes, bookmarks, quiz results, flashcard boxes, saved configurations and calculation history are stored in this browser's `localStorage` under `visionlab:data:v1`. Use **Backup & settings → Export backup** regularly, and **Import** (merge or replace) on another browser or machine. Nothing is ever sent to a server.

## Project structure

```
src/
  content/            Knowledge content (typed TypeScript + Markdown/KaTeX)
    types.ts          Content schema (Chapter, Formula, TroubleshootingEntry)
    chapters/m01…m25  One file per module
    formulas.ts       Formula library
    troubleshooting.ts
    index.ts          Loads chapters (import.meta.glob), search helpers
  lib/                Pure, unit-tested engineering logic
    units.ts          Validation, decimal/binary units, formatting
    engineering.ts    Optics, ADC, timing, stereo, laser, uncertainty, sensor model
    pixelFormats.ts   PFNC format catalogue, frame size/stride, PFNC & MIPI packing
    bandwidth.ts      Interfaces, bandwidth, MIPI lanes, storage planning
    lineCoding.ts     Bit stuffing, NRZI, 8b/10b (+RD), decoding
    bayer.ts          CFA sampling, NN & bilinear demosaicing, colour conversions
    imageProcessing.ts Filters, thresholds, Sobel/Canny, morphology, components
    sim/              Simulation step logic (optics, laser, pipeline, RNG)
    search.ts         Client-side search index
  calc/               Calculator definitions (inputs, presets, compute → steps/outputs)
  sim/                Simulator React components
  workers/            Web Worker + pipeline for the image playground
  pages/              Route pages
  components/         Layout, Markdown/KaTeX renderer, UI kit, Quiz
  store/              localStorage persistence, backup/import
tests/
  unit/               Vitest: calculations, packing, coding, imaging, content integrity, store
  e2e/                Playwright: routes, calculators, simulators, playground, a11y, offline, mobile
docs/MAINTENANCE.md   How to add chapters, calculators, simulators and formulas
```

## Technology choices

React 18 + TypeScript + Vite, Tailwind CSS 4 (with typography), react-markdown + remark-gfm + remark-math + rehype-katex, Recharts, lucide icons, vite-plugin-pwa (Workbox), Vitest + Testing Library, Playwright + axe-core.

**On OpenCV.js.** The playground uses self-written TypeScript implementations instead of OpenCV.js, for three reasons. First, OpenCV.js is about 8–10 MB of WASM, which would dominate the offline cache. Second, the implementations are short enough to read and learn from, and each is unit-tested against known results. Third, they run in a Web Worker without blocking the UI. The algorithms follow OpenCV semantics where relevant (BT.601 grey, `THRESH_BINARY`, `INTER_LINEAR` pixel-centre alignment, Canny hysteresis). Adding OpenCV.js later is a self-contained change in `src/workers/`.

## Accuracy policy

Specifications marked **Verified** were checked against the cited manufacturer or standards documents at the time of writing (December 2026). Values that could not be confirmed are marked as assumptions or estimates, and conflicting sources are shown side by side. Interface "usable throughput" figures are planning assumptions and are editable in every calculator. Always re-check current datasheets before a design decision.

## Known limitations

- Optical simulations are paraxial thin-lens models, without aberrations, thick-lens principal-plane separation or wave optics; each simulator states its limits.
- The USB simulator implements USB 2.0 NRZI/bit stuffing and 8b/10b exactly. 128b/132b, scrambling and link training are explained in text but not simulated.
- Browsers cannot decode TIFF or camera RAW files natively. The playground decodes PNG/JPEG/WebP/BMP/GIF, and RAW data is demonstrated through the editable buffer decoder.
- `localStorage` is per browser profile. Use the backup export to move data.
