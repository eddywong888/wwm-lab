import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fmt, gcd, mcqQ, NAMES, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'coordinates-ratio', name: bi('Coordinates and ratio', '坐标与比'), icon: 'map', term: 2 };

function distance(rng: Rng, difficulty: Difficulty): Question {
  const max = difficulty === 'standard' ? 10 : 20;
  const horizontal = rng.chance(0.5);
  const fixed = rng.int(1, max);
  const from = rng.int(0, max - 2);
  const to = rng.int(from + 1, max);
  const p = horizontal ? `(${from}, ${fixed})` : `(${fixed}, ${from})`;
  const q = horizontal ? `(${to}, ${fixed})` : `(${fixed}, ${to})`;
  const [first, second] = rng.chance(0.5) ? [p, q] : [q, p];
  return numericQ({
    id: `cr-distance-${first}-${second}`.replace(/[(), ]+/g, '_'), topic: meta.id,
    prompt: bi(`Point P is at ${first} and point Q is at ${second}. What is the ${horizontal ? 'horizontal' : 'vertical'} distance between them, in units?`, `P 点在 ${first}，Q 点在 ${second}。两点之间的${horizontal ? '横向' : '纵向'}距离是多少个单位？`),
    explain: bi(`The ${horizontal ? 'y' : 'x'}-coordinates are the same, so compare the ${horizontal ? 'x' : 'y'}-coordinates: ${to} − ${from} = ${to - from} units.`, `两点的 ${horizontal ? 'y' : 'x'} 坐标相同，比较 ${horizontal ? 'x' : 'y'} 坐标：${to} − ${from} = ${to - from} 个单位。`),
  }, to - from);
}

function route(rng: Rng): Question {
  const ax = rng.int(0, 8); const ay = rng.int(0, 8);
  const dx = rng.int(2, 10); const dy = rng.int(2, 10);
  const who = rng.pick(NAMES);
  return numericQ({
    id: `cr-route-${ax}-${ay}-${dx}-${dy}`, topic: meta.id,
    prompt: bi(`On a map grid, ${who.en}'s home is at (${ax}, ${ay}), the shop is at (${ax + dx}, ${ay}) and the school is at (${ax + dx}, ${ay + dy}). ${who.en} walks along the grid lines from home to the shop and then to school. How many units is the walk?`, `在方格地图上，${who.zh}的家在 (${ax}, ${ay})，商店在 (${ax + dx}, ${ay})，学校在 (${ax + dx}, ${ay + dy})。${who.zh}沿着格线从家走到商店，再走到学校。一共走了多少个单位？`),
    explain: bi(`Home to shop is horizontal: ${ax + dx} − ${ax} = ${dx}. Shop to school is vertical: ${ay + dy} − ${ay} = ${dy}. Total: ${dx} + ${dy} = ${dx + dy} units.`, `家到商店是横向：${ax + dx} − ${ax} = ${dx}。商店到学校是纵向：${ay + dy} − ${ay} = ${dy}。合计：${dx} + ${dy} = ${dx + dy} 个单位。`),
  }, dx + dy);
}

const GROUPS = [
  [bi('boys', '男生'), bi('girls', '女生'), bi('pupils', '学生'), bi('A choir has', '合唱团有')],
  [bi('red beads', '红珠子'), bi('blue beads', '蓝珠子'), bi('beads', '珠子'), bi('A bracelet has', '一条手链有')],
  [bi('mango trees', '芒果树'), bi('rambutan trees', '红毛丹树'), bi('trees', '果树'), bi('An orchard has', '果园里有')],
  [bi('story books', '故事书'), bi('science books', '科学书'), bi('books', '书'), bi('A shelf has', '书架上有')],
] as const;

