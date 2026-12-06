import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, fromThousandths as plain, NAMES, numericQ, showThousandths as show } from './helpers';

export const meta: GeneratorMeta = { id: 'measurement', name: bi('Length, mass and volume', '长度、质量与体积'), icon: 'ruler', term: 2 };

interface Pair { big: string; small: string; bigZh: string; smallZh: string; factor: number; kind: 'length' | 'mass' | 'volume' }
const PAIRS: Pair[] = [
  { big: 'cm', small: 'mm', bigZh: '厘米', smallZh: '毫米', factor: 10, kind: 'length' },
  { big: 'm', small: 'cm', bigZh: '米', smallZh: '厘米', factor: 100, kind: 'length' },
  { big: 'km', small: 'm', bigZh: '公里', smallZh: '米', factor: 1000, kind: 'length' },
  { big: 'kg', small: 'g', bigZh: '公斤', smallZh: '克', factor: 1000, kind: 'mass' },
  { big: 'l', small: 'ml', bigZh: '升', smallZh: '毫升', factor: 1000, kind: 'volume' },
];
const FRACTIONS: [number, number][] = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10], [1, 8], [3, 8], [5, 8]];

/** A quantity of the smaller unit, as a whole number, whose larger-unit form has at most three decimal places. */
function smallAmount(rng: Rng, pair: Pair, difficulty: Difficulty): number {
  const step = pair.factor === 1000 ? (difficulty === 'standard' ? 50 : 1) : 1;
  return rng.int(1, Math.floor((difficulty === 'standard' ? 9 : 30) * pair.factor / step)) * step;
}
const asBig = (small: number, pair: Pair) => small * 1000 / pair.factor; // in thousandths of the larger unit

function convertDecimal(rng: Rng, difficulty: Difficulty): Question {
  const pair = rng.pick(PAIRS);
  let small = smallAmount(rng, pair, difficulty);
  if (small % pair.factor === 0) small += pair.factor / 2;
  const big = asBig(small, pair);
  if (rng.chance(0.5)) {
    return numericQ({
      id: `me-tosmall-${pair.big}-${small}`, topic: meta.id,
      prompt: bi(`${show(big)} ${pair.big} = ? ${pair.small}`, `${show(big)} ${pair.bigZh} = ? ${pair.smallZh}`),
      explain: bi(`1 ${pair.big} = ${fmt(pair.factor)} ${pair.small}, so multiply by ${fmt(pair.factor)}: ${fmt(small)} ${pair.small}.`, `1 ${pair.bigZh} = ${fmt(pair.factor)} ${pair.smallZh}，所以乘以 ${fmt(pair.factor)}：${fmt(small)} ${pair.smallZh}。`),
    }, small);
  }
  return numericQ({
    id: `me-tobig-${pair.big}-${small}`, topic: meta.id,
    prompt: bi(`${fmt(small)} ${pair.small} = ? ${pair.big}`, `${fmt(small)} ${pair.smallZh} = ? ${pair.bigZh}`),
    explain: bi(`${fmt(pair.factor)} ${pair.small} = 1 ${pair.big}, so divide by ${fmt(pair.factor)}: ${show(big)} ${pair.big}.`, `${fmt(pair.factor)} ${pair.smallZh} = 1 ${pair.bigZh}，所以除以 ${fmt(pair.factor)}：${show(big)} ${pair.bigZh}。`),
  }, plain(big));
}

