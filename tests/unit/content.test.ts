import { describe, it, expect } from 'vitest';
import { chapters, chapterById } from '../../src/content';
import { formulas } from '../../src/content/formulas';
import { troubleshooting } from '../../src/content/troubleshooting';
import { calculatorById } from '../../src/calc/registry';
import { SIMULATORS } from '../../src/sim/meta';
import { SYSTEM_NODES } from '../../src/pages/KnowledgeGraph';
import katex from 'katex';

const SIM_IDS = new Set([...SIMULATORS.map((s) => s.id), 'playground']);

describe('knowledge base integrity', () => {
  it('has 25 modules m01..m25 in order', () => {
    expect(chapters.map((c) => c.id)).toEqual(Array.from({ length: 25 }, (_, i) => `m${String(i + 1).padStart(2, '0')}`));
    chapters.forEach((c, i) => expect(c.module).toBe(i + 1));
  });
  for (const c of chapters) {
    describe(c.id, () => {
      it('has substantial, uniquely-anchored sections', () => {
        expect(c.sections.length).toBeGreaterThanOrEqual(8);
        expect(new Set(c.sections.map((s) => s.id)).size).toBe(c.sections.length);
        for (const s of c.sections) {
          expect(s.id).toMatch(/^[a-z0-9-]+$/);
          expect(s.body.length).toBeGreaterThan(300);
        }
      });
      it('includes summary, worked examples, revision questions and a practical exercise', () => {
        expect(c.summary.length).toBeGreaterThan(100);
        expect(c.workedExamples.length).toBeGreaterThanOrEqual(2);
        expect(c.revisionQuestions.length).toBeGreaterThanOrEqual(5);
        expect(c.exercises.length).toBeGreaterThanOrEqual(1);
        expect(c.flashcards.length).toBeGreaterThanOrEqual(8);
        expect(c.references.length).toBeGreaterThanOrEqual(4);
      });
      it('quiz answers are valid indices', () => {
        expect(c.quiz.length).toBeGreaterThanOrEqual(6);
        for (const q of c.quiz) {
          expect(q.options.length).toBeGreaterThanOrEqual(2);
          expect(Number.isInteger(q.answer)).toBe(true);
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(q.answer).toBeLessThan(q.options.length);
        }
      });
      it('cross references resolve', () => {
        for (const p of [...c.prerequisites, ...c.related]) expect(chapterById.has(p), p).toBe(true);
        for (const k of c.calculators) expect(calculatorById.has(k), k).toBe(true);
        for (const s of c.simulators) expect(SIM_IDS.has(s), s).toBe(true);
        for (const r of c.references) expect(r.url).toMatch(/^https?:\/\//);
      });
      it('key formulas parse in KaTeX', () => {
        for (const f of c.keyFormulas) expect(() => katex.renderToString(f.tex, { throwOnError: true, strict: 'ignore' }), f.tex).not.toThrow();
      });
      it('display math in sections parses', () => {
        const bodies = [c.summary, ...c.sections.map((s) => s.body), ...c.workedExamples.flatMap((w) => [w.problem, w.solution])].join('\n');
        const blocks = [...bodies.matchAll(/\$\$([\s\S]+?)\$\$/g)].map((m) => m[1]);
        for (const b of blocks) expect(() => katex.renderToString(b, { throwOnError: true, strict: 'ignore', displayMode: true }), b.slice(0, 120)).not.toThrow();
      });
    });
  }
  it('system map anchors exist', () => {
    for (const n of SYSTEM_NODES) {
      const ch = chapterById.get(n.chapter);
      expect(ch, n.id).toBeDefined();
      if (n.section) expect(ch!.sections.some((s) => s.id === n.section), `${n.chapter}#${n.section}`).toBe(true);
    }
  });
});

describe('formula library', () => {
  it('ids unique, calculators & chapters resolve, TeX parses', () => {
    expect(new Set(formulas.map((f) => f.id)).size).toBe(formulas.length);
    for (const f of formulas) {
      if (f.calculator) expect(calculatorById.has(f.calculator), f.calculator).toBe(true);
      if (f.chapter) expect(chapterById.has(f.chapter), f.chapter).toBe(true);
      expect(() => katex.renderToString(f.tex, { throwOnError: true, strict: 'ignore' }), f.id).not.toThrow();
      expect(f.variables.length).toBeGreaterThan(0);
      expect(f.commonMistakes.length).toBeGreaterThan(0);
    }
  });
  it('covers every category', () => {
    expect(new Set(formulas.map((f) => f.category)).size).toBe(15);
  });
});

describe('troubleshooting', () => {
  it('covers spec scenarios with complete workflows', () => {
    expect(troubleshooting.length).toBeGreaterThanOrEqual(19);
    for (const t of troubleshooting) {
      for (const k of ['likelyCauses', 'diagnosticSteps', 'dataToCollect', 'expectedObservations', 'solutions'] as const) expect(t[k].length, `${t.id}.${k}`).toBeGreaterThan(0);
      for (const c of t.relatedChapters) expect(chapterById.has(c), c).toBe(true);
    }
  });
});
