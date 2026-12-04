/**
 * Headless check of the game core, run before every build:
 *   - the same seed builds the same course twice
 *   - a flawless flyer clears every gate of every course (so no course is impossible)
 *   - a race between bots always ends with a complete ranking
 * Usage: node .sim-test/scripts/simulate.js [number of seeds]
 */
import { Course } from '../src/game/course.ts'
import { newBird, step, STEP, minFinishMs } from '../src/game/physics.ts'
import type { Bird, FlightEvent } from '../src/game/physics.ts'
import { botFlaps, newBrain } from '../src/game/bot.ts'
import type { BotSkill } from '../src/game/bot.ts'
import { seeded } from '../src/game/rng.ts'
import { rank } from '../src/game/race.ts'
import { GATE_CHOICES } from '../src/game/types.ts'

const runs = Math.max(1, Number(process.argv[2]) || 200)
let failures = 0
const fail = (msg: string) => {
  failures += 1
  if (failures <= 10) console.error('FAIL ' + msg)
}

function fly(course: Course, skill: BotSkill, seed: number, solo: boolean, maxSeconds: number) {
  const b: Bird = { ...newBird(), state: 'fly' }
  const brain = newBrain(skill, seeded(seed))
  const ev: FlightEvent[] = []
  let t = 0
  while (t < maxSeconds && b.state !== 'done' && b.state !== 'dead') {
    step(b, course, b.state === 'fly' && botFlaps(b, course, brain), solo, ev)
    t += STEP
  }
  return { b, t }
}

const crashes = [0, 0, 0]
for (let i = 0; i < runs; i++) {
  const seed = (i * 2654435761 + 12345) >>> 0
  const total = GATE_CHOICES[i % GATE_CHOICES.length]

  const a = new Course(seed, total)
  const c = new Course(seed, total)
  for (let g = total - 1; g >= 0; g--) {
    const x = a.gate(g)
    const y = c.gate(total - 1 - g) && c.gate(g) // built in a different order on purpose
    if (!x || !y || x.x !== y.x || x.gapY !== y.gapY || x.gapH !== y.gapH) fail(`seed ${seed}: gate ${g} differs between two builds`)
  }

  const perfect = fly(a, -1, seed, true, 600)
  if (perfect.b.state !== 'done') fail(`seed ${seed} (${total} gates): flawless flyer stopped at gate ${perfect.b.gates}`)
  if (perfect.t * 1000 < minFinishMs(a) - 50) fail(`seed ${seed}: finished faster than possible`)

  const endless = new Course(seed, null)
  const far = fly(endless, -1, seed, true, 120)
  if (far.b.state === 'dead') fail(`seed ${seed} (endless): flawless flyer crashed at gate ${far.b.gates}`)

  const entries = ([0, 1, 2] as const).map((skill) => {
    const r = fly(a, skill, seed + skill + 1, false, total * 4 + 60)
    crashes[skill] += r.b.crashes / total
    return { id: 'bot' + skill, gates: r.b.gates, x: r.b.x, crashes: r.b.crashes, timeMs: r.b.state === 'done' ? r.t * 1000 : null }
  })
  const table = rank(entries)
  if (table.length !== 3 || table.some((s, k) => s.place !== k + 1)) fail(`seed ${seed}: incomplete ranking`)
  if (entries.some((e) => e.timeMs === null)) fail(`seed ${seed}: a bot never finished`)
}

const per30 = crashes.map((c) => ((c / runs) * 30).toFixed(1))
console.log(`${runs} courses. Bot crashes per 30 gates: easy ${per30[0]}, normal ${per30[1]}, sharp ${per30[2]}.`)
if (failures > 0) {
  console.error(`${failures} failure(s).`)
  process.exit(1)
}
console.log('All checks passed.')
