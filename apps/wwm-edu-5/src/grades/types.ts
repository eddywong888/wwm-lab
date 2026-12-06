import type { Bilingual, Generator, GeneratorMeta, Subject } from '../engine/types';
import type { Draft } from './s5/content/constructed/drafts';

export type LanguageSubject = Exclude<Subject, 'math'>;

/** A writing/reasoning studio: self-checked drafts plus marked questions from one topic. */
export interface StudioDef extends GeneratorMeta {
  subject: Subject;
  /** Where the marked questions come from: a bank topic id, or 'mixed' for mixed maths. */
  markedTopic: string;
}

/**
 * Everything that belongs to one school year. The engine, the store and the
 * screens read the year's content only through this object, so another year is
 * a second folder beside `s5/` plus a picker, with no engine changes.
 */
export interface GradePack {
  id: string;
  /** Value of the `g` query the backend uses to keep this year's data apart. */
  apiGrade: string;
  /** localStorage key for this year's saved state. */
  storageKey: string;
  label: Bilingual;
  tagline: Bilingual;
  /** Home groups maths topics by `meta.term`; these are the two headings. */
  termLabels: [Bilingual, Bilingual];
  mathGenerators: Generator[];
  bankTopics: Record<LanguageSubject, GeneratorMeta[]>;
  /** Four topics per language; an assessment paper takes five questions from each. */
  assessmentTopics: Record<LanguageSubject, readonly string[]>;
  studios: StudioDef[];
  loadBank(subject: LanguageSubject): Promise<unknown[]>;
  loadDrafts(): Promise<Record<string, Draft[]>>;
}
