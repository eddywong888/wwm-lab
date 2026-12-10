// Plays whole games with the rules alone and checks them. Run: npm run test:sim (from apps/fishy-facts).
// Optional argument: number of games (default 2000). The build runs a shorter gate.
import type { GameState, Settings } from '../src/game/types.ts'
import {
  FIB_MAX,
  MAX_PLAYERS,
  MIN_OPTIONS,
  PACE_CHOICES,
  POINTS_FOOLED,
  POINTS_KNEW,
  POINTS_TRUTH,
  ROUND_CHOICES,
  TOPICS,
} from '../src/game/types.ts'
import { QUESTIONS, questionById } from '../src/game/questions.ts'
import { answerKey, cleanFib, fibProblem, isRude } from '../src/game/text.ts'
import {
  addPlayer,
  advance,
  applyAction,
  createLobby,
  currentQuestion,
  moveOnIfReady,
  normalizeSettings,
  normalizeState,
  pickQuestions,
  reseat,
  setConnected,
  setSettings,
  startGame,
  toLobby,
  waitingOn,
} from '../src/game/rules.ts'
import { chooseBotAction } from '../src/game/bot.ts'
import { toView } from '../src/game/view.ts'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let failures = 0
function check(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1
    console.error('FAIL: ' + msg)
    if (failures > 30) process.exit(1)
  }
}

// ---------- the question bank ----------

