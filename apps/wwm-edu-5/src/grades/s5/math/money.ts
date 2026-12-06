import type { Rng } from '../../../engine/rng';
import type { Difficulty, GeneratorMeta, Question } from '../../../engine/types';
import { formatMoneySen, formatSenPlain } from '../../../engine/format';
import { bi, fmt, mcqQ, NAMES, numericQ } from './helpers';

export const meta: GeneratorMeta = { id: 'money', name: bi('Money and savings', '钱币与储蓄'), icon: 'wallet', term: 1 };

const rm = formatMoneySen;
const plain = formatSenPlain;
const ANSWER_HINT = bi(' Give the answer in RM.', ' 答案以 RM 为单位。');

/** An amount in sen. Standard amounts are whole ringgit or end in 50 sen; advanced ones use any multiple of 5 sen. */
function amount(rng: Rng, difficulty: Difficulty, minRM: number, maxRM: number): number {
  const ringgit = rng.int(minRM, maxRM) * 100;
  return ringgit + (difficulty === 'standard' ? rng.pick([0, 0, 50]) : rng.int(0, 19) * 5);
}

function addSubtract(rng: Rng, difficulty: Difficulty): Question {
  if (rng.chance(0.5)) {
    const parts = [0, 1, 2].map(() => amount(rng, difficulty, 500, difficulty === 'standard' ? 40_000 : 300_000));
    const total = parts.reduce((a, b) => a + b, 0);
    const text = parts.map(rm).join(' + ');
    return numericQ({
      id: `money-add-${parts.join('-')}`, topic: meta.id,
      prompt: bi(`${text} = ?${ANSWER_HINT.en}`, `${text} = ?${ANSWER_HINT.zh}`),
      explain: bi(`Line up the decimal points, add the sen, then the ringgit: ${rm(total)}.`, `小数点对齐，先加仙，再加令吉：${rm(total)}。`),
    }, plain(total));
  }
  const start = amount(rng, difficulty, 50_000, difficulty === 'standard' ? 200_000 : 1_000_000 - 1);
  const first = amount(rng, difficulty, 2000, Math.floor(start / 300));
  const second = amount(rng, difficulty, 500, Math.floor(start / 400));
  const left = start - first - second;
  const text = `${rm(start)} − ${rm(first)} − ${rm(second)}`;
  return numericQ({
    id: `money-sub-${start}-${first}-${second}`, topic: meta.id,
    prompt: bi(`${text} = ?${ANSWER_HINT.en}`, `${text} = ?${ANSWER_HINT.zh}`),
    explain: bi(`Subtract one amount at a time: ${rm(start)} − ${rm(first)} = ${rm(start - first)}, then − ${rm(second)} = ${rm(left)}.`, `一次减一个数额：${rm(start)} − ${rm(first)} = ${rm(start - first)}，再减 ${rm(second)}，得 ${rm(left)}。`),
  }, plain(left));
}

function multiplyDivide(rng: Rng, difficulty: Difficulty): Question {
  const by = rng.chance(0.2) ? rng.pick([100, 1000]) : difficulty === 'standard' ? rng.int(4, 24) : rng.int(15, 96);
  const each = amount(rng, difficulty, 3, Math.min(difficulty === 'standard' ? 900 : 9000, Math.floor(999_999 / by)));
  const total = each * by;
  if (rng.chance(0.5)) {
    return numericQ({
      id: `money-mul-${each}-${by}`, topic: meta.id,
      prompt: bi(`${rm(each)} × ${fmt(by)} = ?${ANSWER_HINT.en}`, `${rm(each)} × ${fmt(by)} = ?${ANSWER_HINT.zh}`),
      explain: bi(`Multiply as whole sen, then put back the decimal point: ${rm(each)} × ${fmt(by)} = ${rm(total)}.`, `先当作仙来乘，再点上小数点：${rm(each)} × ${fmt(by)} = ${rm(total)}。`),
    }, plain(total));
  }
  return numericQ({
    id: `money-div-${total}-${by}`, topic: meta.id,
    prompt: bi(`${rm(total)} ÷ ${fmt(by)} = ?${ANSWER_HINT.en}`, `${rm(total)} ÷ ${fmt(by)} = ?${ANSWER_HINT.zh}`),
    explain: bi(`Check by multiplying back: ${rm(each)} × ${fmt(by)} = ${rm(total)}, so the answer is ${rm(each)}.`, `用乘法验算：${rm(each)} × ${fmt(by)} = ${rm(total)}，所以答案是 ${rm(each)}。`),
  }, plain(each));
}

