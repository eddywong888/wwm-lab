/**
 * The quiz race: each stretch asks a question and hangs its answers in lanes one above the other.
 * Fly through the right one to score. The questions are English (grammar, spelling, plurals,
 * opposites) or maths (sums worked out here rather than written down).
 *
 * The first topic follows the owner's in / on / at chart; phrases that can take more than one of
 * the three in everyday English ("on the table" and "at the table") are left out so every
 * question has one right answer.
 */
import { seeded } from './rng.ts'

export const SUBJECTS = ['English', 'Maths'] as const

/** One question as it is written down: the text with ___ for the blank, the right answer, and the wrong ones. */
export interface Item {
  text: string
  answer: string
  wrong: string[]
  /** How the finished sentence is read aloud, where the written one would not read well (sums). */
  spoken?: string
}

export interface Topic {
  name: string
  /** An index into SUBJECTS. */
  subject: number
  /** One line for the lobby. */
  blurb: string
  /** Answers every question in the topic chooses from, when they are always the same. */
  options?: string[]
  /** Each question: the text with ___ for the blank, the right answer, and wrong answers when the topic has no fixed options. */
  items: [text: string, answer: string, ...wrong: string[]][]
  /** Questions worked out rather than written down (sums), one list for each level, with a line about each. */
  levels?: Item[][]
  about?: string[]
}

const fixed = (answer: string, texts: string[]): [string, string][] => texts.map((t) => [t, answer])

/** The same sum can come up twice by chance; keep one of each. */
const once = (list: Item[]): Item[] => list.filter((q, i) => list.findIndex((o) => o.text === q.text) === i)
const between = (rand: () => number, lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1))
/** A number of tenths that is not a whole number, so it really has a decimal place. */
const tenth = (v: number): number => (v % 10 === 0 ? v + 1 : v)
const dp = (v: number): string => (v / 10).toFixed(1)
/** The usual slips in adding and taking away: ten out, or one out. */
const tenOrOne = (rand: () => number): number[] => (rand() < 0.5 ? [10, -1] : [-10, 1])

/** The times tables a beginner starts with. */
const EASY_TABLES = [2, 3, 4, 5, 10]

