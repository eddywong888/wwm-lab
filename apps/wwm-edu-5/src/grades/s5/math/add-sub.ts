import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, NAMES, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'add-sub', name: bi('Addition and subtraction', '加法与减法'), icon: 'plus-minus', term: 1 };

/** `count` whole numbers that add up to no more than `limit`. */
function addends(rng: Rng, count: number, limit: number): number[] {
  const share = Math.floor(limit / count);
  return Array.from({ length: count }, () => rng.int(Math.floor(share / 12), share));
}

function addition(rng: Rng, difficulty: Difficulty): Question {
  const count = difficulty === 'standard' ? rng.int(2, 3) : rng.int(4, 5);
  const numbers = addends(rng, count, 1_000_000);
  const sum = numbers.reduce((a, b) => a + b, 0);
  const expression = numbers.map(fmt).join(' + ');
  return numericQ({
    id: `as-add-${numbers.join('-')}`, topic: meta.id,
    prompt: bi(`${expression} = ?`, `${expression} = ?`),
    explain: bi(`Line up the digits by place value and add from the ones. ${expression} = ${fmt(sum)}.`, `把相同数位对齐，从个位加起。${expression} = ${fmt(sum)}。`),
  }, sum);
}

function subtraction(rng: Rng, difficulty: Difficulty): Question {
  const start = rng.int(300_000, 1_000_000);
  const first = rng.int(20_000, Math.floor(start / 2));
  const second = difficulty === 'advanced' ? rng.int(5000, Math.floor((start - first) / 2)) : 0;
  const result = start - first - second;
  const expression = `${fmt(start)} − ${fmt(first)}${second ? ` − ${fmt(second)}` : ''}`;
  return numericQ({
    id: `as-sub-${start}-${first}-${second}`, topic: meta.id,
    prompt: bi(`${expression} = ?`, `${expression} = ?`),
    explain: bi(second ? `Subtract in order: ${fmt(start)} − ${fmt(first)} = ${fmt(start - first)}, then ${fmt(start - first)} − ${fmt(second)} = ${fmt(result)}.` : `Regroup where a digit is too small to subtract from. ${expression} = ${fmt(result)}.`, second ? `依次相减：${fmt(start)} − ${fmt(first)} = ${fmt(start - first)}，${fmt(start - first)} − ${fmt(second)} = ${fmt(result)}。` : `不够减时向前一位退位。${expression} = ${fmt(result)}。`),
  }, result);
}

function missing(rng: Rng): Question {
  const total = rng.int(400_000, 1_000_000);
  const known = rng.int(50_000, total - 50_000);
  return numericQ({
    id: `as-missing-${total}-${known}`, topic: meta.id,
    prompt: bi(`${fmt(known)} + ? = ${fmt(total)}. What is the missing number?`, `${fmt(known)} + ? = ${fmt(total)}。缺少的数是多少？`),
    explain: bi(`Subtract to undo the addition: ${fmt(total)} − ${fmt(known)} = ${fmt(total - known)}.`, `用减法倒推：${fmt(total)} − ${fmt(known)} = ${fmt(total - known)}。`),
  }, total - known);
}

function story(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const kind = rng.int(0, 2);
  if (kind === 0) {
    const days = addends(rng, 3, difficulty === 'standard' ? 300_000 : 900_000);
    const sum = days.reduce((a, b) => a + b, 0);
    return numericQ({
      id: `as-story-fair-${days.join('-')}`, topic: meta.id,
      prompt: bi(`A book fair had ${fmt(days[0])} visitors on Friday, ${fmt(days[1])} on Saturday and ${fmt(days[2])} on Sunday. How many visitors came altogether?`, `书展星期五有 ${fmt(days[0])} 名访客，星期六有 ${fmt(days[1])} 名，星期日有 ${fmt(days[2])} 名。三天一共有多少名访客？`),
      explain: bi(`Altogether means add: ${days.map(fmt).join(' + ')} = ${fmt(sum)}.`, `求一共，用加法：${days.map(fmt).join(' + ')} = ${fmt(sum)}。`),
    }, sum);
  }
  if (kind === 1) {
    const stock = rng.int(400_000, 900_000);
    const sold = rng.int(100_000, stock - 150_000);
    const damaged = rng.int(1000, 20_000);
    const left = stock - sold - damaged;
    return numericQ({
      id: `as-story-factory-${stock}-${sold}-${damaged}`, topic: meta.id,
      prompt: bi(`A factory made ${fmt(stock)} bottles. It sold ${fmt(sold)} and ${fmt(damaged)} were damaged. How many bottles are left?`, `一家工厂生产了 ${fmt(stock)} 个瓶子，卖出 ${fmt(sold)} 个，另有 ${fmt(damaged)} 个损坏。还剩多少个瓶子？`),
      explain: bi(`Take away both amounts: ${fmt(stock)} − ${fmt(sold)} − ${fmt(damaged)} = ${fmt(left)}.`, `把两个数量都减去：${fmt(stock)} − ${fmt(sold)} − ${fmt(damaged)} = ${fmt(left)}。`),
    }, left);
  }
  const target = rng.int(5, 9) * 100_000;
  const have = rng.int(120_000, target - 100_000);
  const more = rng.int(20_000, 90_000);
  return numericQ({
    id: `as-story-steps-${target}-${have}-${more}`, topic: meta.id,
    prompt: bi(`${who.en}'s school wants to walk ${fmt(target)} steps this term. The pupils walked ${fmt(have)} steps in the first month and ${fmt(more)} in the second. How many more steps do they need?`, `${who.zh}的学校本学期的目标是走 ${fmt(target)} 步。学生第一个月走了 ${fmt(have)} 步，第二个月走了 ${fmt(more)} 步。还差多少步？`),
    explain: bi(`Steps so far: ${fmt(have)} + ${fmt(more)} = ${fmt(have + more)}. Still needed: ${fmt(target)} − ${fmt(have + more)} = ${fmt(target - have - more)}.`, `已走：${fmt(have)} + ${fmt(more)} = ${fmt(have + more)}。还差：${fmt(target)} − ${fmt(have + more)} = ${fmt(target - have - more)}。`),
  }, target - have - more);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.15)) return missing(rng);
  return rng.pick([addition, subtraction, story])(rng, difficulty);
}
