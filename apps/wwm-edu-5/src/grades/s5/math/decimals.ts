import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, fromThousandths as plain, NAMES, numericQ, showThousandths as show } from './helpers';

export const meta: GeneratorMeta = { id: 'decimals', name: bi('Decimals', '小数'), icon: 'decimal', term: 2 };

/** A decimal held as whole thousandths, with exactly `places` decimal places showing. */
function decimal(rng: Rng, places: number, minWhole: number, maxWhole: number): number {
  const unit = 10 ** (3 - places);
  let frac = rng.int(1, 10 ** places - 1);
  if (frac % 10 === 0) frac += rng.int(1, 9);
  return rng.int(minWhole, maxWhole) * 1000 + frac * unit;
}

function rounding(rng: Rng, difficulty: Difficulty): Question {
  const value = decimal(rng, 3, 0, difficulty === 'standard' ? 60 : 900);
  const places = rng.pick(difficulty === 'standard' ? [1, 2] : [0, 1, 2]);
  const unit = 10 ** (3 - places);
  const answer = Math.round(value / unit) * unit;
  const names = [bi('the nearest whole number', '最接近的整数'), bi('1 decimal place', '一位小数'), bi('2 decimal places', '两位小数')][places];
  const digit = Math.floor(value / (unit / 10)) % 10;
  // The keypad cannot type trailing zeros that matter, so the answer is compared by value.
  return numericQ({
    id: `dec-round-${value}-${places}`, topic: meta.id,
    prompt: bi(`Round ${show(value)} to ${names.en}.`, `把 ${show(value)} 四舍五入到${names.zh}。`),
    explain: bi(`The next digit is ${digit}. ${digit >= 5 ? '5 or more, so round up' : 'Less than 5, so round down'}: ${(answer / 1000).toFixed(places)}.`, `下一位数字是 ${digit}。${digit >= 5 ? '满 5，进一' : '不满 5，舍去'}：${(answer / 1000).toFixed(places)}。`),
  }, plain(answer));
}

function addSubtract(rng: Rng, difficulty: Difficulty): Question {
  const places = difficulty === 'standard' ? 2 : 3;
  const a = decimal(rng, places, 20, 400);
  const b = decimal(rng, rng.int(1, places), 1, 90);
  const c = decimal(rng, rng.int(1, places), 1, 15);
  const plusFirst = rng.chance(0.5);
  const answer = plusFirst ? a + b - c : a - c + b;
  const text = plusFirst ? `${show(a)} + ${show(b)} − ${show(c)}` : `${show(a)} − ${show(c)} + ${show(b)}`;
  const step = plusFirst ? a + b : a - c;
  return numericQ({
    id: `dec-mix-${a}-${b}-${c}-${plusFirst ? 'p' : 'm'}`, topic: meta.id,
    prompt: bi(`${text} = ?`, `${text} = ?`),
    explain: bi(`Line up the decimal points and work from left to right. First step: ${show(step)}. Answer: ${show(answer)}.`, `小数点对齐，从左到右计算。第一步：${show(step)}。答案：${show(answer)}。`),
  }, plain(answer));
}

function multiply(rng: Rng, difficulty: Difficulty): Question {
  const by = rng.chance(0.25) ? rng.pick([100, 1000]) : difficulty === 'standard' ? rng.int(3, 15) : rng.int(12, 85);
  const a = decimal(rng, difficulty === 'standard' ? rng.int(1, 2) : rng.int(2, 3), 0, difficulty === 'standard' ? 40 : 120);
  const answer = a * by;
  const power = by === 100 || by === 1000;
  return numericQ({
    id: `dec-mul-${a}-${by}`, topic: meta.id,
    prompt: bi(`${show(a)} × ${fmt(by)} = ?`, `${show(a)} × ${fmt(by)} = ?`),
    explain: bi(power ? `Multiplying by ${fmt(by)} moves the decimal point ${String(by).length - 1} places to the right: ${show(answer)}.` : `Multiply as whole numbers, then place the decimal point so the answer has as many decimal places as ${show(a)}: ${show(answer)}.`, power ? `乘以 ${fmt(by)}，小数点向右移 ${String(by).length - 1} 位：${show(answer)}。` : `先当作整数相乘，再点上小数点，小数位数与 ${show(a)} 相同：${show(answer)}。`),
  }, plain(answer));
}

