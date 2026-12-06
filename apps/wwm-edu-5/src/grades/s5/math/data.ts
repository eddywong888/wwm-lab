import type { Rng } from '../../../engine/rng';
import type { Bilingual, Difficulty, GeneratorMeta, Question, QuestionVisual } from '../../../engine/types';
import { bi, fmt, mcqQ, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'data', name: bi('Pie charts and averages', '圆形图与平均数'), icon: 'chart', term: 2 };

const SURVEYS: { title: Bilingual; unit: Bilingual; items: Bilingual[] }[] = [
  { title: bi('Favourite fruit of pupils in 5A', '5A 班学生最喜欢的水果'), unit: bi('pupils', '名学生'), items: [bi('Mango', '芒果'), bi('Durian', '榴梿'), bi('Rambutan', '红毛丹'), bi('Papaya', '木瓜')] },
  { title: bi('How pupils in 5B travel to school', '5B 班学生上学的方式'), unit: bi('pupils', '名学生'), items: [bi('Bus', '巴士'), bi('Car', '汽车'), bi('Walk', '步行'), bi('Bicycle', '脚车')] },
  { title: bi('Books borrowed from the library in May', '五月份图书馆借出的书'), unit: bi('books', '本书'), items: [bi('Stories', '故事'), bi('Science', '科学'), bi('Comics', '漫画'), bi('History', '历史')] },
  { title: bi('Favourite sport of pupils in 5C', '5C 班学生最喜欢的运动'), unit: bi('pupils', '名学生'), items: [bi('Badminton', '羽毛球'), bi('Football', '足球'), bi('Swimming', '游泳'), bi('Netball', '篮网球')] },
];
const SPLITS = [[40, 30, 20, 10], [35, 25, 25, 15], [45, 25, 20, 10], [50, 20, 15, 15], [30, 30, 25, 15], [40, 35, 15, 10], [55, 20, 15, 10], [30, 25, 25, 20]];

function pie(rng: Rng, difficulty: Difficulty): Question {
  const survey = rng.pick(SURVEYS);
  const percents = rng.shuffle(rng.pick(SPLITS));
  const total = rng.int(2, difficulty === 'standard' ? 10 : 48) * 20;
  const index = rng.int(0, 3);
  const kind = rng.pick(difficulty === 'standard' ? ['count', 'most', 'missing'] : ['count', 'missing', 'difference', 'total']);
  const hidden = kind === 'missing' ? index : -1;
  const visual: QuestionVisual = { type: 'pie-chart', label: survey.title, categories: survey.items, percents, hidden };
  const base = { topic: meta.id, visual };
  const key = `${SURVEYS.indexOf(survey)}-${percents.join('.')}-${total}-${index}`;
  const item = survey.items[index];
  if (kind === 'most') {
    const max = Math.max(...percents);
    if (percents.filter((p) => p === max).length === 1) {
      const top = survey.items[percents.indexOf(max)];
      const label = (b: Bilingual) => `${b.en} / ${b.zh}`;
      return mcqQ({ ...base, id: `data-pie-most-${key}`,
        prompt: bi(`The pie chart shows: ${survey.title.en}. Which choice has the largest share?`, `圆形图显示：${survey.title.zh}。哪一项所占的比例最大？`),
        explain: bi(`The largest sector is ${top.en} with ${max}%.`, `最大的扇形是${top.zh}，占 ${max}%。`),
      }, rng, label(top), survey.items.filter((b) => b !== top).map(label));
    }
  }
  if (kind === 'missing') {
    const others = percents.filter((_, i) => i !== index);
    return numericQ({ ...base, id: `data-pie-missing-${key}`,
      prompt: bi(`The pie chart shows: ${survey.title.en}. The percentage for ${item.en} is not shown. What is it? Type the number only.`, `圆形图显示：${survey.title.zh}。${item.zh}的百分比没有标出。它是百分之几？只需输入数字。`),
      explain: bi(`A whole pie chart is 100%. 100 − ${others.join(' − ')} = ${percents[index]}%.`, `整个圆形图是 100%。100 − ${others.join(' − ')} = ${percents[index]}%。`),
    }, percents[index]);
  }
  if (kind === 'difference') {
    const other = (index + 1 + rng.int(0, 2)) % 4;
    const [hi, lo] = percents[index] >= percents[other] ? [index, other] : [other, index];
    if (percents[hi] !== percents[lo]) {
      const diff = (percents[hi] - percents[lo]) * total / 100;
      return numericQ({ ...base, id: `data-pie-diff-${key}-${other}`,
        prompt: bi(`The pie chart shows: ${survey.title.en}. There are ${fmt(total)} ${survey.unit.en} altogether. How many more are in ${survey.items[hi].en} than in ${survey.items[lo].en}?`, `圆形图显示：${survey.title.zh}。总共有 ${fmt(total)} ${survey.unit.zh}。${survey.items[hi].zh}比${survey.items[lo].zh}多多少？`),
        explain: bi(`The difference is ${percents[hi]}% − ${percents[lo]}% = ${percents[hi] - percents[lo]}%. ${percents[hi] - percents[lo]}% of ${fmt(total)} = ${fmt(diff)}.`, `相差 ${percents[hi]}% − ${percents[lo]}% = ${percents[hi] - percents[lo]}%。${fmt(total)} 的 ${percents[hi] - percents[lo]}% = ${fmt(diff)}。`),
      }, diff);
    }
  }
  const count = percents[index] * total / 100;
  if (kind === 'total') {
    return numericQ({ ...base, id: `data-pie-total-${key}`,
      prompt: bi(`The pie chart shows: ${survey.title.en}. ${fmt(count)} ${survey.unit.en} are in ${item.en}. How many ${survey.unit.en} are there altogether?`, `圆形图显示：${survey.title.zh}。${item.zh}有 ${fmt(count)} ${survey.unit.zh}。总共有多少${survey.unit.zh}？`),
      explain: bi(`${percents[index]}% of the total is ${fmt(count)}, so 1% is ${fmt(count)} ÷ ${percents[index]} = ${fmt(total / 100)}. 100% is ${fmt(total / 100)} × 100 = ${fmt(total)}.`, `总数的 ${percents[index]}% 是 ${fmt(count)}，所以 1% 是 ${fmt(count)} ÷ ${percents[index]} = ${fmt(total / 100)}。100% 是 ${fmt(total / 100)} × 100 = ${fmt(total)}。`),
    }, total);
  }
  return numericQ({ ...base, id: `data-pie-count-${key}`,
    prompt: bi(`The pie chart shows: ${survey.title.en}. There are ${fmt(total)} ${survey.unit.en} altogether. How many are in ${item.en}?`, `圆形图显示：${survey.title.zh}。总共有 ${fmt(total)} ${survey.unit.zh}。${item.zh}有多少？`),
    explain: bi(`${item.en} is ${percents[index]}%. ${percents[index]}/100 × ${fmt(total)} = ${fmt(count)}.`, `${item.zh}占 ${percents[index]}%。${percents[index]}/100 × ${fmt(total)} = ${fmt(count)}。`),
  }, count);
}