function mixed(rng: Rng, difficulty: Difficulty): Question {
  const who = rng.pick(NAMES);
  const count = difficulty === 'standard' ? rng.int(3, 9) : rng.int(12, 36);
  const price = amount(rng, difficulty, 8, difficulty === 'standard' ? 120 : 900);
  if (rng.chance(0.5)) {
    const paid = Math.ceil((count * price) / 10_000 + 1) * 10_000;
    const change = paid - count * price;
    return numericQ({
      id: `money-change-${count}-${price}-${paid}`, topic: meta.id,
      prompt: bi(`${who.en}'s club buys ${count} jerseys at ${rm(price)} each and pays ${rm(paid)}. How much change does the club get?${ANSWER_HINT.en}`, `${who.zh}的学会买了 ${count} 件球衣，每件 ${rm(price)}，付了 ${rm(paid)}。应找回多少钱？${ANSWER_HINT.zh}`),
      explain: bi(`${rm(paid)} − ${count} × ${rm(price)}: multiply first, ${count} × ${rm(price)} = ${rm(count * price)}, then subtract to get ${rm(change)}.`, `${rm(paid)} − ${count} × ${rm(price)}：先算乘法，${count} × ${rm(price)} = ${rm(count * price)}，再相减，得 ${rm(change)}。`),
    }, plain(change));
  }
  const share = amount(rng, difficulty, 40, difficulty === 'standard' ? 600 : 6000);
  const total = share * count;
  const first = Math.floor(total / 300) * 100 + 100;
  return numericQ({
    id: `money-share-${first}-${total - first}-${count}`, topic: meta.id,
    prompt: bi(`A charity run collects ${rm(first)} on Saturday and ${rm(total - first)} on Sunday. The money is shared equally among ${count} classes. How much does each class get?${ANSWER_HINT.en}`, `义跑活动星期六筹得 ${rm(first)}，星期日筹得 ${rm(total - first)}。这笔钱平均分给 ${count} 个班。每班得到多少钱？${ANSWER_HINT.zh}`),
    explain: bi(`(${rm(first)} + ${rm(total - first)}) ÷ ${count}: add first, ${rm(total)}, then divide to get ${rm(share)}.`, `(${rm(first)} + ${rm(total - first)}) ÷ ${count}：先算括号，${rm(total)}，再除，得 ${rm(share)}。`),
  }, plain(share));
}

const TERMS = {
  savings: 'Savings / 储蓄',
  investment: 'Investment / 投资',
  credit: 'Credit / 信贷',
  debt: 'Debt / 债务',
  simple: 'Simple interest / 单利',
  compound: 'Compound interest / 复利',
  dividend: 'Dividend / 股息',
};
const MEANINGS: { answer: keyof typeof TERMS; en: string; zh: string; why: [string, string] }[] = [
  { answer: 'savings', en: 'Money that is put aside and kept safe, for example in a bank account, to use later.', zh: '把钱存起来妥善保管（例如存进银行户口），留待以后使用。', why: ['Savings are kept safe for later and carry little risk.', '储蓄是把钱安全地存起来以后用，风险很低。'] },
  { answer: 'investment', en: 'Money used to buy something, such as unit trusts or shares, in the hope that its value will grow. The value can also fall.', zh: '用钱购买信托基金或股票等，希望它增值；但价值也可能下跌。', why: ['An investment aims to grow in value but can also lose value.', '投资希望增值，但也可能贬值。'] },
  { answer: 'credit', en: 'A facility that lets a person get goods now and pay for them later.', zh: '让人先取得货品、以后才付款的便利。', why: ['Buying now and paying later is credit, which is a form of borrowing.', '先买后付就是信贷，也是一种借贷。'] },
  { answer: 'debt', en: 'Money that a person owes and must pay back.', zh: '一个人所欠、必须偿还的钱。', why: ['Money that is owed is a debt.', '欠下的钱就是债务。'] },
  { answer: 'simple', en: 'Interest that is worked out on the original amount only, every year.', zh: '每年只按最初的本金计算的利息。', why: ['Simple interest uses only the original amount each time.', '单利每次只按本金计算。'] },
  { answer: 'compound', en: 'Interest that is worked out on the original amount together with the interest already earned.', zh: '把本金连同已经赚到的利息一起计算的利息。', why: ['Compound interest also earns interest on earlier interest, so it grows faster.', '复利连之前的利息也一起生息，所以增长较快。'] },
  { answer: 'dividend', en: 'A share of the profit that is paid to people who have invested money.', zh: '把盈利的一部分分给投资者的钱。', why: ['A dividend is a payout from profit to investors.', '股息是从盈利中分给投资者的钱。'] },
];
const SCENES: { answer: keyof typeof TERMS; en: string; zh: string; why: [string, string] }[] = [
  { answer: 'savings', en: 'puts RM20 into a school savings account every month for a new bicycle.', zh: '每个月把 RM20 存进学校储蓄户口，准备买新脚车。', why: ['Money put aside for later use is savings.', '把钱存起来以后用，是储蓄。'] },
  { answer: 'investment', en: "'s mother buys unit trusts and hopes they will be worth more in ten years.", zh: '的妈妈买了信托基金，希望十年后价值更高。', why: ['Buying something in the hope that its value grows is an investment.', '买下某样东西并希望它增值，是投资。'] },
  { answer: 'credit', en: "'s father takes a new refrigerator home today and pays for it over 12 months.", zh: '的爸爸今天把新冰箱带回家，分 12 个月付款。', why: ['Taking goods now and paying later is buying on credit.', '先取货、后付款，是用信贷购买。'] },
  { answer: 'debt', en: ' borrowed RM15 from a cousin and has not paid it back yet.', zh: '向表哥借了 RM15，还没有还。', why: ['Money still owed is a debt.', '还没还的钱是债务。'] },
];