export const TOPICS: Topic[] = [
  {
    name: 'In, on, at',
    subject: 0,
    blurb: 'Times, places, transport and set phrases.',
    options: ['in', 'on', 'at'],
    items: [
      ...fixed('in', [
        '___ January', '___ spring', '___ the morning', '___ the evening', '___ December', '___ 2026', '___ the 1990s',
        '___ Japan', '___ the kitchen', '___ a car', '___ a taxi', '___ a van',
        '___ a book', '___ an email', '___ a photo', '___ the newspaper',
        '___ trouble', '___ a hurry', '___ danger', '___ love',
      ]),
      ...fixed('on', [
        '___ Monday', '___ April 5th', '___ Friday night', '___ my birthday', '___ Christmas Day',
        'a picture ___ the wall', 'a stain ___ the floor', '___ page 10',
        '___ a bus', '___ a train', '___ a bicycle', '___ foot',
        '___ TV', '___ the phone', '___ social media', '___ the radio', '___ the Internet',
        '___ duty', '___ leave', '___ hold', '___ fire',
      ]),
      ...fixed('at', [
        '___ 5:00 PM', '___ noon', '___ night', '___ midnight', '___ sunrise', '___ lunchtime', 'busy ___ the moment',
        '___ the entrance', '___ the bus stop', '___ home', '___ work', '___ the top of the page',
        '___ the departure gate', '___ the front desk',
        '___ this email address', '___ a press conference',
        '___ risk', '___ ease', '___ a loss',
      ]),
    ],
  },
  {
    name: 'A or an',
    subject: 0,
    blurb: 'It goes by the sound that follows, not the letter.',
    options: ['a', 'an'],
    items: [
      ...fixed('a', [
        '___ book', '___ cat', '___ house', '___ university', '___ uniform', '___ unicorn', '___ European country', '___ one-way street',
        '___ year', '___ useful tool', '___ hotel', '___ banana', '___ teacher', '___ yellow bird', '___ window', '___ euro', '___ big egg', '___ used car',
      ]),
      ...fixed('an', [
        '___ apple', '___ umbrella', '___ hour', '___ honest man', '___ egg', '___ orange', '___ elephant', '___ igloo', '___ owl',
        '___ X-ray', '___ MP3 player', '___ ice cream', '___ onion', '___ heir', '___ uncle', '___ old house', '___ honour', '___ island',
      ]),
    ],
  },
  {
    name: 'Is, am, are',
    subject: 0,
    blurb: 'Match the verb to who or what the sentence is about.',
    options: ['is', 'am', 'are'],
    items: [
      ...fixed('am', ['I ___ happy.', 'I ___ ten years old.', 'I ___ at home.', 'I ___ a student.', 'I ___ ready.', 'I ___ not tired.']),
      ...fixed('is', [
        'She ___ a doctor.', 'It ___ cold today.', 'My brother ___ tall.', 'This ___ my bag.', 'The news ___ good.', 'Mathematics ___ fun.',
        'Everyone ___ here.', 'My hair ___ wet.', 'Nobody ___ home.', 'The dog ___ asleep.', 'He ___ my friend.', 'The water ___ warm.',
      ]),
      ...fixed('are', [
        'They ___ late.', 'We ___ friends.', 'You ___ right.', 'The cats ___ asleep.', 'The children ___ outside.', 'These ___ my shoes.',
        'People ___ kind.', 'Tom and I ___ neighbours.', 'The scissors ___ sharp.', 'My parents ___ at work.', 'Those birds ___ noisy.', 'The shops ___ open.',
      ]),
    ],
  },
  {
    name: 'Much or many',
    subject: 0,
    blurb: 'Many for things you can count, much for things you cannot.',
    options: ['much', 'many'],
    items: [
      ...fixed('much', [
        'how ___ water', 'how ___ money', 'how ___ time', 'how ___ rice', 'how ___ sugar', 'how ___ homework', 'how ___ traffic', 'how ___ information',
        'how ___ milk', 'how ___ bread', 'how ___ furniture', 'how ___ luggage', 'how ___ advice', 'how ___ rain', 'how ___ noise',
      ]),
      ...fixed('many', [
        'how ___ books', 'how ___ people', 'how ___ friends', 'how ___ cars', 'how ___ apples', 'how ___ questions', 'how ___ children', 'how ___ chairs',
        'how ___ songs', 'how ___ days', 'how ___ eggs', 'how ___ birds', 'how ___ pages', 'how ___ teeth', 'how ___ countries',
      ]),
    ],
  },
  {
    name: 'Do or does',
    subject: 0,
    blurb: 'Does for he, she, it and one thing; do for the rest.',
    options: ['Do', 'Does'],
    items: [
      ...fixed('Do', [
        '___ they play football?', '___ you live here?', '___ we need milk?', '___ the birds sing?', '___ I look tired?', '___ your friends know?',
        '___ cats like fish?', '___ the children walk to school?', '___ Mei and Ali study here?', '___ your parents cook?', '___ these shoes fit?', '___ you and Sam agree?',
      ]),
      ...fixed('Does', [
        '___ she like tea?', '___ he know?', '___ it work?', '___ your mother cook?', '___ the shop open early?', '___ this bus go to town?',
        '___ Tom play chess?', '___ anyone want cake?', '___ the train stop here?', '___ your sister sing?', '___ the dog bite?', '___ it rain a lot here?',
      ]),
    ],
  },
  {
    name: 'Past tense',
    subject: 0,
    blurb: 'Verbs that do not simply add -ed.',
    items: [
      ['Yesterday I ___ to school. (go)', 'went', 'goed', 'gone'],
      ['She ___ an apple. (eat)', 'ate', 'eated', 'eaten'],
      ['We ___ a rainbow. (see)', 'saw', 'seed', 'seen'],
      ['He ___ a new bag. (buy)', 'bought', 'buyed', 'buying'],
      ['The dog ___ away. (run)', 'ran', 'runned', 'running'],
      ['I ___ the bus. (take)', 'took', 'taked', 'taken'],
      ['They ___ home late. (come)', 'came', 'comed', 'coming'],
      ['She ___ a letter. (write)', 'wrote', 'writed', 'written'],
      ['He ___ some water. (drink)', 'drank', 'drinked', 'drunk'],
      ['I ___ her a gift. (give)', 'gave', 'gived', 'given'],
      ['We ___ a cake. (make)', 'made', 'maked', 'making'],
      ['They ___ in the sea. (swim)', 'swam', 'swimmed', 'swum'],
      ['The bird ___ away. (fly)', 'flew', 'flied', 'flown'],
      ['She ___ us a song. (sing)', 'sang', 'singed', 'sung'],
      ['He ___ the ball. (catch)', 'caught', 'catched', 'catching'],
      ['I ___ my lunch. (bring)', 'brought', 'bringed', 'brang'],
      ['We ___ it was funny. (think)', 'thought', 'thinked', 'thunk'],
      ['The baby ___ all night. (sleep)', 'slept', 'sleeped', 'sleeping'],
      ['I ___ my keys. (find)', 'found', 'finded', 'founded'],
      ['She ___ me the way. (tell)', 'told', 'telled', 'telling'],
      ['He ___ his leg. (break)', 'broke', 'breaked', 'broken'],
      ['We ___ the answer. (know)', 'knew', 'knowed', 'known'],
      ['They ___ a house. (build)', 'built', 'builded', 'building'],
      ['I ___ the door. (shut)', 'shut', 'shutted', 'shutting'],
    ],
  },
  {
    name: 'Spelling',
    subject: 0,
    blurb: 'Three spellings, one of them right.',
    items: [
      ['Which is spelled right?', 'because', 'becuase', 'becouse'],
      ['Which is spelled right?', 'friend', 'freind', 'frend'],
      ['Which is spelled right?', 'beautiful', 'beutiful', 'beautifull'],
      ['Which is spelled right?', 'different', 'diffrent', 'diferent'],
      ['Which is spelled right?', 'tomorrow', 'tommorow', 'tomorow'],
      ['Which is spelled right?', 'believe', 'beleive', 'belive'],
      ['Which is spelled right?', 'receive', 'recieve', 'receeve'],
      ['Which is spelled right?', 'which', 'wich', 'whitch'],
      ['Which is spelled right?', 'until', 'untill', 'untell'],
      ['Which is spelled right?', 'said', 'sed', 'sayed'],
      ['Which is spelled right?', 'people', 'peple', 'poeple'],
      ['Which is spelled right?', 'school', 'scool', 'shcool'],
      ['Which is spelled right?', 'again', 'agen', 'agian'],
      ['Which is spelled right?', 'enough', 'enuff', 'enouf'],
      ['Which is spelled right?', 'answer', 'anser', 'answere'],
      ['Which is spelled right?', 'library', 'libary', 'librery'],
      ['Which is spelled right?', 'February', 'Febuary', 'Februery'],
      ['Which is spelled right?', 'Wednesday', 'Wensday', 'Wednsday'],
      ['Which is spelled right?', 'together', 'togather', 'togethar'],
      ['Which is spelled right?', 'favourite', 'favorit', 'faverite'],
      ['Which is spelled right?', 'surprise', 'suprise', 'surprize'],
      ['Which is spelled right?', 'separate', 'seperate', 'separete'],
      ['Which is spelled right?', 'necessary', 'neccessary', 'necesary'],
      ['Which is spelled right?', 'weird', 'wierd', 'weerd'],
      ['Which is spelled right?', 'really', 'realy', 'reely'],
      ['Which is spelled right?', 'beginning', 'begining', 'beggining'],
      ['Which is spelled right?', 'knife', 'nife', 'knif'],
      ['Which is spelled right?', 'write', 'rite', 'wright'],
      ['Which is spelled right?', 'eight', 'eigth', 'aight'],
      ['Which is spelled right?', 'animal', 'aminal', 'animel'],
      ['Which is spelled right?', 'breakfast', 'brekfast', 'breakfirst'],
      ['Which is spelled right?', 'vegetable', 'vegtable', 'vegetabel'],
      ['Which is spelled right?', 'restaurant', 'restarant', 'resturant'],
      ['Which is spelled right?', 'interesting', 'intresting', 'interisting'],
      ['Which is spelled right?', 'height', 'hight', 'heigth'],
          ],
  },
  {
    name: 'Plurals',
    subject: 0,
    blurb: 'More than one: some add -s, some change, some stay the same.',
    items: [
      ['one child, two ___', 'children', 'childs', 'childrens'],
      ['one foot, two ___', 'feet', 'foots', 'feets'],
      ['one tooth, two ___', 'teeth', 'tooths', 'teeths'],
      ['one mouse, two ___', 'mice', 'mouses', 'mices'],
      ['one man, two ___', 'men', 'mans', 'mens'],
      ['one woman, two ___', 'women', 'womans', 'womens'],
      ['one goose, two ___', 'geese', 'gooses', 'geeses'],
      ['one sheep, two ___', 'sheep', 'sheeps', 'sheepes'],
      ['one deer, two ___', 'deer', 'deers', 'deeres'],
      ['one box, two ___', 'boxes', 'boxs', 'boxies'],
      ['one bus, two ___', 'buses', 'buss', 'busies'],
      ['one dish, two ___', 'dishes', 'dishs', 'dishies'],
      ['one watch, two ___', 'watches', 'watchs', 'watchies'],
      ['one baby, two ___', 'babies', 'babys', 'babyes'],
      ['one city, two ___', 'cities', 'citys', 'cityes'],
      ['one story, two ___', 'stories', 'storys', 'storyes'],
      ['one lady, two ___', 'ladies', 'ladys', 'ladyes'],
      ['one boy, two ___', 'boys', 'boies', 'boyes'],
      ['one day, two ___', 'days', 'daies', 'dayes'],
      ['one key, two ___', 'keys', 'keies', 'keyes'],
      ['one leaf, two ___', 'leaves', 'leafs', 'leafes'],
      ['one knife, two ___', 'knives', 'knifes', 'knifs'],
      ['one wolf, two ___', 'wolves', 'wolfs', 'wolfes'],
      ['one shelf, two ___', 'shelves', 'shelfs', 'shelfes'],
      ['one tomato, two ___', 'tomatoes', 'tomatos', 'tomatose'],
      ['one potato, two ___', 'potatoes', 'potatos', 'potatose'],
      ['one bird, two ___', 'birds', 'birdes', 'birdies'],
      ['one glass, two ___', 'glasses', 'glasss', 'glassies'],
      ['one fox, two ___', 'foxes', 'foxs', 'foxen'],
      ['one person, two ___', 'people', 'persones', 'peoples'],
    ],
  },
  {
    name: 'Opposites',
    subject: 0,
    blurb: 'The word that means the other way round.',
    items: [
      ['The opposite of hot is ___', 'cold', 'warm', 'wet'],
      ['The opposite of big is ___', 'small', 'tall', 'wide'],
      ['The opposite of fast is ___', 'slow', 'quick', 'late'],
      ['The opposite of early is ___', 'late', 'soon', 'slow'],
      ['The opposite of happy is ___', 'sad', 'glad', 'shy'],
      ['The opposite of full is ___', 'empty', 'heavy', 'open'],
      ['The opposite of open is ___', 'closed', 'empty', 'broken'],
      ['The opposite of heavy is ___', 'light', 'thin', 'soft'],
      ['The opposite of hard is ___', 'soft', 'smooth', 'weak'],
      ['The opposite of wet is ___', 'dry', 'cold', 'clean'],
      ['The opposite of clean is ___', 'dirty', 'dry', 'old'],
      ['The opposite of old is ___', 'new', 'small', 'weak'],
      ['The opposite of strong is ___', 'weak', 'thin', 'soft'],
      ['The opposite of thick is ___', 'thin', 'short', 'light'],
      ['The opposite of tall is ___', 'short', 'thin', 'wide'],
      ['The opposite of up is ___', 'down', 'under', 'out'],
      ['The opposite of in is ___', 'out', 'off', 'down'],
      ['The opposite of day is ___', 'night', 'evening', 'dark'],
      ['The opposite of buy is ___', 'sell', 'pay', 'give'],
      ['The opposite of give is ___', 'take', 'send', 'show'],
      ['The opposite of push is ___', 'pull', 'lift', 'press'],
      ['The opposite of start is ___', 'finish', 'begin', 'wait'],
      ['The opposite of remember is ___', 'forget', 'learn', 'think'],
      ['The opposite of win is ___', 'lose', 'draw', 'play'],
      ['The opposite of always is ___', 'never', 'often', 'sometimes'],
      ['The opposite of noisy is ___', 'quiet', 'slow', 'tidy'],
      ['The opposite of rich is ___', 'poor', 'cheap', 'small'],
      ['The opposite of cheap is ___', 'expensive', 'poor', 'rich'],
      ['The opposite of near is ___', 'far', 'next', 'long'],
      ['The opposite of true is ___', 'false', 'last', 'bad'],
    ],
  },
  { name: 'Addition', subject: 1, blurb: '', items: [], levels: [addition(0), addition(1), addition(2)], about: ['One-digit numbers, such as 7 + 8.', 'Two-digit numbers, such as 47 + 35.', 'Decimals, such as 12.4 + 3.8.'] },
  { name: 'Subtraction', subject: 1, blurb: '', items: [], levels: [subtraction(0), subtraction(1), subtraction(2)], about: ['Within 20, such as 15 − 7.', 'Two-digit numbers, such as 82 − 37.', 'Decimals, such as 12.4 − 3.8.'] },
  { name: 'Multiplication', subject: 1, blurb: '', items: [], levels: [times(0), times(1), times(2)], about: ['The 2, 3, 4, 5 and 10 times tables.', 'Every times table up to 12 × 12.', 'Two digits by one digit, such as 34 × 6.'] },
  { name: 'Division', subject: 1, blurb: '', items: [], levels: [division(0), division(1), division(2)], about: ['Dividing by 2, 3, 4, 5 and 10.', 'From every times table up to 12.', 'Bigger numbers by one digit, such as 96 ÷ 4.'] },
]