const DATA_SETS = [
  bi('The marks of some pupils in a spelling quiz', '几名学生在听写测验中的分数'),
  bi('The number of books some pupils read in a month', '几名学生一个月内读书的本数'),
  bi('The daily number of visitors to a reading corner', '阅读角每天的访客人数'),
  bi('The masses, in kg, of some parcels', '几个包裹的质量（公斤）'),
];

/** An odd number of values with a whole-number mean and exactly one mode. */
function values(rng: Rng, difficulty: Difficulty): number[] {
  const size = difficulty === 'standard' ? 5 : 7;
  const max = difficulty === 'standard' ? 20 : 60;
  for (;;) {
    const list = Array.from({ length: size - 1 }, () => rng.int(2, max));
    list.splice(rng.int(0, list.length), 0, list[0]); // repeat one value so there is a mode
    const sum = list.reduce((a, b) => a + b, 0);
    const counts = new Map<number, number>();
    for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
    const top = Math.max(...counts.values());
    if (sum % size === 0 && [...counts.values()].filter((c) => c === top).length === 1) return list;
  }
}

function average(rng: Rng, difficulty: Difficulty): Question {
  const list = values(rng, difficulty);
  const sorted = [...list].sort((a, b) => a - b);
  const sum = list.reduce((a, b) => a + b, 0);
  const counts = new Map<number, number>();
  for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
  const mode = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const context = rng.pick(DATA_SETS);
  const shown = list.join(', ');
  const measures = [
    { id: 'mode', name: bi('mode', '众数'), answer: mode, why: bi(`The mode is the value that appears most often: ${mode}.`, `众数是出现次数最多的数值：${mode}。`) },
    { id: 'median', name: bi('median', '中位数'), answer: sorted[(sorted.length - 1) / 2], why: bi(`In order: ${sorted.join(', ')}. The median is the middle value: ${sorted[(sorted.length - 1) / 2]}.`, `按顺序排列：${sorted.join('、')}。中位数是中间的数值：${sorted[(sorted.length - 1) / 2]}。`) },
    { id: 'mean', name: bi('mean', '平均数'), answer: sum / list.length, why: bi(`Add the values: ${sum}. Divide by how many there are: ${sum} ÷ ${list.length} = ${sum / list.length}.`, `把数值相加：${sum}。除以数值的个数：${sum} ÷ ${list.length} = ${sum / list.length}。`) },
    { id: 'range', name: bi('range', '全距'), answer: sorted[sorted.length - 1] - sorted[0], why: bi(`The range is the largest value minus the smallest: ${sorted[sorted.length - 1]} − ${sorted[0]} = ${sorted[sorted.length - 1] - sorted[0]}.`, `全距是最大值减最小值：${sorted[sorted.length - 1]} − ${sorted[0]} = ${sorted[sorted.length - 1] - sorted[0]}。`) },
  ];
  const measure = rng.pick(measures);
  return numericQ({
    id: `data-${measure.id}-${list.join('-')}`, topic: meta.id,
    prompt: bi(`${context.en}: ${shown}. What is the ${measure.name.en}?`, `${context.zh}：${shown}。${measure.name.zh}是多少？`),
    explain: measure.why,
  }, measure.answer);
}

function missingValue(rng: Rng): Question {
  const list = values(rng, 'standard');
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const hidden = list[list.length - 1];
  const known = list.slice(0, -1);
  return numericQ({
    id: `data-missing-${list.join('-')}`, topic: meta.id,
    prompt: bi(`The mean of five numbers is ${mean}. Four of the numbers are ${known.join(', ')}. What is the fifth number?`, `五个数的平均数是 ${mean}。其中四个数是 ${known.join('、')}。第五个数是多少？`),
    explain: bi(`The five numbers add up to ${mean} × 5 = ${mean * 5}. The four known numbers add up to ${mean * 5 - hidden}. ${mean * 5} − ${mean * 5 - hidden} = ${hidden}.`, `五个数的和是 ${mean} × 5 = ${mean * 5}。已知四个数的和是 ${mean * 5 - hidden}。${mean * 5} − ${mean * 5 - hidden} = ${hidden}。`),
  }, hidden);
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 'advanced' && rng.chance(0.15)) return missingValue(rng);
  return rng.chance(0.45) ? pie(rng, difficulty) : average(rng, difficulty);
}