function convertFraction(rng: Rng, difficulty: Difficulty): Question {
  const pair = rng.pick(PAIRS);
  const [n, d] = rng.pick(FRACTIONS.filter(([top, bottom]) => (pair.factor * top) % bottom === 0));
  const whole = difficulty === 'standard' ? 0 : rng.int(1, 6);
  const small = whole * pair.factor + pair.factor * n / d;
  const text = whole ? `${whole} ${n}/${d}` : `${n}/${d}`;
  return numericQ({
    id: `me-fraction-${pair.big}-${whole}-${n}-${d}`, topic: meta.id,
    prompt: bi(`${text} ${pair.big} = ? ${pair.small}`, `${text} ${pair.bigZh} = ? ${pair.smallZh}`),
    explain: bi(`${n}/${d} of ${fmt(pair.factor)} ${pair.small} is ${fmt(pair.factor * n / d)} ${pair.small}${whole ? `, and ${whole} ${pair.big} is ${fmt(whole * pair.factor)} ${pair.small}. Together: ${fmt(small)} ${pair.small}` : ''}.`, `${fmt(pair.factor)} ${pair.smallZh}的 ${n}/${d} 是 ${fmt(pair.factor * n / d)} ${pair.smallZh}${whole ? `，${whole} ${pair.bigZh}是 ${fmt(whole * pair.factor)} ${pair.smallZh}，合起来是 ${fmt(small)} ${pair.smallZh}` : ''}。`),
  }, small);
}

function addSubtract(rng: Rng, difficulty: Difficulty): Question {
  const pair = rng.pick(PAIRS.filter((item) => item.factor >= 100));
  const a = smallAmount(rng, pair, difficulty) + pair.factor * 2;
  const b = smallAmount(rng, pair, 'standard');
  const c = difficulty === 'advanced' ? rng.int(1, Math.floor(pair.factor / 2)) : 0;
  const plus = rng.chance(0.5);
  const answer = plus ? a + b + c : a - (b % (pair.factor * 2)) - c;
  const second = plus ? b : b % (pair.factor * 2);
  const sign = plus ? '+' : '−';
  // Mixed units on purpose: the first amount is in the larger unit, the rest in the smaller one.
  const text = (big: string, small: string) => `${show(asBig(a, pair))} ${big} ${sign} ${fmt(second)} ${small}${c ? ` ${sign} ${fmt(c)} ${small}` : ''}`;
  return numericQ({
    id: `me-addsub-${pair.big}-${a}-${second}-${c}-${plus ? 'p' : 'm'}`, topic: meta.id,
    prompt: bi(`${text(pair.big, pair.small)} = ? ${pair.small}`, `${text(pair.bigZh, pair.smallZh)} = ? ${pair.smallZh}`),
    explain: bi(`Use one unit: ${show(asBig(a, pair))} ${pair.big} = ${fmt(a)} ${pair.small}. Then ${fmt(a)} ${sign} ${fmt(second)}${c ? ` ${sign} ${fmt(c)}` : ''} = ${fmt(answer)} ${pair.small}.`, `先统一单位：${show(asBig(a, pair))} ${pair.bigZh} = ${fmt(a)} ${pair.smallZh}。${fmt(a)} ${sign} ${fmt(second)}${c ? ` ${sign} ${fmt(c)}` : ''} = ${fmt(answer)} ${pair.smallZh}。`),
  }, answer);
}