/**
 * A sum with its three answers: the right one and two near misses, none below zero and no two
 * alike. With `tenths` the numbers are counted in tenths and written with one decimal place.
 */
function sum(text: string, spoken: string, right: number, slips: number[], tenths = false): Item {
  const show = (v: number) => (tenths ? (v / 10).toFixed(1) : String(v))
  // The slips come one above and one below, which would always leave the right answer in the
  // middle. So a third of the sums put both above it and a third both below, fixed by the sum itself.
  let side = 0
  for (const ch of text) side = (side * 31 + ch.charCodeAt(0)) >>> 0
  side = Math.floor(seeded(side)() * 3)
  if (side > 0 && slips.length === 2) {
    const a = Math.abs(slips[0])
    const b = Math.abs(slips[1]) === a ? a * 2 : Math.abs(slips[1])
    slips = side === 1 ? [a, b] : [-a, -b]
  }
  const wrong: string[] = []
  for (const d of [...slips, 1, -1, 2, -2, 10]) {
    const v = right + d
    if (v >= 0 && v !== right && !wrong.includes(show(v))) wrong.push(show(v))
    if (wrong.length === 2) break
  }
  return { text: `${text} = ___`, answer: show(right), wrong, spoken: `${spoken} is ${show(right)}` }
}

function addition(level: number): Item[] {
  const out: Item[] = []
  const rand = seeded(0xadd0 + level)
  if (level === 0) {
    for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) out.push(sum(`${a} + ${b}`, `${a} plus ${b}`, a + b, (a + b) % 2 ? [1, -2] : [-1, 2]))
    return out
  }
  for (let i = 0; i < 90; i++) {
    if (level === 1) {
      const a = between(rand, 11, 89)
      const b = between(rand, 11, 89)
      out.push(sum(`${a} + ${b}`, `${a} plus ${b}`, a + b, tenOrOne(rand)))
    } else {
      // In tenths: 1.1 to 19.9. A slip is a whole one out, or a tenth.
      const a = tenth(between(rand, 11, 199))
      const b = tenth(between(rand, 11, 99))
      out.push(sum(`${dp(a)} + ${dp(b)}`, `${dp(a)} plus ${dp(b)}`, a + b, tenOrOne(rand), true))
    }
  }
  return once(out)
}

