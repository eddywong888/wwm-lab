/**
 * Headless check of the game core, run before every build:
 *   - the same seed builds the same course twice
 *   - a flawless flyer clears every gate of every course (so no course is impossible)
 *   - a race between bots always ends with a complete ranking
 * Usage: node .sim-test/scripts/simulate.js [number of seeds]
 */
import { Course, THEMES } from '../src/game/course.ts'
import { FLIGHT_TYPES, flightType, newBird, step, STEP, minFinishMs, SPEED, TOP_SPEED } from '../src/game/physics.ts'
import type { Bird, FlightEvent } from '../src/game/physics.ts'
import { botFlaps, newBrain } from '../src/game/bot.ts'
import type { BotSkill } from '../src/game/bot.ts'
import { allQuizzes, itemsOf, LAST_TOPIC, LEVEL_STEP, subjectOf, TOPICS, makeQuestions } from '../src/game/quiz.ts'
import { seeded } from '../src/game/rng.ts'
import { rank } from '../src/game/race.ts'
import { GATE_CHOICES } from '../src/game/types.ts'

let i_kind = 5
const runs = Math.max(1, Number(process.argv[2]) || 200)
let failures = 0
const fail = (msg: string) => {
  failures += 1
  if (failures <= 10 || process.env.SIM_ALL) console.error('FAIL ' + msg)
}

function fly(course: Course, skill: BotSkill, seed: number, solo: boolean, maxSeconds: number, kind = i_kind, wind = false) {
  // A flawless flyer proves the course can be flown, so it gets no feather to lean on.
  const b: Bird = { ...newBird(3, kind), state: 'fly', wind }
  if (skill < 0) b.feather = false
  const brain = newBrain(skill, seeded(seed))
  const ev: FlightEvent[] = []
  let t = 0
  while (t < maxSeconds && b.state !== 'done' && b.state !== 'dead') {
    b.clock = t
    step(b, course, b.state === 'fly' && botFlaps(b, course, brain), solo, ev)
    if (skill < 0 && b.feather) b.feather = false
    t += STEP
  }
  return { b, t }
}

