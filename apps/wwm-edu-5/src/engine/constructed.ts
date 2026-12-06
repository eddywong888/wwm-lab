import type { Difficulty, Question } from './types';
import type { Rng } from './rng';
// Type-only: erased at build time, so the studio banks stay in their own chunk.
import type { Draft } from '../grades/s5/content/constructed/drafts';
import { GRADE, type StudioDef } from '../grades';

export const CONSTRUCTED_SESSION_SIZE = 3;
export const CONSTRUCTED_TOPICS: StudioDef[] = GRADE.studios;

// The three studio banks are long bilingual prompts, models and rubrics. They
// load on demand (like the English/Chinese question banks) so the initial
// bundle stays small; call ensureConstructedContent() before a studio session.
let BANKS: Record<string, Draft[]> | null = null;
let pendingLoad: Promise<void> | null = null;

export function isConstructedContentLoaded(): boolean { return BANKS !== null; }

export async function ensureConstructedContent(): Promise<void> {
  if (BANKS) return;
  pendingLoad ??= (async () => {
    BANKS = await GRADE.loadDrafts();
  })();
  try {
    await pendingLoad;
  } finally {
    pendingLoad = null;
  }
}

function banks(): Record<string, Draft[]> {
  if (!BANKS) throw new Error('Studio content must be loaded before starting practice');
  return BANKS;
}

export function isConstructedTopic(id: string): boolean { return CONSTRUCTED_TOPICS.some((topic) => topic.id === id); }
export function constructedSubject(id: string) { return CONSTRUCTED_TOPICS.find((topic) => topic.id === id)?.subject; }
export function studioDef(id: string): StudioDef | undefined { return CONSTRUCTED_TOPICS.find((topic) => topic.id === id); }

function stablePromptId(text: string): string {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
}

export function validateConstructedContent(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>(); const prompts = new Set<string>(); const models = new Set<string>();
  for (const [topic, drafts] of Object.entries(banks())) for (const draft of drafts) {
    const id = `${topic}-${draft.difficulty}-${stablePromptId(draft.prompt.en)}`;
    if (ids.has(id)) errors.push(`Duplicate id: ${id}`); ids.add(id);
    if (prompts.has(draft.prompt.en)) errors.push(`Duplicate prompt: ${draft.prompt.en}`); prompts.add(draft.prompt.en);
    if (models.has(draft.model.en)) errors.push(`Duplicate model: ${draft.model.en}`); models.add(draft.model.en);
    if (draft.criteria.length < 3 || draft.criteria.some((item) => !item.en.trim() || !item.zh.trim())) errors.push(`${id}: incomplete criteria`);
    const englishRange = /Write (\d)[–-](\d) sentences/i.exec(draft.prompt.en);
    const chineseRange = /(?:写|续写)([三四五六七八])至([四五六七八九])句话/.exec(draft.prompt.zh);
    const numeral = (char: string) => '零一二三四五六七八九'.indexOf(char);
    const range = englishRange ? [Number(englishRange[1]), Number(englishRange[2])] : chineseRange ? [numeral(chineseRange[1]), numeral(chineseRange[2])] : null;
    if (range) {
      const text = topic === 'english-writing-studio' ? draft.model.en : draft.model.zh;
      const count = (text.match(topic === 'english-writing-studio' ? /[.!?](?:\s|$)/g : /[。！？]/g) ?? []).length;
      if (count < range[0] || count > range[1]) errors.push(`${id}: model has ${count} sentences, expected ${range[0]}-${range[1]}`);
    }
  }
  return errors;
}

export function generateConstructedSession(topic: string, difficulty: Difficulty, rng: Rng): Question[] {
  const pool = banks()[topic]?.filter((item) => item.difficulty === difficulty);
  if (!pool || pool.length < CONSTRUCTED_SESSION_SIZE) throw new Error(`Unknown or incomplete self-review topic: ${topic}/${difficulty}`);
  return rng.shuffle(pool).slice(0, CONSTRUCTED_SESSION_SIZE).map((item) => ({
    id: `${topic}-${difficulty}-${stablePromptId(item.prompt.en)}`,
    kind: 'self-check', topic, difficulty, prompt: item.prompt,
    answer: item.model.en,
    selfReview: { modelAnswer: item.model, criteria: item.criteria },
  }));
}