function subtraction(level: number): Item[] {
  const out: Item[] = []
  const rand = seeded(0x5b70 + level)
  for (let i = 0; i < 90; i++) {
    if (level === 0) {
      const a = between(rand, 6, 20)
      const b = between(rand, 2, a - 2)
      out.push(sum(`${a} − ${b}`, `${a} take away ${b}`, a - b, rand() < 0.5 ? [1, -2] : [-1, 2]))
    } else if (level === 1) {
      const b = between(rand, 11, 78)
      const a = between(rand, b + 3, 99)
      out.push(sum(`${a} − ${b}`, `${a} take away ${b}`, a - b, tenOrOne(rand)))
    } else {
      const b = tenth(between(rand, 11, 99))
      const a = tenth(between(rand, b + 12, 198))
      out.push(sum(`${dp(a)} − ${dp(b)}`, `${dp(a)} take away ${dp(b)}`, a - b, tenOrOne(rand), true))
    }
  }
  return once(out)
}

function times(level: number): Item[] {
  const out: Item[] = []
  // The slips a learner makes: one row or column out, alternately above and below.
  const one = (a: number, b: number) => out.push(sum(`${a} × ${b}`, `${a} times ${b}`, a * b, (a + b) % 2 ? [a, -b] : [-a, b]))
  if (level === 0) {
    // Each fact both ways round, 3 × 7 and 7 × 3.
    for (const a of EASY_TABLES) for (let b = 2; b <= 10; b++) one(a, b)
    for (const a of EASY_TABLES) for (let b = 2; b <= 10; b++) one(b, a)
  }
  else if (level === 1) for (let a = 2; a <= 12; a++) for (let b = 2; b <= 12; b++) one(a, b)
  else {
    const rand = seeded(0x71e5)
    for (let i = 0; i < 100; i++) {
      const a = between(rand, 12, 99)
      const b = between(rand, 2, 9)
      // One too many or too few of the small number, or ten out.
      out.push(sum(`${a} × ${b}`, `${a} times ${b}`, a * b, rand() < 0.5 ? [b, -10] : [-b, 10]))
    }
  }
  return once(out)
}

