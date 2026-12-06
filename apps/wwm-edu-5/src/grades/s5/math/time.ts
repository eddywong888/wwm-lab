import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { bi, fromThousandths, mcqQ, NAMES, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'time', name: bi('Time and duration', '时间与时刻'), icon: 'clock', term: 2 };

interface Unit { big: [string, string, string]; small: [string, string]; factor: number }
// [singular, plural, 中文] of the larger unit, [plural, 中文] of the smaller one.
const UNITS: Unit[] = [
  { big: ['hour', 'hours', '小时'], small: ['minutes', '分钟'], factor: 60 },
  { big: ['day', 'days', '天'], small: ['hours', '小时'], factor: 24 },
  { big: ['year', 'years', '年'], small: ['months', '个月'], factor: 12 },
  { big: ['decade', 'decades', '个年代（十年）'], small: ['years', '年'], factor: 10 },
  { big: ['century', 'centuries', '个世纪'], small: ['decades', '个年代（十年）'], factor: 10 },
  { big: ['century', 'centuries', '个世纪'], small: ['years', '年'], factor: 100 },
];

interface Amount { text: string; value: number }
/** A fraction or decimal of the larger unit that converts to a whole number of the smaller one. */
function amount(rng: Rng, unit: Unit, difficulty: Difficulty): Amount {
  const fractions: [number, number][] = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 3], [2, 3], [1, 6], [5, 6], [1, 10], [3, 10], [7, 10]];
  const fits = fractions.filter(([n, d]) => (unit.factor * n) % d === 0);
  const whole = difficulty === 'standard' ? 0 : rng.int(1, 4);
  if (rng.chance(0.5)) {
    const [n, d] = rng.pick(fits);
    return { text: whole ? `${whole} ${n}/${d}` : `${n}/${d}`, value: whole * unit.factor + unit.factor * n / d };
  }
  const tenths = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((t) => (unit.factor * t) % 10 === 0);
  const hundredths = [25, 75].filter((h) => (unit.factor * h) % 100 === 0);
  const decimalThousandths = rng.pick([...tenths.map((t) => t * 100), ...hundredths.map((h) => h * 10)]);
  return { text: fromThousandths(whole * 1000 + decimalThousandths), value: whole * unit.factor + unit.factor * decimalThousandths / 1000 };
}
const plural = (unit: Unit, a: Amount) => /^(1|1\/\d+|\d\/\d+|0\.\d+)$/.test(a.text) ? unit.big[0] : unit.big[1];

function convert(rng: Rng, difficulty: Difficulty): Question {
  const unit = rng.pick(UNITS);
  const a = amount(rng, unit, difficulty);
  return numericQ({
    id: `time-convert-${unit.big[0]}-${unit.small[0]}-${a.text.replace(/[ /.]/g, '_')}`, topic: meta.id,
    prompt: bi(`${a.text} ${plural(unit, a)} = ? ${unit.small[0]}`, `${a.text} ${unit.big[2]} = ? ${unit.small[1]}`),
    explain: bi(`1 ${unit.big[0]} = ${unit.factor} ${unit.small[0]}. ${a.text} × ${unit.factor} = ${a.value} ${unit.small[0]}.`, `1 ${unit.big[2]} = ${unit.factor} ${unit.small[1]}。${a.text} × ${unit.factor} = ${a.value} ${unit.small[1]}。`),
  }, a.value);
}

function addSubtract(rng: Rng, difficulty: Difficulty): Question {
  const unit = rng.pick(UNITS);
  const a = amount(rng, unit, 'advanced');
  const extra = rng.int(1, unit.factor - 1);
  const plus = difficulty === 'standard' || rng.chance(0.5);
  const answer = plus ? a.value + extra : a.value - extra;
  const sign = plus ? '+' : '−';
  return numericQ({
    id: `time-addsub-${unit.big[0]}-${unit.small[0]}-${a.text.replace(/[ /.]/g, '_')}-${extra}-${plus ? 'p' : 'm'}`, topic: meta.id,
    prompt: bi(`${a.text} ${plural(unit, a)} ${sign} ${extra} ${unit.small[0]} = ? ${unit.small[0]}`, `${a.text} ${unit.big[2]} ${sign} ${extra} ${unit.small[1]} = ? ${unit.small[1]}`),
    explain: bi(`Change to the smaller unit first: ${a.text} ${plural(unit, a)} = ${a.value} ${unit.small[0]}. Then ${a.value} ${sign} ${extra} = ${answer} ${unit.small[0]}.`, `先化成较小的单位：${a.text} ${unit.big[2]} = ${a.value} ${unit.small[1]}。${a.value} ${sign} ${extra} = ${answer} ${unit.small[1]}。`),
  }, answer);
}

