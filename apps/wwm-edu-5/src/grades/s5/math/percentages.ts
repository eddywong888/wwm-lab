import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, fractionText, mcqQ, NAMES, numericQ, sameFraction } from './helpers';

export const meta: GeneratorMeta = { id: 'percentages', name: bi('Percentages', '百分比'), icon: 'percent', term: 2 };

/** Fractions whose percentage is a whole number. */
const PARTS: [number, number][] = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10], [1, 20], [3, 20], [7, 20], [1, 25], [3, 25]];

function mixedToPercent(rng: Rng, difficulty: Difficulty): Question {
  const whole = rng.int(1, difficulty === 'standard' ? 2 : 5);
  const [n, d] = rng.pick(difficulty === 'standard' ? PARTS.slice(0, 11) : PARTS);
  const percent = whole * 100 + n * 100 / d;
  return numericQ({
    id: `pct-mixed-${whole}-${n}-${d}`, topic: meta.id,
    prompt: bi(`Write ${whole} ${n}/${d} as a percentage. Type the number only.`, `把 ${whole} ${n}/${d} 写成百分比。只需输入数字。`),
    explain: bi(`${whole} whole${whole > 1 ? 's are' : ' is'} ${whole * 100}% and ${n}/${d} is ${n * 100 / d}%. Together: ${percent}%.`, `${whole} 个整体是 ${whole * 100}%，${n}/${d} 是 ${n * 100 / d}%，合起来是 ${percent}%。`),
  }, percent);
}

function percentToMixed(rng: Rng, difficulty: Difficulty): Question {
  const whole = rng.int(1, difficulty === 'standard' ? 2 : 4);
  const [n, d] = rng.pick(difficulty === 'standard' ? PARTS.slice(0, 11) : PARTS);
  const percent = whole * 100 + n * 100 / d;
  const answer = `${whole} ${n}/${d}`;
  return mcqQ({
    id: `pct-tomixed-${percent}`, topic: meta.id,
    prompt: bi(`Write ${percent}% as a mixed number in simplest form.`, `把 ${percent}% 写成最简带分数。`),
    explain: bi(`${percent}% = ${percent}/100. ${whole * 100}% is ${whole} and the remaining ${percent - whole * 100}% is ${n}/${d}, so the answer is ${answer}.`, `${percent}% = ${percent}/100。${whole * 100}% 是 ${whole}，剩下的 ${percent - whole * 100}% 是 ${n}/${d}，所以答案是 ${answer}。`),
  }, rng, answer, [`${whole} ${d - n}/${d}`, `${whole + 1} ${n}/${d}`, fractionText(percent, 10), `${whole} ${n}/${d * 2}`, `${whole} 1/${d + 1}`, `${whole + 2} ${n}/${d}`], sameFraction);
}

function ofQuantity(rng: Rng, difficulty: Difficulty): Question {
  const percent = difficulty === 'standard' ? rng.pick([10, 20, 25, 30, 40, 50, 60, 75, 110, 120, 150]) : rng.pick([5, 15, 35, 45, 65, 85, 105, 125, 140, 175, 250]);
  const quantity = rng.int(2, difficulty === 'standard' ? 40 : 240) * 20;
  const answer = percent * quantity / 100;
  const item = rng.pick([bi('stamps', '张邮票'), bi('seedlings', '棵树苗'), bi('marbles', '粒弹珠'), bi('pupils', '名学生')]);
  return numericQ({
    id: `pct-of-${percent}-${quantity}`, topic: meta.id,
    prompt: bi(`What is ${percent}% of ${fmt(quantity)} ${item.en}?`, `${fmt(quantity)} ${item.zh}的 ${percent}% 是多少？`),
    explain: bi(`${percent}% means ${percent}/100. ${percent}/100 × ${fmt(quantity)} = ${fmt(answer)}.${percent > 100 ? ' More than 100% gives more than the original amount.' : ''}`, `${percent}% 就是 ${percent}/100。${percent}/100 × ${fmt(quantity)} = ${fmt(answer)}。${percent > 100 ? '超过 100%，结果比原来的数量多。' : ''}`),
  }, answer);
}

function whatPercent(rng: Rng, difficulty: Difficulty): Question {
  // Redraw until the part is a whole number: 65% of 50 questions is not something a pupil can count.
  let whole: number; let percent: number;
  do {
    whole = rng.pick(difficulty === 'standard' ? [20, 25, 50, 100, 200] : [40, 80, 250, 400, 500]);
    percent = difficulty === 'standard' ? rng.int(1, 19) * 5 : rng.pick([105, 110, 120, 125, 150, 175, 15, 35, 45, 85]);
  } while ((whole * percent) % 100 !== 0);
  const part = whole * percent / 100;
  const who = rng.pick(NAMES);
  const over = percent > 100;
  return numericQ({
    id: `pct-what-${part}-${whole}`, topic: meta.id,
    prompt: over
      ? bi(`Last year a club had ${whole} members. This year it has ${part}. What percentage of last year's number is this year's number? Type the number only.`, `一个学会去年有 ${whole} 名会员，今年有 ${part} 名。今年的人数是去年的百分之几？只需输入数字。`)
      : bi(`${who.en} answered ${part} out of ${whole} questions correctly. What percentage is that? Type the number only.`, `${who.zh}在 ${whole} 道题中答对了 ${part} 道。答对的占百分之几？只需输入数字。`),
    explain: bi(`${part}/${whole} × 100% = ${percent}%.`, `${part}/${whole} × 100% = ${percent}%。`),
  }, percent);
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const total = rng.int(4, difficulty === 'standard' ? 30 : 120) * 20;
  const percent = rng.pick(difficulty === 'standard' ? [20, 25, 40, 60, 75] : [15, 35, 45, 55, 65, 85]);
  const part = total * percent / 100;
  return numericQ({
    id: `pct-story-rest-${percent}-${total}`, topic: meta.id,
    prompt: bi(`A library has ${fmt(total)} books. ${percent}% of them are story books. How many books are not story books?`, `图书馆有 ${fmt(total)} 本书，其中 ${percent}% 是故事书。有多少本不是故事书？`),
    explain: bi(`Story books: ${percent}% of ${fmt(total)} = ${fmt(part)}. The rest: ${fmt(total)} − ${fmt(part)} = ${fmt(total - part)}. You can also find ${100 - percent}% of ${fmt(total)}.`, `故事书：${fmt(total)} 的 ${percent}% = ${fmt(part)}。其余：${fmt(total)} − ${fmt(part)} = ${fmt(total - part)}。也可以直接求 ${fmt(total)} 的 ${100 - percent}%。`),
  }, total - part);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.pick([mixedToPercent, percentToMixed, ofQuantity, whatPercent, story])(rng, difficulty);
}