function division(level: number): Item[] {
  const out: Item[] = []
  const one = (q: number, d: number, slips: number[]) => out.push(sum(`${q * d} ÷ ${d}`, `${q * d} divided by ${d}`, q, slips))
  if (level === 0) for (const d of EASY_TABLES) for (let q = 2; q <= 12; q++) one(q, d, (q + d) % 2 ? [1, -1] : [-1, 2])
  else if (level === 1) for (let q = 2; q <= 12; q++) for (let d = 2; d <= 12; d++) one(q, d, (q + d) % 2 ? [1, -1] : [-1, 2])
  else {
    const rand = seeded(0xd1f1)
    for (let i = 0; i < 100; i++) one(between(rand, 11, 49), between(rand, 2, 9), rand() < 0.5 ? [1, -10] : [-1, 10])
  }
  return once(out)
}

/** After the topics come two choices that draw on every topic of one subject. */
export const MIXED = TOPICS.length
export const MIXED_MATHS = TOPICS.length + 1
export const TOPIC_NAMES = [...TOPICS.map((t) => t.name), 'Mixed English', 'Mixed maths']
/** The highest number that names a topic or a mix. */
export const LAST_TOPIC = MIXED_MATHS

/**
 * A room's choice of quiz is one number: the topic (or mix), plus LEVEL_STEP for each level above
 * the first. Only maths has levels. The functions below all take that number.
 */
