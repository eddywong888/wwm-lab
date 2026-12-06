import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { numberToWordsEN, numberToWordsZH } from '../../../engine/format';
import { bi, fmt, mcqQ, numericQ, wrongNumbers } from './helpers';

export const meta: GeneratorMeta = { id: 'whole-numbers', name: bi('Whole numbers', '整数'), icon: 'hash', term: 1 };

const PLACES = [
  { value: 1, en: 'ones', zh: '个位' },
  { value: 10, en: 'tens', zh: '十位' },
  { value: 100, en: 'hundreds', zh: '百位' },
  { value: 1000, en: 'thousands', zh: '千位' },
  { value: 10_000, en: 'ten thousands', zh: '万位' },
  { value: 100_000, en: 'hundred thousands', zh: '十万位' },
];
export const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
const isPrime = (n: number) => PRIMES.includes(n);

/** A six-digit number whose digits are all different and non-zero, so "the digit 7" is unambiguous. */
function distinctDigitNumber(rng: Rng, length: number): number {
  return Number(rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, length).join(''));
}

function digitValue(rng: Rng, difficulty: Difficulty): Question {
  const n = distinctDigitNumber(rng, 6);
  const place = rng.pick(difficulty === 'standard' ? PLACES.slice(2) : PLACES);
  const digit = Math.floor(n / place.value) % 10;
  if (rng.chance(0.5)) {
    return numericQ({
      id: `wn-value-${n}-${place.value}`, topic: meta.id,
      prompt: bi(`What is the value of the digit ${digit} in ${fmt(n)}?`, `${fmt(n)} 中，数字 ${digit} 的数值是多少？`),
      explain: bi(`${digit} is in the ${place.en} place, so its value is ${digit} × ${fmt(place.value)} = ${fmt(digit * place.value)}.`, `${digit} 在${place.zh}，数值是 ${digit} × ${fmt(place.value)} = ${fmt(digit * place.value)}。`),
    }, digit * place.value);
  }
  const label = (p: typeof place) => `${p.en} / ${p.zh}`;
  return mcqQ({
    id: `wn-place-${n}-${place.value}`, topic: meta.id,
    prompt: bi(`In ${fmt(n)}, which place is the digit ${digit} in?`, `${fmt(n)} 中，数字 ${digit} 在哪一个数位？`),
    explain: bi(`Count the places from the right: ones, tens, hundreds, thousands, ten thousands, hundred thousands. ${digit} is in the ${place.en} place.`, `从右边数起：个位、十位、百位、千位、万位、十万位。${digit} 在${place.zh}。`),
  }, rng, label(place), rng.shuffle(PLACES.filter((p) => p !== place)).map(label));
}

function words(rng: Rng, difficulty: Difficulty): Question {
  // A zero in the middle is where pupils slip, so advanced numbers always have one.
  let n = rng.int(100_001, 999_999);
  if (difficulty === 'advanced') n = n - (Math.floor(n / 1000) % 10) * 1000 - (Math.floor(n / 10) % 10) * 10;
  return numericQ({
    id: `wn-words-${n}`, topic: meta.id,
    prompt: bi(`Write in numerals: ${numberToWordsEN(n)}.`, `用数字写出：${numberToWordsZH(n)}。`),
    explain: bi(`${numberToWordsEN(n)} is ${fmt(n)}. Write a 0 in every place that has no value.`, `${numberToWordsZH(n)}写作 ${fmt(n)}。没有数值的数位要写 0。`),
  }, n);
}

function compare(rng: Rng, difficulty: Difficulty): Question {
  const base = rng.int(100_000, 989_999);
  const spread = difficulty === 'standard' ? 60_000 : 900;
  const set = new Set<number>();
  while (set.size < 4) set.add(Math.min(999_999, base + rng.int(0, spread)));
  const numbers = [...set];
  const largest = rng.chance(0.5);
  const answer = largest ? Math.max(...numbers) : Math.min(...numbers);
  return mcqQ({
    id: `wn-compare-${numbers.join('-')}-${largest ? 'max' : 'min'}`, topic: meta.id,
    prompt: bi(`Which number is the ${largest ? 'largest' : 'smallest'}?`, `哪一个数${largest ? '最大' : '最小'}？`),
    explain: bi(`Compare from the highest place value. The digits first differ where ${fmt(answer)} has the ${largest ? 'largest' : 'smallest'} digit.`, `从最高数位比起。在第一个不同的数位上，${fmt(answer)} 的数字${largest ? '最大' : '最小'}。`),
  }, rng, fmt(answer), numbers.filter((n) => n !== answer).map(fmt));
}

