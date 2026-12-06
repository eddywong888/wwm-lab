import type { Rng } from '../../../engine/rng';
import type { Bilingual, Question, QuestionVisual } from '../../../engine/types';
import { formatNumber } from '../../../engine/format';

export const bi = (en: string, zh: string): Bilingual => ({ en, zh });
export const fmt = formatNumber;

/** Names used in word problems. */
export const NAMES = [
  bi('Mei Ling', '美玲'), bi('Aiman', '艾曼'), bi('Kavitha', '卡维塔'), bi('Jia Hao', '家豪'),
  bi('Siti', '西蒂'), bi('Arjun', '阿俊'), bi('Hui Min', '慧敏'), bi('Farid', '法力'),
];

interface Parts {
  id: string;
  topic: string;
  prompt: Bilingual;
  explain: Bilingual;
  visual?: QuestionVisual;
}

/** A question answered on the keypad. `answer` must be plain digits with an optional decimal point. */
export function numericQ(parts: Parts, answer: string | number): Question {
  return { ...parts, kind: 'numeric', answer: String(answer) };
}

/**
 * A four-choice question. `wrong` lists likely pupil errors, most telling first.
 * Duplicates of the answer or of each other are dropped; `sameAs` lets a caller
 * also drop choices that are equal in value but written differently.
 */
export function mcqQ(parts: Parts, rng: Rng, answer: string, wrong: readonly string[], sameAs: (a: string, b: string) => boolean = (a, b) => a === b): Question {
  const picked: string[] = [];
  for (const candidate of wrong) {
    if (picked.length === 3) break;
    if (sameAs(candidate, answer) || picked.some((item) => sameAs(item, candidate))) continue;
    picked.push(candidate);
  }
  if (picked.length < 3) throw new Error(`${parts.id}: needs three distinct wrong choices, got ${picked.length}`);
  return { ...parts, kind: 'mcq', choices: rng.shuffle([answer, ...picked]), answer };
}

/** Wrong whole-number choices: the given errors first, then near misses, never negative or equal to the answer. */
export function wrongNumbers(rng: Rng, answer: number, errors: readonly number[], format: (n: number) => string = String): string[] {
  const step = answer >= 1000 ? rng.pick([10, 100]) : answer >= 20 ? rng.pick([2, 5, 10]) : 1;
  const near = [answer + step, answer - step, answer + 2 * step, answer - 2 * step, answer + 3 * step, answer + 4 * step];
  return [...errors, ...near].filter((n) => Number.isFinite(n) && n >= 0 && n !== answer).map(format);
}

// ---- Decimals as whole thousandths, so 0.1 + 0.2 never becomes 0.30000000000000004 ----

/** Thousandths to a plain decimal string: 2350 gives "2.35", 4000 gives "4". */
export function fromThousandths(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.round(value));
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${sign}${whole}${frac ? `.${frac}` : ''}`;
}

/** Thousandths to a decimal string with thousands separators in the whole part, for prompts. */
export function showThousandths(value: number): string {
  const [whole, frac] = fromThousandths(value).split('.');
  return `${fmt(Number(whole))}${frac ? `.${frac}` : ''}`;
}

// ---- Fractions ----

export function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

/** A fraction in simplest form as pupils write it: "3/8", "2 1/4" or "6". */
export function fractionText(numerator: number, denominator: number): string {
  const g = gcd(numerator, denominator);
  const n = numerator / g;
  const d = denominator / g;
  if (d === 1) return String(n);
  const whole = Math.floor(n / d);
  return whole > 0 ? `${whole} ${n - whole * d}/${d}` : `${n}/${d}`;
}

/** The value of "3/8", "2 1/4" or "6". */
export function fractionValue(text: string): number {
  const match = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(text);
  return match ? Number(match[1] ?? 0) + Number(match[2]) / Number(match[3]) : Number(text);
}

export const sameFraction = (a: string, b: string) => Math.abs(fractionValue(a) - fractionValue(b)) < 1e-9;