export const LEVEL_STEP = 32
export const LEVELS = ['Level 1', 'Level 2', 'Level 3'] as const
/** The highest number a quiz can have; what a guest accepts from a host. */
export const LAST_QUIZ = LEVEL_STEP * LEVELS.length - 1
export const topicOf = (quiz: number): number => quiz % LEVEL_STEP
export const levelOf = (quiz: number): number => Math.floor(quiz / LEVEL_STEP)
export const withLevel = (quiz: number, level: number): number => topicOf(quiz) + LEVEL_STEP * level

/** Whether a number names a quiz there is. */
export function isQuiz(quiz: number): boolean {
  if (!Number.isInteger(quiz) || quiz < 0 || topicOf(quiz) > LAST_TOPIC) return false
  return levelOf(quiz) === 0 || (levelOf(quiz) < LEVELS.length && subjectOf(quiz) === 1)
}

/** Every quiz there is, for the build's checks. */
export function allQuizzes(): number[] {
  const out: number[] = []
  for (let t = 0; t <= LAST_TOPIC; t++) for (let l = 0; l < LEVELS.length; l++) if (isQuiz(withLevel(t, l))) out.push(withLevel(t, l))
  return out
}

/** Which subject a quiz belongs to. */
export function subjectOf(quiz: number): number {
  const topic = topicOf(quiz)
  return topic === MIXED_MATHS ? 1 : topic === MIXED ? 0 : (TOPICS[topic]?.subject ?? 0)
}