function order(rng: Rng, difficulty: Difficulty): Question {
  const base = rng.int(100_000, 950_000);
  const spread = difficulty === 'standard' ? 40_000 : 2000;
  const set = new Set<number>();
  while (set.size < 4) set.add(base + rng.int(0, spread));
  const numbers = [...set];
  const ascending = rng.chance(0.5);
  const sorted = [...numbers].sort((a, b) => ascending ? a - b : b - a);
  const show = (list: number[]) => list.map(fmt).join(' ; ');
  const swapped = (i: number, j: number) => { const copy = [...sorted]; [copy[i], copy[j]] = [copy[j], copy[i]]; return copy; };
  return mcqQ({
    id: `wn-compare-order-${numbers.join('-')}-${ascending ? 'asc' : 'desc'}`, topic: meta.id,
    prompt: bi(`Arrange in ${ascending ? 'ascending' : 'descending'} order: ${show(numbers)}`, `按${ascending ? '从小到大' : '从大到小'}的顺序排列：${show(numbers)}`),
    explain: bi(`${ascending ? 'Ascending means smallest first' : 'Descending means largest first'}: ${show(sorted)}.`, `${ascending ? '从小到大，最小的排最前' : '从大到小，最大的排最前'}：${show(sorted)}。`),
  }, rng, show(sorted), [show([...sorted].reverse()), show(swapped(1, 2)), show(swapped(0, 1)), show(swapped(2, 3))]);
}

function rounding(rng: Rng, difficulty: Difficulty): Question {
  const place = rng.pick(difficulty === 'standard' ? PLACES.slice(3) : PLACES.slice(1));
  const names: Record<number, [string, string]> = { 10: ['ten', '十'], 100: ['hundred', '百'], 1000: ['thousand', '千'], 10_000: ['ten thousand', '万'], 100_000: ['hundred thousand', '十万'] };
  const [en, zh] = names[place.value];
  let n = rng.int(place.value, 949_999);
  if (n % place.value === 0) n += rng.int(1, place.value - 1);
  const answer = Math.round(n / place.value) * place.value;
  const checkDigit = Math.floor(n / (place.value / 10)) % 10;
  return numericQ({
    id: `wn-round-${n}-${place.value}`, topic: meta.id,
    prompt: bi(`Round ${fmt(n)} to the nearest ${en}.`, `把 ${fmt(n)} 四舍五入到最接近的${zh}。`),
    explain: bi(`Look at the digit to the right of the ${place.en} place: ${checkDigit}. ${checkDigit >= 5 ? '5 or more, so round up' : 'Less than 5, so round down'} to ${fmt(answer)}.`, `看${place.zh}右边的数字：${checkDigit}。${checkDigit >= 5 ? '满 5，进一' : '不满 5，舍去'}，得 ${fmt(answer)}。`),
  }, answer);
}

function pattern(rng: Rng, difficulty: Difficulty): Question {
  const unit = rng.pick(difficulty === 'standard' ? [100, 1000, 10_000] : [10, 1000, 10_000, 100_000]);
  // Six terms in hundred-thousand steps must still end within 1,000,000.
  const step = unit === 100_000 ? unit : unit * rng.pick([1, 2, 5]);
  const ascending = rng.chance(0.5);
  const length = 6;
  const start = rng.int(1, Math.floor((999_999 - step * (length - 1)) / 10)) * 10 + rng.int(0, 9);
  const series = Array.from({ length }, (_, i) => ascending ? start + i * step : start + (length - 1 - i) * step);
  const blank = rng.int(1, length - 2);
  const shown = series.map((n, i) => i === blank ? '?' : fmt(n)).join(', ');
  return numericQ({
    id: `wn-pattern-${series[0]}-${step}-${blank}-${ascending ? 'up' : 'down'}`, topic: meta.id,
    prompt: bi(`Find the missing number in this pattern: ${shown}`, `找出数列中缺少的数：${shown}`),
    explain: bi(`Each number is ${fmt(step)} ${ascending ? 'more' : 'less'} than the one before it, so the missing number is ${fmt(series[blank])}.`, `每个数比前一个数${ascending ? '多' : '少'} ${fmt(step)}，所以缺少的数是 ${fmt(series[blank])}。`),
  }, series[blank]);
}

