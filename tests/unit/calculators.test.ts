import { describe, it, expect } from 'vitest';
import { calculators, defaultValues } from '../../src/calc/registry';

describe('calculator registry', () => {
  it('has 30 calculators with unique ids and numbers 1..30', () => {
    expect(calculators.length).toBe(30);
    expect(new Set(calculators.map((c) => c.id)).size).toBe(30);
    expect(calculators.map((c) => c.number)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });
  for (const c of calculators) {
    describe(c.id, () => {
      it('computes defaults', () => {
        const r = c.compute(defaultValues(c));
        expect(r.outputs.length).toBeGreaterThan(0);
        for (const o of r.outputs) expect(o.value).not.toMatch(/NaN|undefined/);
      });
      for (const p of c.presets) {
        it(`preset: ${p.name}`, () => {
          const r = c.compute({ ...defaultValues(c), ...p.values });
          expect(r.outputs.length).toBeGreaterThan(0);
          for (const o of r.outputs) expect(o.value).not.toMatch(/NaN|undefined/);
        });
      }
      it('documents formulas, variables, assumptions', () => {
        expect(c.formulas.length).toBeGreaterThan(0);
        expect(c.variables.length).toBeGreaterThan(0);
        expect(c.assumptions.length).toBeGreaterThan(0);
        expect(c.presets.length).toBeGreaterThan(0);
      });
      it('rejects invalid numeric input', () => {
        const numeric = c.inputs.filter((i) => (i.type ?? 'number') === 'number' && (!i.visibleWhen || i.visibleWhen(defaultValues(c))));
        let threw = 0;
        for (const inp of numeric) {
          for (const bad of [NaN, -1, 0]) {
            try { c.compute({ ...defaultValues(c), [inp.key]: bad }); } catch { threw++; }
          }
        }
        expect(threw).toBeGreaterThan(0);
      });
    });
  }
});

describe('spot values', () => {
  const get = (id: string) => calculators.find((c) => c.id === id)!;
  it('ADC spec example → 2048', () => {
    const r = get('adc').compute({ ...defaultValues(get('adc')) });
    expect(r.outputs[0].value).toBe('2048');
  });
  it('JPEG estimate spec example', () => {
    const r = get('jpeg-estimate').compute(defaultValues(get('jpeg-estimate')));
    expect(r.outputs[0].value).toContain('2887.4 KB');
  });
  it('laser pitch 2500 mm/s @ 5 kHz = 0.5 mm', () => {
    const r = get('laser-pitch').compute(defaultValues(get('laser-pitch')));
    expect(r.outputs[0].value).toContain('0.5 mm');
  });
  it('packed vs unpacked 1000×1000 12-bit', () => {
    const r = get('packed-unpacked').compute(defaultValues(get('packed-unpacked')));
    expect(r.outputs[0].value).toContain('1.5 MB');
    expect(r.outputs[1].value).toContain('2 MB');
  });
});