function divide(rng: Rng, difficulty: Difficulty): Question {
  if (rng.chance(0.25)) {
    // A whole number or decimal divided by 100 or 1000, with a quotient of at most three decimal places.
    const by = rng.pick([100, 1000]);
    const quotient = rng.int(1, 9999) * (by === 100 ? 10 : 1) + (by === 100 ? rng.int(1, 9) * 10 : 0);
    const dividend = quotient * by;
    return numericQ({
      id: `dec-div-${dividend}-${by}`, topic: meta.id,
      prompt: bi(`${show(dividend)} ÷ ${fmt(by)} = ?`, `${show(dividend)} ÷ ${fmt(by)} = ?`),
      explain: bi(`Dividing by ${fmt(by)} moves the decimal point ${String(by).length - 1} places to the left: ${show(quotient)}.`, `除以 ${fmt(by)}，小数点向左移 ${String(by).length - 1} 位：${show(quotient)}。`),
    }, plain(quotient));
  }
  // Build the quotient first so it always has at most three decimal places.
  const by = difficulty === 'standard' ? rng.int(2, 12) : rng.int(11, 64);
  const quotient = decimal(rng, difficulty === 'standard' ? rng.int(1, 2) : rng.int(2, 3), 0, difficulty === 'standard' ? 30 : 60);
  const dividend = quotient * by;
  return numericQ({
    id: `dec-div-${dividend}-${by}`, topic: meta.id,
    prompt: bi(`${show(dividend)} ÷ ${by} = ?`, `${show(dividend)} ÷ ${by} = ?`),
    explain: bi(`Divide as usual and put the decimal point in the quotient above the one in ${show(dividend)}. Check: ${show(quotient)} × ${by} = ${show(dividend)}.`, `照常计算，商的小数点要和 ${show(dividend)} 的小数点对齐。验算：${show(quotient)} × ${by} = ${show(dividend)}。`),
  }, plain(quotient));
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  if (rng.chance(0.5)) {
    const laps = difficulty === 'standard' ? rng.int(3, 9) : rng.int(12, 30);
    const lap = decimal(rng, difficulty === 'standard' ? 1 : 2, 0, 2);
    return numericQ({
      id: `dec-story-laps-${lap}-${laps}`, topic: meta.id,
      prompt: bi(`One lap of the park path is ${show(lap)} km. ${who.en} cycles ${laps} laps. How many kilometres is that?`, `公园小路一圈长 ${show(lap)} 公里。${who.zh}骑脚车绕了 ${laps} 圈。一共骑了多少公里？`),
      explain: bi(`${show(lap)} × ${laps} = ${show(lap * laps)} km.`, `${show(lap)} × ${laps} = ${show(lap * laps)} 公里。`),
    }, plain(lap * laps));
  }
  const cups = difficulty === 'standard' ? rng.int(4, 9) : rng.int(12, 25);
  const each = decimal(rng, difficulty === 'standard' ? 2 : 3, 0, 0);
  const total = each * cups;
  return numericQ({
    id: `dec-story-juice-${total}-${cups}`, topic: meta.id,
    prompt: bi(`${show(total)} litres of juice is poured equally into ${cups} cups. How many litres are in each cup?`, `把 ${show(total)} 升果汁平均倒进 ${cups} 个杯子。每个杯子有多少升？`),
    explain: bi(`${show(total)} ÷ ${cups} = ${show(each)} litres.`, `${show(total)} ÷ ${cups} = ${show(each)} 升。`),
  }, plain(each));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.pick([rounding, addSubtract, multiply, divide, story])(rng, difficulty);
}
