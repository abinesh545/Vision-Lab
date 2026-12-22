# Maintenance & expansion guide

## Adding or extending a chapter

1. Chapters live in `src/content/chapters/mNN.ts` and are discovered automatically (`import.meta.glob`). A new module only needs a new file, e.g. `m26.ts`:

   ```ts
   import type { Chapter } from '../types';
   const chapter: Chapter = {
     id: 'm26', module: 26, title: '…', description: '…',
     domain: 'Software & Algorithms', difficulty: 'Intermediate', readingMinutes: 30,
     prerequisites: ['m24'], related: [], calculators: [], simulators: [],
     summary: String.raw`…`,
     sections: [{ id: 'kebab-id', title: '…', body: String.raw`Markdown with $math$ and tables` }],
     keyFormulas: [], workedExamples: [], revisionQuestions: [], exercises: [],
     quiz: [], flashcards: [], glossary: [], references: [],
   };
   export default chapter;
   ```

   If you add a module beyond 25, update the count assertion in `tests/unit/content.test.ts` and the `1 of 25` text in `tests/e2e/learning.spec.ts`.

2. **Markdown conventions**
   - Use `String.raw` template literals so LaTeX backslashes don't need doubling. Inside them, write a literal backtick as `${'`'}`. For code fences, define `const F = '```';` and interpolate `${F}`.
   - Inline math `$…$`, display math `$$…$$` (KaTeX).
   - Callouts classify every claim: a blockquote that starts with `[!VERIFIED]`, `[!PRINCIPLE]`, `[!MODEL]`, `[!CALCULATED]`, `[!ASSUMPTION]`, `[!ESTIMATE]`, `[!MEASURED]`, `[!MISCONCEPTION]`, `[!TROUBLESHOOT]` or `[!WARNING]`.
   - Internal links: `[text](/learn/m07?s=adc-architecture)` or `(/calculators/adc)`.
   - Section ids are anchors. Do not rename ids referenced by the system map (`src/pages/KnowledgeGraph.tsx`); the content test will fail if you do.

3. Run `npm test`. `tests/unit/content.test.ts` checks section counts, anchors, cross-references, quiz answer indices, calculator/simulator ids, reference URLs, and that every key formula and display equation parses in KaTeX.

## Adding a calculator

1. Put the pure calculation in `src/lib/` (validate inputs with the helpers in `units.ts`) and add unit tests in `tests/unit/`.
2. Add a `CalcDefinition` to `src/calc/defsData.ts` or `defsOptics.ts` with: inputs (types `number | select | boolean`, optional `visibleWhen` for reverse modes), presets, formulas (KaTeX), variables, assumptions, theory-vs-practice, and `compute()` returning `steps`, labelled `outputs` (`theoretical | practical | estimate | assumption`), `warnings` and an optional `table`.
3. Give it the next `number`. `tests/unit/calculators.test.ts` automatically runs defaults, every preset and invalid inputs against every calculator, and the e2e suite clicks every preset.

## Adding a simulator

1. Create `src/sim/MySim.tsx` (default export, no props) using the primitives in `src/components/ui.tsx`. Keep the stepping/math in `src/lib/sim/` with unit tests.
2. Register it in `src/sim/meta.ts` and in the `COMPONENTS` map in `src/pages/Simulators.tsx`.
3. End the simulator with a `ModelNote` that states its model limits.

## Formulas and troubleshooting

Append entries to `src/content/formulas.ts` or `src/content/troubleshooting.ts`. Formula `calculator` and `chapter` ids are validated by tests.

## Updating dependencies

```bash
npm outdated
npm update
npm run test:all
```

## Release checklist

- `npm run test:all` passes locally.
- Verify any new manufacturer specs against the current datasheet and cite them in `references`.
- Push to `main`. The GitHub Actions workflow tests, builds with the repository sub-path and deploys.
