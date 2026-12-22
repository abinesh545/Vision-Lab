import type { CalcDefinition, Values } from './types';
import { dataCalculators } from './defsData';
import { opticsCalculators } from './defsOptics';

export const calculators: CalcDefinition[] = [...dataCalculators, ...opticsCalculators].sort((a, b) => a.number - b.number);

export const calculatorById = new Map(calculators.map((c) => [c.id, c]));

export function defaultValues(def: CalcDefinition): Values {
  return Object.fromEntries(def.inputs.map((i) => [i.key, i.default]));
}