const ids = new Set<string>()
const texts = new Set<string>()
for (const q of QUESTIONS) {
  check(!ids.has(q.id), `${q.id}: id used twice`)
  ids.add(q.id)
  check(!texts.has(q.q), `${q.id}: question text used twice`)
  texts.add(q.q)
  check(q.q.length >= 12 && q.q.length <= 130, `${q.id}: question length ${q.q.length}`)
  check(q.fact.length >= 20 && q.fact.length <= 170, `${q.id}: fact length ${q.fact.length}`)
  check(/[.!?"]$/.test(q.fact), `${q.id}: fact does not end a sentence`)
  check(!/[—–]/.test(q.q + q.a + q.fact + q.decoys.join('')), `${q.id}: long dash`)
  const real = new Set([q.a, ...(q.alt ?? [])].map(answerKey))
  check(answerKey(q.a).length > 0, `${q.id}: empty answer`)
  const keys = new Set<string>()
  for (const text of [q.a, ...q.decoys]) {
    check(Array.from(text).length <= FIB_MAX, `${q.id}: "${text}" is longer than a player could type`)
    check(cleanFib(text) === text, `${q.id}: "${text}" would be changed by tidying`)
    check(fibProblem(text) === null, `${q.id}: "${text}" would be refused`)
  }
  for (const d of q.decoys) {
    const k = answerKey(d)
    check(!real.has(k), `${q.id}: decoy "${d}" counts as the real answer`)
    check(!keys.has(k), `${q.id}: decoy "${d}" repeats another`)
    keys.add(k)
  }
  for (const t of [q.a, ...q.decoys, q.q, q.fact]) check(!isRude(t), `${q.id}: "${t}" trips the word filter`)
}
for (const t of TOPICS) {
  const n = QUESTIONS.filter((q) => q.topic === t).length
  check(n >= 12, `topic ${t} has only ${n} questions, fewer than the longest game`)
}

// ---------- text ----------

check(answerKey('The  Koala!') === answerKey('koala'), 'answerKey: articles and punctuation')
check(answerKey('Three') === answerKey('3'), 'answerKey: number words')
check(answerKey('Stamps') === answerKey('stamp'), 'answerKey: plural')
check(cleanFib('  a   big\tfish.  ') === 'a big fish', 'cleanFib: spaces and full stop')
check(Array.from(cleanFib('x'.repeat(200))).length === FIB_MAX, 'cleanFib: length')
check(fibProblem('   ') === 'empty' && fibProblem('.') === 'empty' && fibProblem('A') === null && fibProblem('猫') === null, 'fibProblem: empty')
check(answerKey('猫 1') !== answerKey('狗 1') && answerKey('A') !== answerKey('the') && answerKey('🙂') !== '', 'answerKey: other scripts')
check(isRude('you sh1t') && isRude('F U C K') && isRude('fuuuck') && !isRude('a class of bass') && !isRude('Scunthorpe'), 'isRude')
check(JSON.stringify(normalizeSettings({ rounds: 99, topics: ['nope'] })) === JSON.stringify(normalizeSettings(null)), 'normalizeSettings')

// ---------- whole games ----------

const meta = { roomCode: 'TEST', hostPlayerId: 'p0', timer: null }

/** Nobody may be shown the real answer, or who wrote what, before the reveal. */
function checkSecrets(s: GameState, ctx: string): void {
  const q = currentQuestion(s)
  for (const p of s.players) {
    const v = toView(s, p.id, meta)
    if (s.phase === 'vote' || s.phase === 'write') {
      check(v.fact === null && Object.keys(v.gains).length === 0 && v.knew.length === 0, `${ctx}: reveal data sent early`)
      for (const o of v.options) {
        check(o.truth === null && o.authors.length === 0 && o.voters.length === 0 && !o.house, `${ctx}: option gives itself away`)
      }
      const raw = JSON.stringify(v)
      if (q) check(!raw.includes(q.fact), `${ctx}: fact leaked`)
      if (s.phase === 'write' && q) check(v.options.length === 0, `${ctx}: options shown while writing`)
    }
    if (s.phase === 'vote') {
      for (const o of s.options) check(v.options.find((x) => x.id === o.id)?.yours === o.authors.includes(p.id), `${ctx}: yours flag`)
    }
  }
}

function checkOptions(s: GameState, ctx: string): void {
  const q = currentQuestion(s)!
  check(s.options.filter((o) => o.truth).length === 1, `${ctx}: not exactly one real answer`)
  check(s.options.length >= MIN_OPTIONS, `${ctx}: only ${s.options.length} options`)
  const keys = s.options.map((o) => answerKey(o.text))
  check(new Set(keys).size === keys.length, `${ctx}: two options read the same`)
  check(new Set(s.options.map((o) => o.id)).size === s.options.length, `${ctx}: option ids repeat`)
  const authored = s.options.flatMap((o) => o.authors)
  check(new Set(authored).size === authored.length, `${ctx}: a player wrote two options`)
  for (const id of Object.keys(s.fibs)) {
    check(authored.includes(id) !== s.knew.includes(id), `${ctx}: fib of ${id} is neither an option nor a known answer`)
  }
  check(s.options.find((o) => o.truth)!.text === q.a, `${ctx}: real answer text`)
}

const games = Number(process.argv[2] ?? 2000)
let rounds = 0
let knewCount = 0
let shared = 0
for (let g = 0; g < games; g++) {
  const rand = mulberry32(g + 1)
  const n = 2 + Math.floor(rand() * (MAX_PLAYERS - 1))
  const settings: Settings = {
    rounds: ROUND_CHOICES[Math.floor(rand() * ROUND_CHOICES.length)],
    writeSeconds: PACE_CHOICES[Math.floor(rand() * PACE_CHOICES.length)],
    topics: rand() < 0.5 ? [...TOPICS] : TOPICS.filter(() => rand() < 0.4),
  }
  let s = createLobby()
  for (let i = 0; i < n; i++) s = addPlayer(s, `p${i}`, i % 3 === 0 ? 'Sam' : `P${i}`, i > 0 && rand() < 0.4)
  check(new Set(s.players.map((p) => p.name)).size === n, `game ${g}: names repeat`)
  check(new Set(s.players.map((p) => p.fish)).size === n, `game ${g}: fish repeat`)
  s = setSettings(s, settings)
  // Two games in the same room, to test that questions are not repeated while new ones are left.
  for (let match = 0; match < 2; match++) {
    const before = s.seen
    s = startGame(s, rand)
    check(s.phase === 'write' && s.round === 1, `game ${g}: did not start`)
    check(s.order.length === s.settings.rounds, `game ${g}: ${s.order.length} questions for ${s.settings.rounds} rounds`)
    check(new Set(s.order).size === s.order.length, `game ${g}: a question twice in one game`)
    for (const id of s.order) check(s.settings.topics.includes(questionById(id)!.topic), `game ${g}: question from a topic that is off`)
    const pool = QUESTIONS.filter((q) => s.settings.topics.includes(q.topic)).length
    if (before.length + s.settings.rounds <= pool) check(!s.order.some((id) => before.includes(id)), `game ${g}: repeated a question too soon`)
    let steps = 0
    let total = 0
    while (s.phase !== 'final') {
      steps += 1
      if (steps > 2000) {
        check(false, `game ${g}: did not end`)
        break
      }
      const ctx = `game ${g} round ${s.round} ${s.phase}`
      checkSecrets(s, ctx)
      if (s.phase === 'reveal') {
        rounds += 1
        checkOptions(s, ctx)
        let sum = 0
        for (const p of s.players) {
          const gain = s.gains[p.id]
          if (!gain) continue
          sum += gain.truth + gain.fooled + gain.knew
          check(gain.knew === (s.knew.includes(p.id) ? POINTS_KNEW : 0), `${ctx}: knew points`)
          const picked = s.options.find((o) => o.id === s.votes[p.id])
          check(gain.truth === (picked?.truth ? POINTS_TRUTH : 0), `${ctx}: truth points`)
          const mine = s.options.find((o) => o.authors.includes(p.id))
          const fooled = mine ? Object.values(s.votes).filter((v) => v === mine.id).length : 0
          check(gain.fooled === fooled * POINTS_FOOLED, `${ctx}: fooled points`)
          if (picked) check(!picked.authors.includes(p.id), `${ctx}: voted for own fib`)
          if (s.knew.includes(p.id)) check(picked === undefined, `${ctx}: voted after writing the real answer`)
        }
        total += sum
        check(s.players.reduce((a, p) => a + p.score, 0) === total, `${ctx}: scores do not add up`)
        knewCount += s.knew.length
        shared += s.options.filter((o) => o.authors.length > 1).length
        s = advance(s, rand)
        continue
      }
      if (s.phase === 'vote' && steps % 7 === 0) checkOptions(s, ctx)
      const waiting = waitingOn(s)
      check(waiting.length > 0, `${ctx}: waiting on nobody but did not move on`)
      const roll = rand()
      const p = waiting[Math.floor(rand() * waiting.length)]
      if (roll < 0.04) {
        s = advance(s, rand) // the clock ran out
      } else if (roll < 0.07 && !p.isBot && p.id !== 'p0') { // p0 is the host, who is always there
        s = moveOnIfReady(setConnected(s, p.id, false), rand) // someone's phone went to sleep, and did not come back
      } else if (roll < 0.1) {
        const away = s.players.find((x) => !x.connected)
        if (away) s = rand() < 0.5 ? setConnected(s, away.id, true) : reseat(s, away.id, away.id + 'x')
      } else if (roll < 0.12 && s.players.length < MAX_PLAYERS) {
        s = addPlayer(s, `late${g}-${steps}`, 'Late', false) // someone sits down in the middle of a game
      } else if (s.phase === 'write') {
        const q = currentQuestion(s)!
        const kind = rand()
        const others = Object.values(s.fibs)
        const text =
          kind < 0.12 ? q.a.toUpperCase() + '.' : kind < 0.2 && q.alt ? q.alt[0] : kind < 0.3 && others.length > 0 ? ' ' + others[0] + '!' : kind < 0.34 ? 'shit' : kind < 0.38 ? '   ' : kind < 0.6 ? `fib ${steps} ${s.players.indexOf(p)}` : (chooseBotAction(s, p.id, rand) as { text: string }).text
        const r = applyAction(s, p.id, { type: 'fib', text }, rand)
        if (text === 'shit' || text === '   ') check(r.error === (text === 'shit' ? 'rude' : 'empty') && r.state === s, `${ctx}: bad fib accepted`)
        else check(!r.error, `${ctx}: fib "${text}" refused: ${r.error}`)
        s = r.state
      } else {
        const own = s.options.find((o) => o.authors.includes(p.id))
        if (own && rand() < 0.2) {
          const r = applyAction(s, p.id, { type: 'vote', optionId: own.id }, rand)
          check(r.error === 'own-fib' && r.state === s, `${ctx}: could vote for own fib`)
        }
        const a = chooseBotAction(s, p.id, rand)
        check(a !== null && a.type === 'vote', `${ctx}: no vote to make`)
        if (a) {
          const r = applyAction(s, p.id, a, rand)
          check(!r.error, `${ctx}: vote refused: ${r.error}`)
          s = r.state
        }
      }
    }
    check(s.round === s.settings.rounds, `game ${g}: ended in round ${s.round}`)
    const again = normalizeState(JSON.parse(JSON.stringify(s)) as GameState)
    check(JSON.stringify(again) === JSON.stringify(s), `game ${g}: state does not survive being saved`)
    if (match === 0 && rand() < 0.5) {
      s = toLobby(s)
      check(s.phase === 'lobby' && s.players.every((p) => p.isBot || p.connected), `game ${g}: lobby after a game`)
      if (s.players.length < 2) break
    }
  }
}

// Every question is reachable.
const reach = new Set<string>()
const r2 = mulberry32(7)
let seen: string[] = []
for (let i = 0; i < 60; i++) {
  const order = pickQuestions({ rounds: 12, writeSeconds: 70, topics: [...TOPICS] }, seen, r2)
  for (const id of order) reach.add(id)
  seen = [...seen, ...order]
}
check(reach.size === QUESTIONS.length, `only ${reach.size} of ${QUESTIONS.length} questions ever come up`)

// Narrowing the topics must not make the room forget what it saw in the others.
{
  const r = mulberry32(11)
  let s = addPlayer(addPlayer(createLobby(), 'p0', 'A', false), 'p1', 'B', false)
  const finish = (x: GameState): GameState => {
    let y = x
    while (y.phase !== 'final') y = advance(y, r)
    return y
  }
  s = setSettings(s, { rounds: 12, writeSeconds: 70, topics: [...TOPICS] })
  s = finish(startGame(s, r))
  s = finish(startGame(s, r))
  const early = [...s.seen]
  s = toLobby(s)
  s = setSettings(s, { rounds: 12, writeSeconds: 70, topics: ['plants'] })
  s = finish(startGame(s, r))
  s = finish(startGame(s, r)) // the second one runs the plants out and starts them again
  check(early.filter((id) => !id.startsWith('plants-')).every((id) => s.seen.includes(id)), 'seen: other topics forgotten after a one-topic game')
  s = toLobby(s)
  s = setSettings(s, { rounds: 12, writeSeconds: 70, topics: [...TOPICS] })
  s = startGame(s, r)
  check(!s.order.some((id) => early.includes(id) && !id.startsWith('plants-')), 'seen: an old question came back too soon')
}

// A question this page does not know is skipped, not waited on for ever.
{
  const r = mulberry32(12)
  let s = startGame(addPlayer(addPlayer(createLobby(), 'p0', 'A', false), 'p1', 'B', false), r)
  s = { ...s, order: ['nope-1', ...s.order.slice(1)] }
  const moved = advance(s, r)
  check(moved.phase === 'write' && moved.round === 2, `unknown question: stuck in ${moved.phase} round ${moved.round}`)
}

if (failures > 0) {
  console.error(`${failures} failure(s)`)
  process.exit(1)
}
console.log(`ok: ${QUESTIONS.length} questions, ${games} rooms, ${rounds} rounds, ${knewCount} known answers, ${shared} shared fibs`)