function meaning(rng: Rng, difficulty: Difficulty): Question {
  const pickWrong = (answer: keyof typeof TERMS) => rng.shuffle((Object.keys(TERMS) as (keyof typeof TERMS)[]).filter((key) => key !== answer)).map((key) => TERMS[key]);
  if (difficulty === 'advanced' || rng.chance(0.4)) {
    const scene = rng.pick(SCENES);
    const who = rng.pick(NAMES);
    return mcqQ({
      id: `money-scene-${scene.answer}-${who.en.replace(' ', '')}`, topic: meta.id,
      prompt: bi(`${who.en}${scene.en} What is this an example of?`, `${who.zh}${scene.zh}这是哪一项的例子？`),
      explain: bi(scene.why[0], scene.why[1]),
    }, rng, TERMS[scene.answer], pickWrong(scene.answer));
  }
  const item = rng.pick(MEANINGS);
  return mcqQ({
    id: `money-meaning-${item.answer}`, topic: meta.id,
    prompt: bi(`Which word matches this meaning? ${item.en}`, `哪一个词语符合这个意思？${item.zh}`),
    explain: bi(item.why[0], item.why[1]),
  }, rng, TERMS[item.answer], pickWrong(item.answer));
}

function creditOrCash(rng: Rng, difficulty: Difficulty): Question {
  const months = rng.pick([6, 10, 12, 24]);
  const monthly = rng.int(difficulty === 'standard' ? 8 : 20, difficulty === 'standard' ? 40 : 70) * 500;
  const creditPrice = monthly * months;
  const extra = rng.int(2, 12) * (difficulty === 'standard' ? 1000 : 2500);
  const cash = creditPrice - extra;
  const item = rng.pick([bi('laptop', '手提电脑'), bi('washing machine', '洗衣机'), bi('sofa', '沙发'), bi('television', '电视机')]);
  return numericQ({
    id: `money-credit-${cash}-${monthly}-${months}`, topic: meta.id,
    prompt: bi(`A ${item.en} costs ${rm(cash)} in cash. On credit it costs ${rm(monthly)} a month for ${months} months. How much more does it cost on credit?${ANSWER_HINT.en}`, `一台${item.zh}现金价是 ${rm(cash)}。用信贷购买，每月付 ${rm(monthly)}，共付 ${months} 个月。用信贷购买要多付多少钱？${ANSWER_HINT.zh}`),
    explain: bi(`Credit price: ${rm(monthly)} × ${months} = ${rm(creditPrice)}. Difference: ${rm(creditPrice)} − ${rm(cash)} = ${rm(extra)}. The extra is the cost of borrowing.`, `信贷价：${rm(monthly)} × ${months} = ${rm(creditPrice)}。差额：${rm(creditPrice)} − ${rm(cash)} = ${rm(extra)}。多付的钱是借贷的代价。`),
  }, plain(extra));
}

function interest(rng: Rng, difficulty: Difficulty): Question {
  const principal = rng.int(2, 40) * (difficulty === 'standard' ? 100 : 500);
  const rate = rng.pick([2, 3, 4, 5]);
  const years = difficulty === 'standard' ? 1 : rng.int(2, 4);
  const yearly = principal * rate; // in sen: RM principal × rate% × 100 sen
  return numericQ({
    id: `money-interest-${principal}-${rate}-${years}`, topic: meta.id,
    prompt: bi(`A savings account pays simple interest of ${rate}% a year. How much interest does ${rm(principal * 100)} earn in ${years} ${years === 1 ? 'year' : 'years'}?${ANSWER_HINT.en}`, `一个储蓄户口每年付 ${rate}% 的单利。${rm(principal * 100)} 存 ${years} 年可得多少利息？${ANSWER_HINT.zh}`),
    explain: bi(`${rate}% of ${rm(principal * 100)} is ${rm(yearly)} a year. Simple interest is the same every year${years > 1 ? `, so ${years} years give ${rm(yearly)} × ${years} = ${rm(yearly * years)}` : ''}.`, `${rm(principal * 100)} 的 ${rate}% 是每年 ${rm(yearly)}。单利每年相同${years > 1 ? `，${years} 年共 ${rm(yearly)} × ${years} = ${rm(yearly * years)}` : ''}。`),
  }, plain(yearly * years));
}

export function generate(rng: Rng, difficulty: Difficulty): Question {
  return rng.pick([addSubtract, multiplyDivide, mixed, meaning, creditOrCash, interest])(rng, difficulty);
}
