import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, NAMES, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'mul-div', name: bi('Multiplication and division', '乘法与除法'), icon: 'multiply', term: 1 };

/** A multiplier Year 5 uses: up to two digits, 100 or 1000. */
function multiplier(rng: Rng, difficulty: Difficulty): number {
  if (rng.chance(0.2)) return rng.pick([100, 1000]);
  return difficulty === 'standard' ? rng.int(11, 39) : rng.int(24, 99);
}

function factors(rng: Rng, difficulty: Difficulty): [number, number] {
  const b = multiplier(rng, difficulty);
  const cap = Math.floor(1_000_000 / b);
  const a = rng.int(Math.min(cap, difficulty === 'standard' ? 101 : 1001), Math.min(cap, difficulty === 'standard' ? 2500 : 40_000));
  return [a, b];
}

function multiply(rng: Rng, difficulty: Difficulty): Question {
  const [a, b] = factors(rng, difficulty);
  const tens = Math.floor(b / 10) * 10;
  const split = b < 100 && b % 10 !== 0;
  return numericQ({
    id: `md-mul-${a}-${b}`, topic: meta.id,
    prompt: bi(`${fmt(a)} × ${fmt(b)} = ?`, `${fmt(a)} × ${fmt(b)} = ?`),
    explain: bi(split ? `Split ${b} into ${tens} and ${b - tens}: ${fmt(a)} × ${tens} = ${fmt(a * tens)} and ${fmt(a)} × ${b - tens} = ${fmt(a * (b - tens))}. Add them: ${fmt(a * b)}.` : `Multiplying by ${fmt(b)} moves each digit ${String(b).length - 1} places to the left: ${fmt(a * b)}.`, split ? `把 ${b} 分成 ${tens} 和 ${b - tens}：${fmt(a)} × ${tens} = ${fmt(a * tens)}，${fmt(a)} × ${b - tens} = ${fmt(a * (b - tens))}。相加得 ${fmt(a * b)}。` : `乘以 ${fmt(b)}，每个数字向左移 ${String(b).length - 1} 位：${fmt(a * b)}。`),
  }, a * b);
}

function divide(rng: Rng, difficulty: Difficulty): Question {
  const [quotient, divisor] = factors(rng, difficulty);
  const dividend = quotient * divisor;
  return numericQ({
    id: `md-div-${dividend}-${divisor}`, topic: meta.id,
    prompt: bi(`${fmt(dividend)} ÷ ${fmt(divisor)} = ?`, `${fmt(dividend)} ÷ ${fmt(divisor)} = ?`),
    explain: bi(`Check with multiplication: ${fmt(quotient)} × ${fmt(divisor)} = ${fmt(dividend)}, so the answer is ${fmt(quotient)}.`, `用乘法验算：${fmt(quotient)} × ${fmt(divisor)} = ${fmt(dividend)}，所以答案是 ${fmt(quotient)}。`),
  }, quotient);
}

function remainder(rng: Rng): Question {
  const divisor = rng.int(12, 89);
  const quotient = rng.int(120, 9000);
  const rest = rng.int(1, divisor - 1);
  const dividend = quotient * divisor + rest;
  const askRemainder = rng.chance(0.5);
  return numericQ({
    id: `md-rem-${dividend}-${divisor}-${askRemainder ? 'r' : 'q'}`, topic: meta.id,
    prompt: bi(`${fmt(dividend)} ÷ ${divisor} gives a whole-number quotient and a remainder. What is the ${askRemainder ? 'remainder' : 'quotient'}?`, `${fmt(dividend)} ÷ ${divisor} 得到整数商和余数。${askRemainder ? '余数' : '商'}是多少？`),
    explain: bi(`${fmt(quotient)} × ${divisor} = ${fmt(quotient * divisor)}, and ${fmt(dividend)} − ${fmt(quotient * divisor)} = ${rest}. Quotient ${fmt(quotient)}, remainder ${rest}.`, `${fmt(quotient)} × ${divisor} = ${fmt(quotient * divisor)}，${fmt(dividend)} − ${fmt(quotient * divisor)} = ${rest}。商是 ${fmt(quotient)}，余数是 ${rest}。`),
  }, askRemainder ? rest : quotient);
}

