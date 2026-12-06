import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, mcqQ, NAMES, numericQ, wrongNumbers } from './helpers';

export const meta: GeneratorMeta = { id: 'mixed-operations', name: bi('Mixed operations', '混合运算'), icon: 'calculator', term: 1 };

type Form = 'a+b×c' | 'a−b×c' | '(a+b)×c' | '(a−b)×c' | 'a+b÷c' | 'a−b÷c' | '(a+b)÷c' | '(a−b)÷c';
const FORMS: Form[] = ['a+b×c', 'a−b×c', '(a+b)×c', '(a−b)×c', 'a+b÷c', 'a−b÷c', '(a+b)÷c', '(a−b)÷c'];

interface Sum { text: string; answer: number; first: string; firstValue: number; wrongOrder: number }

/** Year 5 pairs add or subtract with multiply or divide, with and without brackets. */
function build(rng: Rng, difficulty: Difficulty, form: Form = rng.pick(FORMS)): Sum {
  const big = difficulty === 'advanced';
  const c = big ? rng.int(12, 45) : rng.int(3, 12);
  const brackets = form.startsWith('(');
  const plus = form.includes('+');
  const times = form.includes('×');
  let a: number; let b: number;
  if (times && !brackets) {
    b = rng.int(big ? 120 : 15, big ? 2400 : 180);
    a = plus ? rng.int(100, big ? 90_000 : 5000) : b * c + rng.int(50, big ? 60_000 : 4000);
  } else if (times) {
    b = rng.int(20, big ? 3000 : 250);
    a = plus ? rng.int(20, big ? 6000 : 400) : b + rng.int(15, big ? 5000 : 300);
  } else if (!brackets) {
    const quotient = rng.int(big ? 60 : 12, big ? 3000 : 240);
    b = quotient * c;
    a = plus ? rng.int(100, big ? 80_000 : 4000) : quotient + rng.int(40, big ? 50_000 : 3000);
  } else {
    const quotient = rng.int(big ? 80 : 14, big ? 4000 : 260);
    const total = quotient * c;
    if (plus) { a = rng.int(Math.ceil(total / 4), total - 5); b = total - a; } else { b = rng.int(20, big ? 9000 : 500); a = total + b; }
  }
  const op1 = plus ? '+' : '−';
  const op2 = times ? '×' : '÷';
  const apply1 = (x: number, y: number) => plus ? x + y : x - y;
  const apply2 = (x: number, y: number) => times ? x * y : x / y;
  if (brackets) {
    const inner = apply1(a, b);
    return { text: `(${fmt(a)} ${op1} ${fmt(b)}) ${op2} ${fmt(c)}`, answer: apply2(inner, c), first: `${fmt(a)} ${op1} ${fmt(b)}`, firstValue: inner, wrongOrder: apply1(a, apply2(b, c)) };
  }
  const inner = apply2(b, c);
  return { text: `${fmt(a)} ${op1} ${fmt(b)} ${op2} ${fmt(c)}`, answer: apply1(a, inner), first: `${fmt(b)} ${op2} ${fmt(c)}`, firstValue: inner, wrongOrder: apply2(apply1(a, b), c) };
}

function calculate(rng: Rng, difficulty: Difficulty): Question {
  const sum = build(rng, difficulty);
  const brackets = sum.text.startsWith('(');
  return numericQ({
    id: `mo-calc-${sum.text.replace(/[ ,]/g, '')}`, topic: meta.id,
    prompt: bi(`${sum.text} = ?`, `${sum.text} = ?`),
    explain: bi(`${brackets ? 'Work out the brackets first' : 'Multiply or divide before you add or subtract'}: ${sum.first} = ${fmt(sum.firstValue)}. Then finish: ${fmt(sum.answer)}.`, `${brackets ? '先算括号里面的' : '先乘除，后加减'}：${sum.first} = ${fmt(sum.firstValue)}。再算完：${fmt(sum.answer)}。`),
  }, sum.answer);
}