const crashes = [0, 0, 0]
const QUIZZES = allQuizzes()
// Every written question of every quiz, not only the ones a race happens to draw.
let written = 0
const LONGEST = Math.max(...GATE_CHOICES)
if (LAST_TOPIC >= LEVEL_STEP) fail(`${LAST_TOPIC + 1} topics do not fit under LEVEL_STEP (${LEVEL_STEP})`)
for (const quiz of QUIZZES) {
  for (const q of itemsOf(quiz)) {
    written += 1
    const all = [q.answer, ...q.wrong]
    if (all.length < 2 || all.length > 3 || new Set(all).size !== all.length || all.some((o) => !o) || !q.text) fail(`quiz ${quiz}: bad question "${q.text}"`)
  }
  // Sums are worked out, so there must be enough that the longest race never asks one twice.
  // The written English topics are shorter and come round again in a long race.
  if (itemsOf(quiz).length < (subjectOf(quiz) === 1 ? LONGEST : 20)) fail(`quiz ${quiz} has only ${itemsOf(quiz).length} questions`)
  // In maths the right answer must not sit in the same place among the three by size.
  if (subjectOf(quiz) === 1) {
    const place = [0, 0, 0]
    // Only answers that are plain numbers can be put in order here (not times, prices or fractions).
    const plain = itemsOf(quiz).filter((q) => q.wrong.length === 2 && [q.answer, ...q.wrong].every((o) => o.trim() !== '' && Number.isFinite(Number(o))))
    for (const q of plain) place[q.wrong.filter((w) => Number(w) < Number(q.answer)).length] += 1
    if (plain.length >= 30 && place.some((n) => n < plain.length * 0.15)) fail(`quiz ${quiz}: the right answer is lowest, middle, highest ${place.join(', ')} times`)
  }
}
let quizShare = 0
let quizCrashes = 0
/** Seconds per gate and crashes per gate for a normal bot, without and with the catch-up wind. */
const windTime = [0, 0]
const windCrashes = [0, 0]
const KINDS = FLIGHT_TYPES.length
/** Mean seconds per gate for each kind of bird at each bot skill, to see that no bird is simply the best. */
const pace = FLIGHT_TYPES.map(() => [0, 0, 0])
/** The same at normal skill on each course theme, with feathers and seeds out. */
const themePace = THEMES.map(() => FLIGHT_TYPES.map(() => 0))
for (let i = 0; i < runs; i++) {
  const seed = (i * 2654435761 + 12345) >>> 0
  const total = GATE_CHOICES[i % GATE_CHOICES.length]

  const a = new Course(seed, total)
  const c = new Course(seed, total)
  for (let g = total - 1; g >= 0; g--) {
    const x = a.gate(g)
    const y = c.gate(total - 1 - g) && c.gate(g) // built in a different order on purpose
    if (!x || !y || x.x !== y.x || x.gapY !== y.gapY || x.gapH !== y.gapH || x.kind !== y.kind || x.w !== y.w || x.phase !== y.phase) fail(`seed ${seed}: gate ${g} differs between two builds`)
  }

  const endless = new Course(seed, null)
  for (let kind = 0; kind < KINDS; kind++) {
    const name = FLIGHT_TYPES[kind].style
    const perfect = fly(a, -1, seed, true, 600, kind)
    if (perfect.b.state !== 'done') fail(`seed ${seed} (${total} gates): flawless ${name} stopped at gate ${perfect.b.gates} (kind ${a.gate(perfect.b.gates)?.kind}, after kind ${a.gate(perfect.b.gates - 1)?.kind})`)
    const top = flightType(kind).special === 'burst' ? TOP_SPEED : SPEED
    if (perfect.t * 1000 < minFinishMs(a) - 50) fail(`seed ${seed}: finished faster than possible`)
    const far = fly(endless, -1, seed, true, 120, kind)
    if (far.b.state === 'dead') fail(`seed ${seed} (endless): flawless ${name} crashed at gate ${far.b.gates}`)
    for (const skill of [0, 1, 2] as const) {
      const r = fly(a, skill, seed + skill * 31 + kind * 7 + 5, false, total * 6 + 60, kind)
      pace[kind][skill] += r.t / total
    }
    THEMES.forEach((theme, t) => {
      const themed = new Course(seed, total, t, true)
      // The catch-up wind must not make any gate impossible, alone or on top of a burst.
      const windy = fly(new Course(seed, total, t, false), -1, seed, false, 600, kind, true)
      if (windy.b.state !== 'done' || windy.b.crashes > 0) fail(`seed ${seed} (${theme.name}, ${total} gates): flawless ${name} with the wind stopped at gate ${windy.b.gates}`)
      if (t > 0) {
        const clean = fly(new Course(seed, total, t, false), -1, seed, true, 600, kind)
        if (clean.b.state !== 'done') fail(`seed ${seed} (${theme.name}, ${total} gates): flawless ${name} stopped at gate ${clean.b.gates}`)
      }
      const r = fly(themed, 1, seed + kind * 7 + t * 101 + 9, false, total * 6 + 60, kind)
      if (r.b.state !== 'done') fail(`seed ${seed} (${theme.name}): ${name} bot never finished`)
      if (r.t * 1000 < minFinishMs(themed, top) - 50) fail(`seed ${seed} (${theme.name}): ${name} finished faster than possible`)
      themePace[t][kind] += r.t / total
    })
  }
  // A grammar race: every question has exactly one right answer among distinct options, and a
  // flawless flyer who knows them all gets through every gate from whatever lane the answer was in.
  const topic = QUIZZES[i % QUIZZES.length]
  const asked = makeQuestions(topic, seed, total)
  for (const q of asked) {
    if (q.answer < 0 || q.answer >= q.options.length || new Set(q.options).size !== q.options.length || q.options.length < 2 || q.options.length > 3 || !q.phrase || q.options.some((o) => !o)) fail(`seed ${seed}: bad question "${q.text}"`)
  }
  const exam = new Course(seed, total, 0, false, true, topic)
  if (exam.total !== total * 2 || exam.asked !== total) fail(`seed ${seed}: a grammar race of ${total} questions has ${exam.total} gates`)
  const scholar = fly(exam, -1, seed, false, total * 12 + 60)
  if (scholar.b.state !== 'done' || scholar.b.score !== total || scholar.b.crashes > 0) fail(`seed ${seed}: a flyer who knows every answer scored ${scholar.b.score} of ${total}`)
  // A wrong answer comes round again three questions on, while there is still room for it.
  const again = new Course(seed, total, 0, false, true, topic)
  const first = again.question(0)
  if (!first || !again.askAgain(0) || again.question(6)?.phrase !== first.phrase || again.askAgain((total - 1) * 2)) fail(`seed ${seed}: a missed question did not come round again as it should`)
  const pupil = fly(exam, 1, seed + 3, false, total * 20 + 60)
  quizCrashes += pupil.b.crashes / total
  if (pupil.b.state !== 'done' || pupil.b.score > total) fail(`seed ${seed}: a bot in a grammar race ended ${pupil.b.state} with ${pupil.b.score} of ${total}`)
  quizShare += pupil.b.score / total
  // The catch-up wind must help: a bird that has it all the way still gets round, and sooner.
  const calm = fly(a, 1, seed + 77, false, total * 6 + 60, i_kind)
  const blown = fly(a, 1, seed + 77, false, total * 6 + 60, i_kind, true)
  if (blown.b.state !== 'done') fail(`seed ${seed}: a bot with the wind behind it never finished`)
  windTime[0] += calm.t / total
  windTime[1] += blown.t / total
  windCrashes[0] += calm.b.crashes / total
  windCrashes[1] += blown.b.crashes / total
  i_kind = i % KINDS

  const entries = ([0, 1, 2] as const).map((skill) => {
    const r = fly(a, skill, seed + skill + 1, false, total * 4 + 60)
    crashes[skill] += r.b.crashes / total
    return { id: 'bot' + skill, gates: r.b.gates, x: r.b.x, crashes: r.b.crashes, timeMs: r.b.state === 'done' ? r.t * 1000 : null }
  })
  const table = rank(entries)
  if (table.length !== 3 || table.some((s, k) => s.place !== k + 1)) fail(`seed ${seed}: incomplete ranking`)
  if (entries.some((e) => e.timeMs === null)) fail(`seed ${seed}: a bot never finished`)
}