/** The topics of one subject, with its mix last. */
export function topicsOf(subject: number): number[] {
  return [...TOPICS.map((t, i) => (t.subject === subject ? i : -1)).filter((i) => i >= 0), subject === 1 ? MIXED_MATHS : MIXED]
}

/** A quiz by name, such as "Past tense" or "Addition, level 2". */
export function nameOf(quiz: number): string {
  const name = TOPIC_NAMES[topicOf(quiz)] ?? TOPIC_NAMES[0]
  return subjectOf(quiz) === 1 ? `${name}, ${LEVELS[levelOf(quiz)]?.toLowerCase() ?? 'level 1'}` : name
}

export function blurbOf(quiz: number): string {
  const topic = topicOf(quiz)
  if (topic >= MIXED) return `Questions from every ${SUBJECTS[subjectOf(quiz)]} topic${subjectOf(quiz) === 1 ? ' at this level' : ''}.`
  return TOPICS[topic]?.about?.[levelOf(quiz)] ?? TOPICS[topic]?.blurb ?? ''
}

/** Every question of a quiz, as written. */
export function itemsOf(quiz: number): Item[] {
  const topic = topicOf(quiz)
  const level = levelOf(quiz)
  const from = topic >= MIXED || !TOPICS[topic] ? TOPICS.filter((t) => t.subject === subjectOf(quiz)) : [TOPICS[topic]]
  return from.flatMap((t) => [...t.items.map(([text, answer, ...wrong]) => ({ text, answer, wrong: t.options ? t.options.filter((o) => o !== answer) : wrong })), ...(t.levels?.[level] ?? t.levels?.[0] ?? [])])
}

export interface Question {
  /** The text with ___ where the answer goes, if it has a blank. */
  text: string
  /** The answers, in the order of the lanes from the top. */
  options: string[]
  /** Which lane is right. */
  answer: number
  /** The finished sentence, to show; and to read aloud, where that differs. */
  phrase: string
  spoken: string
}

/** Turns a written question into one that can be asked, its answers in a fresh order. */
export function ask(item: Item, rand: () => number): Question {
  const options = [item.answer, ...item.wrong]
  for (let k = options.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1))
    ;[options[k], options[j]] = [options[j], options[k]]
  }
  // A question with no blank (a spelling) is answered by the word alone.
  const phrase = item.text.includes('___') ? item.text.replace('___', item.answer).replace(/ \([a-z]+\)$/, '') : item.answer
  return { text: item.text, options, answer: options.indexOf(item.answer), phrase, spoken: item.spoken ?? phrase }
}

/** A question as it was written, so it can be kept and asked again. */
export function itemOf(q: Question): Item {
  return { text: q.text, answer: q.options[q.answer], wrong: q.options.filter((_, i) => i !== q.answer), spoken: q.spoken === q.phrase ? undefined : q.spoken }
}

/**
 * The questions of one race, in order: worked out from the seed alone, so every device asks the
 * same ones. `own` is a list to ask from instead of a topic's (a player's own misses).
 */
export function makeQuestions(topic: number, seed: number, count: number, own?: Item[]): Question[] {
  const rand = seeded((seed ^ 0x51ed270b) >>> 0)
  const pool = own && own.length > 0 ? [...own] : itemsOf(topic)
  // Shuffle, then go round again if the race is longer than the pool.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const out: Question[] = []
  for (let i = 0; i < count; i++) out.push(ask(pool[i % pool.length], rand))
  return out
}

/** The question with its blank filled in, to show. */
export function filled(q: Question): string {
  return q.phrase
}

/** The band of sky the lanes share, from just under the leaves to just over the bank (which is at 648). */
export const LANES_TOP = 56
export const LANES_BOTTOM = 624

/** Which lane a height falls in, out of `lanes`. */
export function laneAt(y: number, lanes: number): number {
  return Math.max(0, Math.min(lanes - 1, Math.floor(((y - LANES_TOP) / (LANES_BOTTOM - LANES_TOP)) * lanes)))
}

/** The height of the middle of a lane. */
export function laneY(lane: number, lanes: number): number {
  return LANES_TOP + ((lane + 0.5) / lanes) * (LANES_BOTTOM - LANES_TOP)
}
