/**
 * VisionLab knowledge-base content schema.
 *
 * Every chapter is a plain TypeScript object so that content is type-checked,
 * tree-shakeable and searchable without a backend. Body text is Markdown with:
 *  - GitHub-flavoured tables
 *  - KaTeX math: inline $...$ and display $$...$$
 *  - Callouts: a blockquote whose first line is one of
 *      > [!VERIFIED]       manufacturer / standard specification (cite it)
 *      > [!PRINCIPLE]      general engineering principle
 *      > [!MODEL]          simplified educational model
 *      > [!CALCULATED]     value computed in this chapter
 *      > [!ASSUMPTION]     stated assumption
 *      > [!ESTIMATE]       estimated value
 *      > [!MEASURED]       experimentally measured value
 *      > [!MISCONCEPTION]  common misconception
 *      > [!TROUBLESHOOT]   troubleshooting advice
 *      > [!WARNING]        safety / correctness warning
 */

export type Domain =
  | 'Light & Illumination'
  | 'Optics'
  | 'Sensor & Conversion'
  | 'Colour & Image Data'
  | 'Acquisition & Bandwidth'
  | 'Camera Hardware & Interfaces'
  | '3D Measurement'
  | 'Software & Algorithms'
  | 'Case Studies';

export type Difficulty = 'Foundational' | 'Intermediate' | 'Advanced';

export interface Section {
  /** kebab-case anchor, unique within the chapter */
  id: string;
  title: string;
  /** Markdown body */
  body: string;
}

export interface KeyFormula {
  label: string;
  /** KaTeX source without $ delimiters */
  tex: string;
}

export interface WorkedExample {
  title: string;
  /** Markdown */
  problem: string;
  /** Markdown, show every intermediate step and unit */
  solution: string;
}

export interface QA {
  q: string;
  /** Markdown */
  a: string;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  /** index into options */
  answer: number;
  explanation: string;
}

export interface Exercise {
  title: string;
  /** Markdown */
  task: string;
  /** Markdown, optional hint or model answer */
  hint?: string;
}

export interface Reference {
  title: string;
  url: string;
  kind: 'standard' | 'datasheet' | 'documentation' | 'reference' | 'article';
}

export interface GlossaryEntry {
  term: string;
  definition: string;
}

export interface Chapter {
  /** 'm01' .. 'm25' */
  id: string;
  module: number;
  title: string;
  /** one-line description used in cards and search */
  description: string;
  domain: Domain;
  difficulty: Difficulty;
  /** estimated reading time in minutes */
  readingMinutes: number;
  prerequisites: string[];
  related: string[];
  /** calculator ids, see src/calc/registry.ts */
  calculators: string[];
  /** simulator ids: optical-bench | sensor | bayer | memory | usb | stereo | laser-profile | bandwidth-pipeline | playground */
  simulators: string[];
  /** Markdown summary shown at the top */
  summary: string;
  sections: Section[];
  keyFormulas: KeyFormula[];
  workedExamples: WorkedExample[];
  revisionQuestions: QA[];
  exercises: Exercise[];
  quiz: QuizQuestion[];
  flashcards: { front: string; back: string }[];
  glossary: GlossaryEntry[];
  references: Reference[];
}

export interface Formula {
  id: string;
  category:
    | 'Physics of light'
    | 'Optics'
    | 'Sensor'
    | 'ADC'
    | 'Image size'
    | 'Packing'
    | 'Compression'
    | 'FPS & timing'
    | 'Bandwidth'
    | 'Storage'
    | 'Pixel measurement'
    | 'Stereo depth'
    | 'Laser triangulation'
    | 'Coordinate transformation'
    | 'Measurement uncertainty';
  name: string;
  tex: string;
  variables: { symbol: string; meaning: string; unit: string }[];
  assumptions: string[];
  /** Markdown */
  workedExample: string;
  useCase: string;
  commonMistakes: string[];
  /** calculator id */
  calculator?: string;
  chapter?: string;
}

export interface TroubleshootingEntry {
  id: string;
  title: string;
  symptoms: string[];
  layer: 'Physical/Optical' | 'Electrical/Link' | 'Protocol/Transport' | 'Driver/OS' | 'SDK/Application' | 'Algorithm/Calibration' | 'Mechanical/Synchronization';
  likelyCauses: string[];
  diagnosticSteps: string[];
  dataToCollect: string[];
  expectedObservations: string[];
  solutions: string[];
  relatedChapters: string[];
  tags: string[];
}
