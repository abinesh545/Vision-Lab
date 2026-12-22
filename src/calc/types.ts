export type InputValue = number | string | boolean;
export type Values = Record<string, InputValue>;

export interface CalcInput {
  key: string;
  label: string;
  unit?: string;
  type?: 'number' | 'select' | 'boolean';
  default: InputValue;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  help?: string;
  /** show input only when predicate holds */
  visibleWhen?: (v: Values) => boolean;
}

export type ResultKind = 'theoretical' | 'practical' | 'estimate' | 'assumption';

export interface CalcOutput {
  label: string;
  value: string;
  kind: ResultKind;
  emphasis?: boolean;
}

export interface CalcStep {
  label: string;
  /** KaTeX expression with numbers substituted */
  tex?: string;
  text?: string;
}

export interface CalcResult {
  steps: CalcStep[];
  outputs: CalcOutput[];
  warnings: string[];
  table?: { headers: string[]; rows: (string | number)[][] };
}

export interface CalcDefinition {
  id: string;
  number: number;
  title: string;
  category: 'Image size' | 'Compression' | 'ADC' | 'Timing' | 'Bandwidth' | 'Storage' | 'Optics' | 'Measurement' | '3D';
  description: string;
  formulas: string[];
  variables: { symbol: string; meaning: string; unit: string }[];
  assumptions: string[];
  theoryVsPractice: string;
  inputs: CalcInput[];
  presets: { name: string; values: Values }[];
  chapter: string;
  /** describes reverse calculation modes, if any */
  reverse?: string;
  compute: (v: Values) => CalcResult;
}