/** One unknown letter in a multiplication or division sentence. */
function unknown(rng: Rng, difficulty: Difficulty): Question {
  const [a, b] = factors(rng, difficulty);
  const product = a * b;
  const letter = rng.pick(['a', 'b', 'k', 'm', 'n', 'p']);
  const form = rng.int(0, 3);
  const sentences = [
    { text: `${letter} × ${fmt(b)} = ${fmt(product)}`, answer: a, en: `Divide to undo the multiplication: ${fmt(product)} ÷ ${fmt(b)} = ${fmt(a)}.`, zh: `用除法倒推：${fmt(product)} ÷ ${fmt(b)} = ${fmt(a)}。` },
    { text: `${fmt(a)} × ${letter} = ${fmt(product)}`, answer: b, en: `Divide to undo the multiplication: ${fmt(product)} ÷ ${fmt(a)} = ${fmt(b)}.`, zh: `用除法倒推：${fmt(product)} ÷ ${fmt(a)} = ${fmt(b)}。` },
    { text: `${letter} ÷ ${fmt(b)} = ${fmt(a)}`, answer: product, en: `Multiply to undo the division: ${fmt(a)} × ${fmt(b)} = ${fmt(product)}.`, zh: `用乘法倒推：${fmt(a)} × ${fmt(b)} = ${fmt(product)}。` },
    { text: `${fmt(product)} ÷ ${letter} = ${fmt(a)}`, answer: b, en: `The divisor is the dividend divided by the quotient: ${fmt(product)} ÷ ${fmt(a)} = ${fmt(b)}.`, zh: `除数 = 被除数 ÷ 商：${fmt(product)} ÷ ${fmt(a)} = ${fmt(b)}。` },
  ][form];
  return numericQ({
    id: `md-unknown-${form}-${a}-${b}`, topic: meta.id,
    prompt: bi(`${sentences.text}. Find the value of ${letter}.`, `${sentences.text}。求 ${letter} 的值。`),
    explain: bi(sentences.en, sentences.zh),
  }, sentences.answer);
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  if (rng.chance(0.5)) {
    const boxes = difficulty === 'standard' ? rng.int(12, 48) : rng.int(36, 95);
    const each = rng.int(24, 480);
    return numericQ({
      id: `md-story-boxes-${boxes}-${each}`, topic: meta.id,
      prompt: bi(`A shop orders ${boxes} cartons of pencils. Each carton holds ${fmt(each)} pencils. How many pencils are ordered?`, `一家商店订购了 ${boxes} 箱铅笔，每箱有 ${fmt(each)} 支。一共订购了多少支铅笔？`),
      explain: bi(`Equal groups, so multiply: ${boxes} × ${fmt(each)} = ${fmt(boxes * each)}.`, `每箱数量相同，用乘法：${boxes} × ${fmt(each)} = ${fmt(boxes * each)}。`),
    }, boxes * each);
  }
  const rows = difficulty === 'standard' ? rng.int(12, 36) : rng.int(25, 96);
  const perRow = rng.int(45, 900);
  const total = rows * perRow;
  return numericQ({
    id: `md-story-seedlings-${total}-${rows}`, topic: meta.id,
    prompt: bi(`${who.en}'s uncle plants ${fmt(total)} seedlings in ${rows} equal rows. How many seedlings are in each row?`, `${who.zh}的叔叔把 ${fmt(total)} 棵树苗平均种成 ${rows} 行。每行有多少棵？`),
    explain: bi(`Share equally, so divide: ${fmt(total)} ÷ ${rows} = ${fmt(perRow)}.`, `平均分，用除法：${fmt(total)} ÷ ${rows} = ${fmt(perRow)}。`),
  }, perRow);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.15)) return remainder(rng);
  return rng.pick([multiply, divide, unknown, story])(rng, difficulty);
}