function prime(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.5)) {
    const low = rng.int(1, 8) * 10;
    const high = low + rng.pick([10, 20]);
    const inside = PRIMES.filter((p) => p > low && p < high);
    return numericQ({
      id: `wn-primecount-${low}-${high}`, topic: meta.id,
      prompt: bi(`How many prime numbers are there between ${low} and ${high}?`, `${low} 和 ${high} 之间有多少个质数？`),
      explain: bi(inside.length ? `The prime numbers between ${low} and ${high} are ${inside.join(', ')}. That is ${inside.length}.` : `Every number between ${low} and ${high} can be divided by 2, 3, 5 or 7, so there are 0.`, inside.length ? `${low} 和 ${high} 之间的质数是 ${inside.join('、')}，共 ${inside.length} 个。` : `${low} 和 ${high} 之间的每个数都能被 2、3、5 或 7 整除，所以是 0 个。`),
    }, inside.length);
  }
  const answer = rng.pick(PRIMES.filter((p) => p > (difficulty === 'standard' ? 2 : 40)));
  // Odd numbers that look prime are the telling wrong choices.
  const lookalikes = [9, 15, 21, 27, 33, 39, 49, 51, 57, 63, 69, 77, 81, 87, 91, 93, 99, 1].filter((n) => !isPrime(n));
  const factor = (n: number) => [3, 7, 11, 5].find((f) => n % f === 0) ?? 1;
  const wrong = rng.shuffle(lookalikes).slice(0, 3);
  return mcqQ({
    id: `wn-prime-${answer}-${wrong.join('-')}`, topic: meta.id,
    prompt: bi('Which of these is a prime number?', '下面哪一个是质数？'),
    explain: bi(`A prime number can be divided only by 1 and itself. ${answer} is prime. ${wrong.map((n) => n === 1 ? '1 is not a prime number' : `${n} = ${factor(n)} × ${n / factor(n)}`).join('; ')}.`, `质数只能被 1 和它本身整除。${answer} 是质数。${wrong.map((n) => n === 1 ? '1 不是质数' : `${n} = ${factor(n)} × ${n / factor(n)}`).join('；')}。`),
  }, rng, String(answer), wrong.map(String));
}

function whichRounds(rng: Rng): Question {
  const place = rng.pick([1000, 10_000, 100_000]);
  const target = rng.int(2, 8) * place * (place === 100_000 ? 1 : rng.pick([1, 10]));
  const answer = target + rng.pick([-1, 1]) * rng.int(1, place / 2 - 1);
  const wrong = [target + place / 2 + rng.int(0, place / 10), target - place / 2 - rng.int(1, place / 10), target + place - rng.int(1, place / 10)];
  const name = { 1000: ['thousand', '千'], 10_000: ['ten thousand', '万'], 100_000: ['hundred thousand', '十万'] }[place]!;
  return mcqQ({
    id: `wn-compare-rounds-${answer}-${place}`, topic: meta.id,
    prompt: bi(`Which number becomes ${fmt(target)} when rounded to the nearest ${name[0]}?`, `哪一个数四舍五入到最接近的${name[1]}后是 ${fmt(target)}？`),
    explain: bi(`Numbers from ${fmt(target - place / 2)} to ${fmt(target + place / 2 - 1)} round to ${fmt(target)}. Only ${fmt(answer)} is in that range.`, `从 ${fmt(target - place / 2)} 到 ${fmt(target + place / 2 - 1)} 的数都会进舍成 ${fmt(target)}，只有 ${fmt(answer)} 在这个范围内。`),
  }, rng, fmt(answer), wrongNumbers(rng, answer, wrong, fmt).slice(0, 3));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  const kinds = [digitValue, words, compare, order, rounding, pattern, prime];
  if (difficulty === 'advanced' && rng.chance(0.12)) return whichRounds(rng);
  return rng.pick(kinds)(rng, difficulty);
}
