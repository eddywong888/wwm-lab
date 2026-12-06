/**
 * The grammar race: instead of gates to squeeze through, each stretch asks a question and hangs
 * its answers in lanes one above the other. Fly through the right one to score.
 *
 * The first topic follows the owner's in / on / at chart; phrases that can take more than one of
 * the three in everyday English ("on the table" and "at the table") are left out so every
 * question has one right answer.
 */
import { seeded } from './rng.ts'

export interface Topic {
  name: string
  /** One line for the lobby. */
  blurb: string
  /** Answers every question in the topic chooses from, when they are always the same. */
  options?: string[]
  /** Each question: the text with ___ for the blank, the right answer, and wrong answers when the topic has no fixed options. */
  items: [text: string, answer: string, ...wrong: string[]][]
}

const fixed = (answer: string, texts: string[]): [string, string][] => texts.map((t) => [t, answer])

export const TOPICS: Topic[] = [
  {
    name: 'In, on, at',
    blurb: 'Times, places, transport and set phrases.',
    options: ['in', 'on', 'at'],
    items: [
      ...fixed('in', [
        '___ January', '___ spring', '___ the morning', '___ the evening', '___ December', '___ 2026', '___ the 1990s',
        '___ Japan', '___ the kitchen', '___ a box', '___ a car', '___ a taxi', '___ a van',
        '___ a book', '___ an email', '___ a photo', '___ the newspaper',
        '___ trouble', '___ a hurry', '___ danger', '___ love',
      ]),
      ...fixed('on', [
        '___ Monday', '___ April 5th', '___ Friday night', '___ my birthday', '___ Christmas Day',
        'a picture ___ the wall', 'a stain ___ the floor', '___ page 10',
        '___ a bus', '___ a train', '___ a bicycle', '___ a plane', '___ foot',
        '___ TV', '___ the phone', '___ social media', '___ the radio', '___ the Internet',
        '___ duty', '___ leave', '___ hold', '___ fire',
      ]),
      ...fixed('at', [
        '___ 5:00 PM', '___ noon', '___ night', '___ midnight', '___ sunrise', '___ lunchtime', '___ the moment',
        '___ the entrance', '___ the bus stop', '___ home', '___ work', '___ the top of the page',
        '___ the airport', '___ the train station', '___ the departure gate',
        '___ this email address', '___ a press conference',
        '___ risk', '___ ease', '___ a loss',
      ]),
    ],
  },
  {
    name: 'A or an',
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
]

/** The topic that draws its questions from all the others. */
export const MIXED = TOPICS.length
export const TOPIC_NAMES = [...TOPICS.map((t) => t.name), 'Mixed']

export interface Question {
  /** The text with ___ where the answer goes. */
  text: string
  /** The answers, in the order of the lanes from the top. */
  options: string[]
  /** Which lane is right. */
  answer: number
}

/** The questions of one race, in order: worked out from the seed alone, so every device asks the same ones. */
export function makeQuestions(topic: number, seed: number, count: number): Question[] {
  const rand = seeded((seed ^ 0x51ed270b) >>> 0)
  const pool: { text: string; answer: string; options: string[] }[] = []
  for (const t of topic === MIXED || !TOPICS[topic] ? TOPICS : [TOPICS[topic]]) {
    for (const [text, answer, ...wrong] of t.items) pool.push({ text, answer, options: t.options ?? [answer, ...wrong] })
  }
  // Shuffle, then go round again if the race is longer than the pool.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const out: Question[] = []
  for (let i = 0; i < count; i++) {
    const q = pool[i % pool.length]
    const options = [...q.options]
    for (let k = options.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1))
      ;[options[k], options[j]] = [options[j], options[k]]
    }
    out.push({ text: q.text, options, answer: options.indexOf(q.answer) })
  }
  return out
}

/** The question with its blank filled in, to show and to read aloud. */
export function filled(q: Question): string {
  return q.text.replace('___', q.options[q.answer]).replace(/ \([a-z]+\)$/, '')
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