function firstStep(rng: Rng, difficulty: Difficulty): Question {
  const sum = build(rng, difficulty);
  const parts = sum.text.replace(/[()]/g, '').split(' ');
  const other = sum.text.startsWith('(') ? `${parts[2]} ${parts[3]} ${parts[4]}` : `${parts[0]} ${parts[1]} ${parts[2]}`;
  return mcqQ({
    id: `mo-first-${sum.text.replace(/[ ,]/g, '')}`, topic: meta.id,
    prompt: bi(`Which part of ${sum.text} must be worked out first?`, `计算 ${sum.text} 时，应该先算哪一部分？`),
    explain: bi(`${sum.text.startsWith('(') ? 'Brackets come first' : 'Multiplication and division come before addition and subtraction'}, so start with ${sum.first}.`, `${sum.text.startsWith('(') ? '有括号，先算括号里面的' : '先乘除，后加减'}，所以先算 ${sum.first}。`),
  }, rng, sum.first, [other, `${parts[0]} ${parts[3]} ${parts[4]}`, `${parts[0]} ${parts[1]} ${parts[4]}`, `${parts[4]} ${parts[1]} ${parts[0]}`]);
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const big = difficulty === 'advanced';
  const kind = rng.int(0, 2);
  if (kind === 0) {
    const packs = big ? rng.int(14, 48) : rng.int(4, 12);
    const each = rng.int(12, big ? 240 : 48);
    const loose = rng.int(5, 90);
    const answer = packs * each + loose;
    return numericQ({
      id: `mo-story-packs-${packs}-${each}-${loose}`, topic: meta.id,
      prompt: bi(`${who.en} has ${packs} packs of stickers with ${each} in each pack, and ${loose} loose stickers. How many stickers are there altogether?`, `${who.zh}有 ${packs} 包贴纸，每包 ${each} 张，另有 ${loose} 张散装贴纸。一共有多少张贴纸？`),
      explain: bi(`${loose} + ${packs} × ${each}: multiply first, ${packs} × ${each} = ${fmt(packs * each)}, then add ${loose} to get ${fmt(answer)}.`, `${loose} + ${packs} × ${each}：先算乘法，${packs} × ${each} = ${fmt(packs * each)}，再加 ${loose}，得 ${fmt(answer)}。`),
    }, answer);
  }
  if (kind === 1) {
    const groups = big ? rng.int(12, 36) : rng.int(3, 9);
    const perGroup = rng.int(big ? 40 : 12, big ? 600 : 90);
    const girls = rng.int(Math.ceil(groups * perGroup / 3), groups * perGroup - groups);
    const boys = groups * perGroup - girls;
    return numericQ({
      id: `mo-story-groups-${boys}-${girls}-${groups}`, topic: meta.id,
      prompt: bi(`${fmt(boys)} boys and ${fmt(girls)} girls are put into ${groups} equal groups. How many pupils are in each group?`, `${fmt(boys)} 名男生和 ${fmt(girls)} 名女生平均分成 ${groups} 组。每组有多少名学生？`),
      explain: bi(`(${fmt(boys)} + ${fmt(girls)}) ÷ ${groups}: add first, ${fmt(boys + girls)}, then divide to get ${fmt(perGroup)}.`, `(${fmt(boys)} + ${fmt(girls)}) ÷ ${groups}：先算括号，${fmt(boys + girls)}，再除，得 ${fmt(perGroup)}。`),
    }, perGroup);
  }
  const trays = big ? rng.int(15, 60) : rng.int(4, 12);
  const each = rng.int(12, big ? 150 : 30);
  const start = trays * each + rng.int(20, big ? 4000 : 300);
  const answer = start - trays * each;
  return numericQ({
    id: `mo-story-eggs-${start}-${trays}-${each}`, topic: meta.id,
    prompt: bi(`A farm has ${fmt(start)} eggs. It packs ${trays} trays with ${each} eggs on each tray. How many eggs are not packed?`, `农场有 ${fmt(start)} 个鸡蛋，装了 ${trays} 盘，每盘 ${each} 个。还有多少个鸡蛋没有装盘？`),
    explain: bi(`${fmt(start)} − ${trays} × ${each}: multiply first, ${trays} × ${each} = ${fmt(trays * each)}, then subtract to get ${fmt(answer)}.`, `${fmt(start)} − ${trays} × ${each}：先算乘法，${trays} × ${each} = ${fmt(trays * each)}，再相减，得 ${fmt(answer)}。`),
  }, answer);
}

/** Spot the pupil who ignored the order of operations. */
function whoIsRight(rng: Rng): Question {
  let sum = build(rng, 'standard');
  for (let i = 0; i < 20 && (!Number.isInteger(sum.wrongOrder) || sum.wrongOrder < 0 || sum.wrongOrder === sum.answer); i++) sum = build(rng, 'standard');
  const errors = Number.isInteger(sum.wrongOrder) && sum.wrongOrder >= 0 ? [sum.wrongOrder] : [];
  return mcqQ({
    id: `mo-right-${sum.text.replace(/[ ,]/g, '')}`, topic: meta.id,
    prompt: bi(`Four pupils worked out ${sum.text}. Which answer is correct?`, `四名学生计算 ${sum.text}。哪一个答案正确？`),
    explain: bi(`Start with ${sum.first} = ${fmt(sum.firstValue)}. The correct answer is ${fmt(sum.answer)}. Working from left to right without the rule gives a wrong answer.`, `先算 ${sum.first} = ${fmt(sum.firstValue)}，正确答案是 ${fmt(sum.answer)}。不按运算顺序、从左到右算会得到错误答案。`),
  }, rng, fmt(sum.answer), wrongNumbers(rng, sum.answer, [...errors, sum.firstValue], fmt));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.15)) return whoIsRight(rng);
  return rng.pick([calculate, calculate, firstStep, story])(rng, difficulty);
}
