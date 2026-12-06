import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fractionText, gcd, mcqQ, NAMES, sameFraction } from './helpers';

export const meta: GeneratorMeta = { id: 'fractions', name: bi('Multiplying fractions', '分数乘法'), icon: 'pie', term: 2 };

interface Frac { whole: number; n: number; d: number }

/** A proper fraction in simplest form with a denominator up to 10. */
function proper(rng: Rng): Frac {
  const d = rng.int(2, 10);
  let n = rng.int(1, d - 1);
  while (gcd(n, d) !== 1) n = rng.int(1, d - 1);
  return { whole: 0, n, d };
}
const mixedNumber = (rng: Rng): Frac => ({ ...proper(rng), whole: rng.int(1, 4) });
const whole = (rng: Rng, max: number): Frac => ({ whole: rng.int(2, max), n: 0, d: 1 });
const top = (f: Frac) => f.whole * f.d + f.n;
const show = (f: Frac) => f.n === 0 ? String(f.whole) : f.whole ? `${f.whole} ${f.n}/${f.d}` : `${f.n}/${f.d}`;
const improper = (f: Frac) => f.n === 0 ? `${f.whole}` : `${top(f)}/${f.d}`;

function product(rng: Rng, a: Frac, b: Frac, id: string, prompt: { en: string; zh: string }): Question {
  const n = top(a) * top(b);
  const d = a.d * b.d;
  const answer = fractionText(n, d);
  // What pupils do instead of multiplying tops and bottoms.
  const wrong = [
    fractionText(top(a) * b.d + top(b) * a.d, d),                       // added instead
    fractionText(top(a) * b.d, a.d * top(b) || 1),                      // flipped the second number
    fractionText(a.whole * b.whole * d + a.n * b.n || 1, d),            // multiplied wholes and fractions separately
    fractionText(top(a) + top(b), a.d + b.d),                           // added tops and bottoms
    fractionText(n, d * 2), fractionText(n + d, d), fractionText(n * 2, d), fractionText(n + 1, d + 1),
  ];
  const usesMixed = a.whole > 0 && a.n > 0 || b.whole > 0 && b.n > 0;
  return mcqQ({
    id, topic: meta.id, prompt,
    explain: bi(`${usesMixed ? `Change mixed numbers to improper fractions: ${improper(a)} × ${improper(b)}. ` : ''}Multiply the numerators and the denominators: ${top(a)} × ${top(b)} = ${n} and ${a.d} × ${b.d} = ${d}. ${n}/${d}${fractionText(n, d) === `${n}/${d}` ? '' : ` = ${answer}`} in simplest form.`, `${usesMixed ? `先把带分数化成假分数：${improper(a)} × ${improper(b)}。` : ''}分子乘分子，分母乘分母：${top(a)} × ${top(b)} = ${n}，${a.d} × ${b.d} = ${d}。${n}/${d}${fractionText(n, d) === `${n}/${d}` ? '' : ` = ${answer}`}（最简分数）。`),
  }, rng, answer, wrong, sameFraction);
}

function calculate(rng: Rng, difficulty: Difficulty): Question {
  const pairs: (() => [Frac, Frac])[] = difficulty === 'standard'
    ? [() => [whole(rng, 12), proper(rng)], () => [proper(rng), whole(rng, 12)], () => [proper(rng), proper(rng)], () => [mixedNumber(rng), whole(rng, 6)]]
    : [() => [mixedNumber(rng), proper(rng)], () => [proper(rng), mixedNumber(rng)], () => [mixedNumber(rng), mixedNumber(rng)], () => [mixedNumber(rng), whole(rng, 9)]];
  const [a, b] = rng.pick(pairs)();
  const text = `${show(a)} × ${show(b)}`;
  return product(rng, a, b, `fr-mul-${text.replace(/[ /×]+/g, '_')}`, bi(`${text} = ? Give the answer in simplest form.`, `${text} = ? 答案写成最简分数。`));
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const kind = rng.int(0, 2);
  if (kind === 0) {
    const each = difficulty === 'standard' ? proper(rng) : mixedNumber(rng);
    const count = whole(rng, 9);
    return product(rng, count, each, `fr-story-bottles-${count.whole}-${show(each).replace(/[ /]/g, '_')}`, bi(`${who.en} fills ${count.whole} bottles. Each bottle holds ${show(each)} litres of water. How many litres of water is that altogether?`, `${who.zh}装满了 ${count.whole} 个瓶子，每个瓶子装 ${show(each)} 升水。一共有多少升水？`));
  }
  if (kind === 1) {
    const part = proper(rng);
    const of = difficulty === 'standard' ? proper(rng) : mixedNumber(rng);
    return product(rng, part, of, `fr-story-ribbon-${show(part).replace('/', '_')}-${show(of).replace(/[ /]/g, '_')}`, bi(`A ribbon is ${show(of)} m long. ${who.en} uses ${show(part)} of it. What length of ribbon does ${who.en} use, in metres?`, `一条丝带长 ${show(of)} 米。${who.zh}用了它的 ${show(part)}。${who.zh}用了多少米丝带？`));
  }
  const length = mixedNumber(rng);
  const width = difficulty === 'standard' ? whole(rng, 6) : mixedNumber(rng);
  return product(rng, length, width, `fr-story-garden-${show(length).replace(/[ /]/g, '_')}-${show(width).replace(/[ /]/g, '_')}`, bi(`A vegetable plot is ${show(length)} m long and ${show(width)} m wide. What is its area in square metres?`, `一块菜地长 ${show(length)} 米，宽 ${show(width)} 米。它的面积是多少平方米？`));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.chance(0.65) ? calculate(rng, difficulty) : story(rng, difficulty);
}