/** Year 5 writes a ratio a : b as it stands; simplest form is Year 6, so the numbers share no common factor. */
function ratio(rng: Rng, difficulty: Difficulty): Question {
  const max = difficulty === 'standard' ? 12 : 40;
  let a = rng.int(2, max); let b = rng.int(2, max);
  while (a === b || gcd(a, b) !== 1 || gcd(a, a + b) !== 1 || gcd(b, a + b) !== 1) { a = rng.int(2, max); b = rng.int(2, max); }
  const [first, second, all, lead] = rng.pick(GROUPS);
  const total = a + b;
  const kinds = [
    { ask: bi(`the number of ${first.en} to the number of ${second.en}`, `${first.zh}与${second.zh}的数量`), answer: `${a} : ${b}`, why: bi('part to part', '部分与部分') },
    { ask: bi(`the number of ${second.en} to the number of ${first.en}`, `${second.zh}与${first.zh}的数量`), answer: `${b} : ${a}`, why: bi('part to part, in the order asked', '部分与部分，按题目的顺序') },
    { ask: bi(`the number of ${first.en} to the total number of ${all.en}`, `${first.zh}与全部${all.zh}的数量`), answer: `${a} : ${total}`, why: bi('part to whole', '部分与整体') },
    { ask: bi(`the total number of ${all.en} to the number of ${second.en}`, `全部${all.zh}与${second.zh}的数量`), answer: `${total} : ${b}`, why: bi('whole to part', '整体与部分') },
  ];
  const kind = rng.pick(difficulty === 'standard' ? kinds.slice(0, 3) : kinds);
  return mcqQ({
    id: `cr-ratio-${a}-${b}-${kinds.indexOf(kind)}`, topic: meta.id,
    prompt: bi(`${lead.en} ${a} ${first.en} and ${b} ${second.en}. What is the ratio of ${kind.ask.en}?`, `${lead.zh} ${a} 个${first.zh}和 ${b} 个${second.zh}。${kind.ask.zh}之比是多少？`),
    explain: bi(`This is a ${kind.why.en} ratio. The total is ${a} + ${b} = ${total}. Write the numbers in the order the question names them: ${kind.answer}.`, `这是${kind.why.zh}的比。总数是 ${a} + ${b} = ${total}。按题目提到的顺序写：${kind.answer}。`),
  }, rng, kind.answer, rng.shuffle([`${a} : ${b}`, `${b} : ${a}`, `${a} : ${total}`, `${b} : ${total}`, `${total} : ${a}`, `${total} : ${b}`]));
}

function proportion(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const base = rng.int(2, difficulty === 'standard' ? 6 : 12);
  const unit = rng.int(2, difficulty === 'standard' ? 9 : 45);
  let wanted = rng.int(base + 1, difficulty === 'standard' ? 15 : 60);
  if (difficulty === 'standard' && wanted % base !== 0 && rng.chance(0.5)) wanted = base * rng.int(2, 5);
  const kind = rng.int(0, 2);
  const scenes = [
    bi(`${base} identical notebooks cost RM${base * unit}. How much do ${wanted} of these notebooks cost, in RM?`, `${base} 本相同的笔记本卖 RM${base * unit}。${wanted} 本这样的笔记本要多少令吉？`),
    bi(`A machine fills ${fmt(base * unit)} bottles in ${base} minutes at a steady rate. How many bottles does it fill in ${wanted} minutes?`, `一台机器以固定速度在 ${base} 分钟内装满 ${fmt(base * unit)} 个瓶子。${wanted} 分钟可以装满多少个瓶子？`),
    bi(`${who.en} uses ${base * unit} g of flour to make ${base} pancakes. How many grams of flour are needed for ${wanted} pancakes?`, `${who.zh}用 ${base * unit} 克面粉做 ${base} 个煎饼。做 ${wanted} 个煎饼需要多少克面粉？`),
  ];
  return numericQ({
    id: `cr-proportion-${kind}-${base}-${unit}-${wanted}`, topic: meta.id,
    prompt: scenes[kind],
    explain: bi(`Find the amount for 1 first: ${fmt(base * unit)} ÷ ${base} = ${unit}. Then ${unit} × ${wanted} = ${fmt(unit * wanted)}.`, `先求 1 份：${fmt(base * unit)} ÷ ${base} = ${unit}。再算 ${unit} × ${wanted} = ${fmt(unit * wanted)}。`),
  }, unit * wanted);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.2)) return route(rng);
  return rng.pick([distance, ratio, proportion])(rng, difficulty);
}