const WEEKDAYS = [bi('Monday', '星期一'), bi('Tuesday', '星期二'), bi('Wednesday', '星期三'), bi('Thursday', '星期四'), bi('Friday', '星期五'), bi('Saturday', '星期六'), bi('Sunday', '星期日')];
const clock = (hour: number) => bi(`${hour % 12 === 0 ? 12 : hour % 12}:00 ${hour < 12 ? 'a.m.' : 'p.m.'}`, `${hour < 12 ? '上午' : hour === 12 ? '中午' : hour < 19 ? '下午' : '晚上'} ${hour % 12 === 0 ? 12 : hour % 12} 时`);

function daysAndHours(rng: Rng, difficulty: Difficulty): Question {
  const startDay = rng.int(0, 3);
  const days = rng.int(1, 3);
  const startHour = rng.int(6, 20);
  const hours = difficulty === 'standard' ? rng.int(1, 23 - startHour) : -rng.int(1, startHour - 5);
  // Advanced: the end time is earlier in the day than the start, so a day must be regrouped.
  const endHour = startHour + hours;
  const fullDays = hours >= 0 ? days : days - 1;
  const restHours = hours >= 0 ? hours : 24 + hours;
  const total = fullDays * 24 + restHours;
  const who = rng.pick(NAMES);
  return numericQ({
    id: `time-dayhours-${startDay}-${startHour}-${days}-${endHour}`, topic: meta.id,
    prompt: bi(`${who.en}'s scout camp starts at ${clock(startHour).en} on ${WEEKDAYS[startDay].en} and ends at ${clock(endHour).en} on ${WEEKDAYS[startDay + days].en}. How many hours does the camp last?`, `${who.zh}的童军营在${WEEKDAYS[startDay].zh}${clock(startHour).zh}开始，在${WEEKDAYS[startDay + days].zh}${clock(endHour).zh}结束。营期一共多少小时？`),
    explain: bi(`The camp lasts ${fullDays} ${fullDays === 1 ? 'day' : 'days'} ${restHours} ${restHours === 1 ? 'hour' : 'hours'}. ${fullDays} × 24 + ${restHours} = ${total} hours.`, `营期是 ${fullDays} 天 ${restHours} 小时。${fullDays} × 24 + ${restHours} = ${total} 小时。`),
  }, total);
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const isLeap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

function monthsAndDays(rng: Rng, difficulty: Difficulty): Question {
  const year = rng.pick(difficulty === 'standard' ? [2025, 2026, 2027] : [2024, 2028, 2025, 2027]);
  const startMonth = difficulty === 'standard' ? rng.int(2, 9) : rng.int(0, 1);
  const span = rng.int(1, 2);
  const startDate = rng.int(2, 27);
  const endDate = rng.int(2, 27);
  const lengths = MONTH_DAYS.map((days, month) => month === 1 && isLeap(year) ? 29 : days);
  // Both the first and the last day count, and the question says so: "from A to B" alone is read both ways.
  const firstMonthDays = lengths[startMonth] - startDate + 1;
  let total = firstMonthDays;
  for (let month = startMonth + 1; month < startMonth + span; month++) total += lengths[month];
  total += endDate;
  const between = Array.from({ length: span - 1 }, (_, i) => lengths[startMonth + 1 + i]);
  const sumText = [firstMonthDays, ...between, endDate].join(' + ');
  return numericQ({
    id: `time-monthdays-${year}-${startMonth}-${startDate}-${span}-${endDate}`, topic: meta.id,
    prompt: bi(`A science project runs every day from ${startDate} ${MONTHS[startMonth]} ${year} to ${endDate} ${MONTHS[startMonth + span]} ${year}, counting both of these dates. How many days does it run?`, `一项科学专题从 ${year} 年 ${startMonth + 1} 月 ${startDate} 日到 ${year} 年 ${startMonth + span + 1} 月 ${endDate} 日每天进行，首尾两天都算在内。一共进行了多少天？`),
    explain: bi(`${MONTHS[startMonth]} has ${lengths[startMonth]} days${startMonth === 1 ? (isLeap(year) ? ` because ${year} is a leap year` : ` because ${year} is not a leap year`) : ''}. From ${startDate} ${MONTHS[startMonth]} to the end of the month, counting that day, is ${lengths[startMonth]} − ${startDate} + 1 = ${firstMonthDays} days. Add month by month: ${sumText} = ${total}.`, `${startMonth + 1} 月有 ${lengths[startMonth]} 天${startMonth === 1 ? (isLeap(year) ? `（${year} 年是闰年）` : `（${year} 年不是闰年）`) : ''}。从 ${startDate} 日到月底（包括 ${startDate} 日）是 ${lengths[startMonth]} − ${startDate} + 1 = ${firstMonthDays} 天。逐月相加：${sumText} = ${total}。`),
  }, total);
}

function leapYear(rng: Rng): Question {
  const leap = rng.pick([2024, 2028, 2032, 2036, 2040]);
  const wrong = rng.shuffle([leap + 1, leap + 2, leap - 1, leap + 3, leap - 2, 2100]).slice(0, 3);
  return mcqQ({
    id: `time-leap-${leap}-${wrong.join('-')}`, topic: meta.id,
    prompt: bi('Which of these years is a leap year, with 29 days in February?', '下面哪一年是闰年（二月有 29 天）？'),
    explain: bi(`A leap year can be divided exactly by 4. ${leap} ÷ 4 = ${leap / 4}, so ${leap} is a leap year.${wrong.includes(2100) ? ' 2100 ends in 00 and cannot be divided by 400, so it is not.' : ''}`, `闰年的年份能被 4 整除。${leap} ÷ 4 = ${leap / 4}，所以 ${leap} 年是闰年。${wrong.includes(2100) ? '2100 是整百年，不能被 400 整除，所以不是闰年。' : ''}`),
  }, rng, String(leap), wrong.map(String));
}

function ymd(rng: Rng): Question {
  const who = rng.pick(NAMES);
  const y1 = rng.int(2, 6); const m1 = rng.int(1, 11); const d1 = rng.int(5, 25);
  const y2 = rng.int(1, 3); const m2 = rng.int(1, 11); const d2 = rng.int(5, 25);
  let days = d1 + d2; let months = m1 + m2; let years = y1 + y2;
  if (days >= 30) { days -= 30; months += 1; }
  if (months >= 12) { months -= 12; years += 1; }
  const text = (y: number, m: number, d: number) => bi(`${y} years ${m} months ${d} days`, `${y} 年 ${m} 个月 ${d} 天`);
  const answer = text(years, months, days);
  const raw = text(y1 + y2, m1 + m2, d1 + d2);
  return mcqQ({
    id: `time-ymd-${y1}-${m1}-${d1}-${y2}-${m2}-${d2}`, topic: meta.id,
    prompt: bi(`${who.en} lived in Ipoh for ${text(y1, m1, d1).en} and then in Kuching for ${text(y2, m2, d2).en}. How long is that altogether? Take 1 month as 30 days.`, `${who.zh}在怡保住了 ${text(y1, m1, d1).zh}，之后在古晋住了 ${text(y2, m2, d2).zh}。一共住了多久？以 1 个月 = 30 天计算。`),
    explain: bi(`Add each unit: ${raw.en}. Regroup 30 days as 1 month and 12 months as 1 year: ${answer.en}.`, `各单位分别相加：${raw.zh}。满 30 天进 1 个月，满 12 个月进 1 年：${answer.zh}。`),
  }, rng, `${answer.en} / ${answer.zh}`, [
    text(years, months + 1, days), text(years + 1, months, days), text(years, months, days + 1), text(years, Math.max(0, months - 1), days), text(Math.max(1, years - 1), months, days),
  ].map((item) => `${item.en} / ${item.zh}`));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (rng.chance(0.08)) return leapYear(rng);
  if (difficulty === 'advanced' && rng.chance(0.15)) return ymd(rng);
  return rng.pick([convert, convert, addSubtract, daysAndHours, monthsAndDays])(rng, difficulty);
}