function multiplyDivide(rng: Rng, difficulty: Difficulty): Question {
  const pair = rng.pick(PAIRS.filter((item) => item.factor === 1000));
  const by = difficulty === 'standard' ? rng.int(3, 12) : rng.pick([rng.int(12, 48), 100]);
  const each = rng.int(1, difficulty === 'standard' ? 60 : 400) * (difficulty === 'standard' ? 50 : 5); // smaller unit
  const total = each * by;
  if (rng.chance(0.5)) {
    return numericQ({
      id: `me-mul-${pair.big}-${each}-${by}`, topic: meta.id,
      prompt: bi(`${show(asBig(each, pair))} ${pair.big} × ${by} = ? ${pair.big}`, `${show(asBig(each, pair))} ${pair.bigZh} × ${by} = ? ${pair.bigZh}`),
      explain: bi(`${show(asBig(each, pair))} × ${by} = ${show(asBig(total, pair))} ${pair.big}.`, `${show(asBig(each, pair))} × ${by} = ${show(asBig(total, pair))} ${pair.bigZh}。`),
    }, plain(asBig(total, pair)));
  }
  return numericQ({
    id: `me-div-${pair.big}-${total}-${by}`, topic: meta.id,
    prompt: bi(`${show(asBig(total, pair))} ${pair.big} ÷ ${by} = ? ${pair.small}`, `${show(asBig(total, pair))} ${pair.bigZh} ÷ ${by} = ? ${pair.smallZh}`),
    explain: bi(`${show(asBig(total, pair))} ${pair.big} = ${fmt(total)} ${pair.small}. ${fmt(total)} ÷ ${by} = ${fmt(each)} ${pair.small}.`, `${show(asBig(total, pair))} ${pair.bigZh} = ${fmt(total)} ${pair.smallZh}。${fmt(total)} ÷ ${by} = ${fmt(each)} ${pair.smallZh}。`),
  }, each);
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const kind = rng.int(0, 2);
  if (kind === 0) {
    const bag = rng.int(difficulty === 'standard' ? 2 : 5, difficulty === 'standard' ? 9 : 25) * 500;
    const packs = difficulty === 'standard' ? rng.pick([2, 4, 5, 10]) : rng.pick([8, 20, 25, 40]);
    const each = bag / packs;
    return numericQ({
      id: `me-story-flour-${bag}-${packs}`, topic: meta.id,
      prompt: bi(`${who.en} repacks ${show(bag)} kg of flour equally into ${packs} small bags. What is the mass of each bag in grams?`, `${who.zh}把 ${show(bag)} 公斤面粉平均分装成 ${packs} 小包。每包的质量是多少克？`),
      explain: bi(`${show(bag)} kg = ${fmt(bag)} g. ${fmt(bag)} ÷ ${packs} = ${fmt(each)} g.`, `${show(bag)} 公斤 = ${fmt(bag)} 克。${fmt(bag)} ÷ ${packs} = ${fmt(each)} 克。`),
    }, each);
  }
  if (kind === 1) {
    const jug = rng.int(3, difficulty === 'standard' ? 8 : 30) * 250;
    const glass = rng.pick([125, 150, 200, 250]);
    const poured = rng.int(2, Math.min(9, Math.floor(jug / glass) - 1));
    const left = jug - glass * poured;
    return numericQ({
      id: `me-story-jug-${jug}-${glass}-${poured}`, topic: meta.id,
      prompt: bi(`A jug holds ${show(jug)} l of barley drink. ${who.en} pours ${poured} glasses of ${glass} ml each. How many millilitres are left in the jug?`, `一个水壶装有 ${show(jug)} 升薏米水。${who.zh}倒了 ${poured} 杯，每杯 ${glass} 毫升。水壶里还剩多少毫升？`),
      explain: bi(`${show(jug)} l = ${fmt(jug)} ml. Poured: ${poured} × ${glass} = ${fmt(poured * glass)} ml. Left: ${fmt(jug)} − ${fmt(poured * glass)} = ${fmt(left)} ml.`, `${show(jug)} 升 = ${fmt(jug)} 毫升。倒出：${poured} × ${glass} = ${fmt(poured * glass)} 毫升。剩下：${fmt(jug)} − ${fmt(poured * glass)} = ${fmt(left)} 毫升。`),
    }, left);
  }
  const legs = [0, 1, 2].map(() => rng.int(4, difficulty === 'standard' ? 30 : 95) * (difficulty === 'standard' ? 100 : 25));
  const total = legs.reduce((a, b) => a + b, 0);
  return numericQ({
    id: `me-story-walk-${legs.join('-')}`, topic: meta.id,
    prompt: bi(`${who.en} walks ${fmt(legs[0])} m to the library, ${show(legs[1])} km to the market and ${fmt(legs[2])} m home. How many kilometres is the whole walk?`, `${who.zh}走 ${fmt(legs[0])} 米到图书馆，再走 ${show(legs[1])} 公里到巴刹，然后走 ${fmt(legs[2])} 米回家。全程是多少公里？`),
    explain: bi(`In metres: ${fmt(legs[0])} + ${fmt(legs[1])} + ${fmt(legs[2])} = ${fmt(total)} m, which is ${show(total)} km.`, `以米计算：${fmt(legs[0])} + ${fmt(legs[1])} + ${fmt(legs[2])} = ${fmt(total)} 米，也就是 ${show(total)} 公里。`),
  }, plain(total));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.pick([convertDecimal, convertFraction, addSubtract, multiplyDivide, story])(rng, difficulty);
}