console.log('Seconds per gate (easy, normal, sharp bot):')
pace.forEach((p, k) => console.log(`  ${FLIGHT_TYPES[k].style.padEnd(8)} ${p.map((v) => (v / runs).toFixed(3)).join('  ')}`))
for (const skill of [0, 1, 2]) {
  const all = pace.map((p) => p[skill] / runs)
  const spread = Math.max(...all) / Math.min(...all) - 1
  // The Hummer is the expert's bird on purpose: in sharp hands it may lead by a little more.
  if (spread > (skill === 2 ? 0.14 : 0.1)) fail(`birds are out of balance for bot skill ${skill}: ${(spread * 100).toFixed(1)}% between fastest and slowest`)
}
console.log('Seconds per gate by course theme, with pickups (normal bot):')
console.log('  ' + ''.padEnd(16) + FLIGHT_TYPES.map((f) => f.style.slice(0, 6).padStart(7)).join(''))
themePace.forEach((row, t) => {
  const all = row.map((v) => v / runs)
  const spread = Math.max(...all) / Math.min(...all) - 1
  console.log('  ' + THEMES[t].name.padEnd(16) + all.map((v) => v.toFixed(2).padStart(7)).join('') + `   spread ${(spread * 100).toFixed(1)}%`)
  // Themes are meant to suit some birds, but none should be hopeless on any of them.
  if (spread > 0.15) fail(`${THEMES[t].name}: ${(spread * 100).toFixed(1)}% between the fastest and slowest bird`)
})
console.log(`Catch-up wind (normal bot): ${(windTime[0] / runs).toFixed(3)} s a gate without, ${(windTime[1] / runs).toFixed(3)} with; crashes per 30 gates ${((windCrashes[0] / runs) * 30).toFixed(1)} without, ${((windCrashes[1] / runs) * 30).toFixed(1)} with.`)
if (windTime[1] >= windTime[0]) fail('the catch-up wind does not make a bot faster')
console.log(`Quiz race: ${written} questions checked across ${QUIZZES.length} choices of topic and level (${TOPICS.length} topics); a normal bot gets ${((quizShare / runs) * 100).toFixed(0)}% right and hits ${((quizCrashes / runs) * 30).toFixed(1)} gates in 30.`)
const per30 = crashes.map((c) => ((c / runs) * 30).toFixed(1))
console.log(`${runs} courses. Bot crashes per 30 gates: easy ${per30[0]}, normal ${per30[1]}, sharp ${per30[2]}.`)
if (failures > 0) {
  console.error(`${failures} failure(s).`)
  process.exit(1)
}
console.log('All checks passed.')
