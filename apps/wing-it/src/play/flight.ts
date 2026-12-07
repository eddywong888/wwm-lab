/**
 * One flight: this device's own bird, simulated here so a tap is felt at once, plus the other
 * birds in the room as the host last reported them. It tells the stage what to draw each frame.
 */
import { Course, GROUND_Y, START_X } from '../game/course.ts'
import type { Item } from '../game/course.ts'
import { flightType, newBird, PLAIN, SPEED, startY, step, STEP } from '../game/physics.ts'
import type { Bird, FlightEvent } from '../game/physics.ts'
import { itemOf, laneAt } from '../game/quiz.ts'
import type { Item as Asked, Question } from '../game/quiz.ts'
import { forgetMiss, noteMiss, rememberMiss } from './misses.ts'
import type { BirdRow, RoomLink } from '../game/types.ts'
import { safeStorageGet, safeStorageRemove, safeStorageSet } from '../net/protocol.ts'
import { BIRDS } from '../render/birds.ts'
import type { Particles } from '../render/particles.ts'
import type { BirdDraw, Driver, Frame, Hud, View } from '../render/stage.ts'
import { WEATHER, weatherFor } from '../render/weather.ts'
import { call as birdCall, felt, say, sfx } from '../sound.ts'

const RUN_KEY = 'wwmlab-wingit-run'
const SEND_MS = 80
const SAVE_MS = 1000
/** Other birds are shown this far in the past, so there are always two reports to draw between. */
const LAG_MS = 130
/** The host's word that the wind is behind this bird lasts this long without being repeated. */
const WIND_HOLD_MS = 600
/** A change of place has to last this long before it is shown, so two birds side by side do not flicker. */
const PLACE_SETTLE_MS = 350
const PLACE_FLASH_MS = 1700
/** How long the answer to a grammar question stays up. */
const ANSWER_FLASH_MS = 2100
/** The quieter words of praise wait this long after the last one. */
const CHEER_GAP_MS = 5000
/** A word on how the race stands comes only after this long with nothing else said, and not in the opening seconds. */
const STANDING_GAP_MS = 8000
const STANDING_FROM_MS = 7000
/** Another bird this close, ahead or behind, is neck and neck. */
const LEVEL = 45
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th']

export interface RosterEntry {
  id: string
  name: string
  kind: number
  /** The hat this bird wears, or 0. */
  hat?: number
}

export interface FlightOpts {
  mode: 'solo' | 'race'
  seed: number
  /** Gates in the race, or null for an endless solo run. */
  gates: number | null
  /** Take-off on this device's clock. Ignored in a solo run, which starts on the first tap. */
  startAt: number
  raceId: number
  /** Every bird flies the same way, whatever its kind. */
  same: boolean
  /** Course theme (an index into THEMES). */
  theme: number
  /** Whether feathers and seeds hang between the gates. */
  items: boolean
  /** The grammar topic, or -1 for a race of gates. */
  quiz?: number
  /** Identifies this race across a page reload, or null to keep nothing. */
  saveKey: string | null
  /** What wrong answers are kept under, where there is no `saveKey`. */
  missKey?: string
  /** Questions to ask instead of a topic's: the player's own misses. */
  own?: Asked[]
  roster: RosterEntry[]
  /** This device's place in the roster, or -1 when only watching. */
  meIndex: number
  link: RoomLink | null
  fx: Particles
  best: number | null
  onSoloEnd?: (gates: number) => void
  onFinish?: (ms: number) => void
}

interface Sample {
  t: number
  x: number
  y: number
  vy: number
  gates: number
  state: number
  shield: boolean
  wind: boolean
  score: number
}

interface SavedRun {
  key: string
  x: number
  gates: number
  crashes: number
  finishMs: number
  feather?: boolean
  seed?: boolean
  score?: number
}

/** A finger held down this long is a hold, not a tap. */
const HOLD_MS = 170

const stateCode = (b: Bird): number => (b.state === 'ready' ? 0 : b.state === 'crash' || b.state === 'dead' ? 2 : b.state === 'done' ? 3 : 1)

export class Flight implements Driver {
  private readonly o: FlightOpts
  private readonly course: Course
  private readonly bird: Bird | null
  private readonly remote: Sample[][]
  private readonly events: FlightEvent[] = []
  private flapQueued = false
  private readonly weather: number
  /** When the finger went down, or 0 when it is up. */
  private heldSince = 0
  /** Stretches whose feather or seed this bird has taken, so the rest stay on show until they scroll away. */
  private readonly taken = new Set<number>()
  private acc = 0
  /** Other birds seen flying, so one is heard when it gets home but not when this device rejoins a race late. */
  private readonly flying = new Set<number>()
  /** Until when the catch-up wind is behind this bird, on the page's clock. */
  private windUntil = 0
  /** This bird's place in the race as shown, and the one it seems to hold now. */
  private place = 0
  private seeming = 0
  /** The place the host last gave this bird, or 0. */
  private hostPlace = 0
  private seemingSince = 0
  private flash: string | null = null
  /** The question just answered, shown filled in until `until`. */
  private answered: { q: Question; right: boolean; until: number } | null = null
  private flashUntil = 0
  private cheerAt = 0
  private camX: number | null = null
  private lastSend = 0
  private lastSave = 0
  private finishMs = 0
  private lastCount = 99
  private endAt = 0
  private ended = false
  private destroyed = false

  constructor(opts: FlightOpts) {
    this.o = opts
    this.course = new Course(opts.seed, opts.gates, opts.theme, opts.items, opts.mode === 'race', opts.mode === 'race' ? (opts.quiz ?? -1) : -1, opts.own)
    this.weather = weatherFor(opts.seed, opts.theme, opts.mode === 'solo')
    this.remote = opts.roster.map(() => [])
    this.bird = opts.meIndex >= 0 ? newBird(opts.mode === 'race' ? opts.meIndex : 3, opts.same ? PLAIN : opts.roster[opts.meIndex].kind) : null
    if (this.bird && opts.saveKey) this.restore(this.bird, opts.saveKey)
    opts.link?.setBirdListener((raceId, rows) => this.onBirds(raceId, rows))
  }

  /** A tap, a click or a key press. */
  flap(): void {
    const b = this.bird
    if (!b) return
    if (b.state === 'ready' && this.o.mode === 'solo') {
      b.state = 'fly'
      felt('go')
      birdCall(b.kind === PLAIN ? this.o.roster[this.o.meIndex].kind : b.kind, false, 0.25)
    }
    if (b.state === 'fly') this.flapQueued = true
  }

  /** Whether any finger or key is down. The hold is timed from when the first one went down. */
  hold(down: boolean): void {
    if (!down) this.heldSince = 0
    else if (!this.heldSince) this.heldSince = performance.now()
  }

  destroy(): void {
    this.destroyed = true
    this.o.link?.setBirdListener(null)
  }

  /** For automated tests: where this device's bird is. */
  /** Right answers so far in a grammar race. */
  get score(): number {
    return this.bird?.score ?? 0
  }

  get debugBird(): Bird | null {
    return this.bird
  }

  get debugCourse(): Course {
    return this.course
  }

  /** After a reload mid-race, pick the bird up near where it was. */
  private restore(b: Bird, key: string): void {
    try {
      const v = JSON.parse(safeStorageGet(RUN_KEY, 'session') ?? 'null') as SavedRun | null
      if (!v || v.key !== key || typeof v.x !== 'number' || typeof v.gates !== 'number') return
      b.x = v.x
      b.gates = Math.max(0, Math.min(Math.floor(v.gates), this.course.total ?? 0))
      b.crashes = Math.max(0, Math.floor(v.crashes) || 0)
      b.score = Math.max(0, Math.min(Math.floor(v.score ?? 0) || 0, Math.ceil(b.gates / 2)))
      b.feather = v.feather === true
      b.seed = v.seed === true
      // What it had already flown past stays behind it.
      for (let it = this.course.item(b.nextItem); it && it.x < b.x; it = this.course.item(b.nextItem)) {
        this.taken.add(b.nextItem)
        b.nextItem += 1
      }
      if (v.finishMs > 0) {
        b.state = 'done'
        this.finishMs = v.finishMs
      } else if (Date.now() >= this.o.startAt) {
        b.state = 'crash'
        b.crashX = b.x
        b.y = GROUND_Y - 40
        b.timer = 0.6
      }
    } catch {
      /* start from the beginning */
    }
  }

  private save(b: Bird): void {
    if (!this.o.saveKey) return
    const v: SavedRun = { key: this.o.saveKey, x: b.x, gates: b.gates, crashes: b.crashes, finishMs: this.finishMs, feather: b.feather, seed: b.seed, score: b.score }
    safeStorageSet(RUN_KEY, JSON.stringify(v), 'session')
  }

  private onBirds(raceId: number, rows: BirdRow[]): void {
    if (this.destroyed || raceId !== this.o.raceId) return
    const t = performance.now()
    for (const row of rows) {
      if (row[0] === this.o.meIndex) {
        this.windUntil = row[6] & 2 ? t + WIND_HOLD_MS : 0
        this.hostPlace = (row[6] >> 2) & 7
        continue
      }
      const list = this.remote[row[0]]
      if (!list) continue
      list.push({ t, x: row[1], y: row[2], vy: row[3], gates: row[4], state: row[5], shield: (row[6] & 1) === 1, wind: (row[6] & 2) === 2, score: row[7] ?? 0 })
      if (list.length > 4) list.shift()
    }
  }

  /** Where another bird is now, drawn smoothly between the last reports about it. */
  private remoteAt(list: Sample[], at: number): Sample | null {
    if (list.length === 0) return null
    const last = list[list.length - 1]
    if (at >= last.t) {
      // Past the newest report: carry a flying bird forward for a moment rather than freezing it.
      const ahead = Math.min(0.35, (at - last.t) / 1000)
      return last.state === 1 ? { ...last, x: last.x + SPEED * ahead } : last
    }
    for (let i = list.length - 1; i > 0; i--) {
      const a = list[i - 1]
      const b = list[i]
      if (at < a.t) continue
      // A respawn moves the bird back in one jump; do not slide it there.
      if (Math.abs(b.x - a.x) > 120 || a.state !== b.state) return at - a.t < b.t - at ? a : b
      const k = (at - a.t) / Math.max(1, b.t - a.t)
      return { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, vy: a.vy + (b.vy - a.vy) * k }
    }
    return list[0]
  }

  private advance(b: Bird, dt: number, now: number): void {
    const o = this.o
    if (b.state === 'ready' && o.mode === 'race' && now >= o.startAt) {
      b.state = 'fly'
      b.vy = -flightType(b.kind).flap * 0.75
      felt('go')
      birdCall(o.roster[o.meIndex].kind, false, 0.25)
    }
    // After a hitch or a moment in the background the room's clock has moved on, and a sliding gap
    // with it. A short shield stops it landing on a bird that could not have dodged.
    if (o.mode === 'race' && b.state === 'fly' && b.clock > 0 && (now - o.startAt) / 1000 - b.clock > 0.4) b.shield = Math.max(b.shield, 0.8)
    b.wind = performance.now() < this.windUntil
    const holding = this.heldSince > 0 && performance.now() - this.heldSince > HOLD_MS
    this.acc += dt
    while (this.acc >= STEP) {
      this.acc -= STEP
      // In a race the clock is the room's, so sliding gates sit in the same place on every phone.
      if (o.mode === 'race') b.clock = Math.max(0, now - o.startAt) / 1000
      else if (b.state !== 'ready') b.clock += STEP
      this.events.length = 0
      step(b, this.course, this.flapQueued && b.state === 'fly', o.mode === 'solo', this.events, holding)
      this.flapQueued = false
      for (const e of this.events) {
        if (e === 'flap') felt('flap')
        else if (e === 'right' || e === 'wrong') {
          // The answer is shown and read out either way, so a wrong lane still teaches the right one.
          const q = this.course.question(b.gates - 1)
          const phrase = q?.phrase ?? ''
          // The card that asked the question shows it answered for a moment; any banner gives way to it.
          this.answered = q ? { q, right: e === 'right', until: now + ANSWER_FLASH_MS } : null
          this.flashUntil = 0
          this.cheerAt = now
          say(q?.spoken ?? '')
          // Kept at once, so a reload cannot bring the bird back in front of a question it has answered.
          this.save(b)
          if (e === 'right') {
            felt('cheer')
            o.fx.sparkle(b.x - 20, b.y)
            if (q) forgetMiss(itemOf(q))
          } else {
            // Kept to go over when the race is done. The bird has not moved since it crossed, so its height is still its answer.
            const key = o.saveKey ?? o.missKey
            if (q && key) noteMiss(key, { chose: q.options[laneAt(b.y, q.options.length)], phrase })
            if (q) {
              // It is kept for another day, and comes round again later in this race.
              rememberMiss(itemOf(q))
              this.course.askAgain(b.gates - 1)
            }
            // A wrong answer knocks the bird down, like hitting a gate.
            felt('crash')
            o.fx.feathers(b.x, b.y, BIRDS[o.roster[o.meIndex].kind % BIRDS.length].feathers)
          }
        } else if (e === 'gate') {
          // A gate that also earns a feather plays the feather's sound alone, and praise has its own.
          if (!this.gateCheer(b, now) && !this.events.includes('feather')) felt('gate')
          o.fx.sparkle(b.x - 20, b.y)
        } else if (e === 'crash') {
          felt('crash')
          o.fx.feathers(b.x, b.y, BIRDS[o.roster[o.meIndex].kind % BIRDS.length].feathers)
          if (o.mode === 'solo') this.endAt = now + 1000
        } else if (e === 'respawn') {
          felt('back')
          if (now - this.cheerAt > CHEER_GAP_MS) this.cheer('Shake it off!', now, false)
        }
        else if (e === 'feather' || e === 'seed') {
          if (b.took >= 0) this.taken.add(b.took)
          felt('pick')
          o.fx.sparkle(b.x, b.y)
          o.fx.sparkle(b.x + 10, b.y - 8)
        } else if (e === 'saved') {
          felt('saved')
          this.cheer('Close one!', now, false)
          o.fx.feathers(b.x, b.y, ['#ffffff', '#ffd45e'])
        } else if (e === 'burst') felt('go')
        else if (e === 'finish') {
          this.finishMs = Math.max(1, now - o.startAt)
          felt('finish')
          birdCall(o.roster[o.meIndex].kind, false, 0.65)
          this.lastSend = 0
          this.save(b)
          o.onFinish?.(this.finishMs)
        }
      }
    }
    if (b.boost > 0 && b.state === 'fly' && Math.random() < 0.5) o.fx.sparkle(b.x - 26, b.y)
    if (o.mode === 'race') this.findPlace(b, now)
    if (this.endAt && now >= this.endAt && !this.ended) {
      this.ended = true
      o.onSoloEnd?.(b.gates)
    }
    if (o.link && now - this.lastSend >= SEND_MS) {
      this.lastSend = now
      o.link.sendPos(o.raceId, { x: b.x, y: b.y, vy: b.vy, gates: b.gates, state: stateCode(b), crashes: b.crashes, finishMs: this.finishMs, at: now - o.startAt, score: b.score })
    }
    if (o.saveKey && now - this.lastSave >= SAVE_MS) {
      this.lastSave = now
      this.save(b)
    }
  }

  /** Puts a word of praise on the screen, with its sound unless the moment already has one. */
  private cheer(text: string, now: number, sound: boolean | 'soft' = true): void {
    this.flash = text
    this.flashUntil = now + PLACE_FLASH_MS
    this.cheerAt = now
    say(text)
    if (sound === 'soft') sfx('back')
    else if (sound) felt('cheer')
  }

  /** How the race stands for this bird, in a few words: level with another, out in front, or behind. */
  private standing(b: Bird): [string, boolean] | null {
    if (this.o.mode !== 'race' || !this.place) return null
    const at = performance.now()
    let level = false
    let flying = 0
    this.remote.forEach((list, i) => {
      if (i === this.o.meIndex) return
      const s = this.remoteAt(list, at)
      if (!s || s.state !== 1) return
      flying += 1
      if (Math.abs(s.x - b.x) < LEVEL) level = true
    })
    if (level) return ['Neck and neck!', true]
    if (this.place === 1) return flying > 0 ? ['Out in front!', true] : null
    return this.place === this.o.roster.length ? ["Don't give up!", false] : ['Catch them up!', false]
  }

  /** Praise for the gate just passed, if it earned any. Returns whether it did. */
  private gateCheer(b: Bird, now: number): boolean {
    const o = this.o
    // In a grammar race the course has a gate after every question, so it is twice as long as the number asked.
    const total = this.course.total
    let text: string | null = null
    if (total !== null && b.gates === total - 1) text = 'Last gate!'
    else if (o.mode === 'solo' && o.best !== null && o.best > 0 && b.gates === o.best + 1) text = 'New best!'
    else if (b.clean > 0 && b.clean % 10 === 0) text = b.clean >= 30 ? 'Flawless!' : b.clean === 20 ? 'Unstoppable!' : 'On a roll!'
    else if (b.clean === 5) text = 'Keep it up!'
    else if (total !== null && b.gates === Math.floor(total / 2)) text = 'Halfway!'
    else if (this.course.gate(b.gates - 1)?.narrow && now - this.cheerAt > CHEER_GAP_MS) text = 'Threaded it!'
    else if (now - this.cheerAt > STANDING_GAP_MS && now - o.startAt > STANDING_FROM_MS) {
      // Nothing else to say for a while: how the race stands.
      const s = this.standing(b)
      if (!s) return false
      this.cheer(s[0], now, s[1] || 'soft')
      return s[1]
    }
    if (!text) return false
    this.cheer(text, now)
    return true
  }

  /** Takes this bird's place from the host, and notes when it gains or loses one. */
  private findPlace(b: Bird, now: number): void {
    // Once home, the results say who beat whom.
    const seen = b.state === 'done' || b.state === 'ready' ? 0 : this.hostPlace
    if (!seen) {
      this.place = 0
      this.seeming = 0
      return
    }
    if (seen !== this.seeming) {
      this.seeming = seen
      this.seemingSince = now
    }
    if (seen === this.place || (this.place && now - this.seemingSince < PLACE_SETTLE_MS)) return
    if (this.place && b.state === 'fly' && this.course.quiz < 0) {
      if (seen === 1) this.cheer("You're in front!", now)
      else {
        this.flash = `${seen < this.place ? 'Up' : 'Down'} to ${ORDINALS[seen - 1] ?? seen}`
        this.flashUntil = now + PLACE_FLASH_MS
      }
    }
    this.place = seen
  }

  /** What the question card shows: the one just answered, filled in, and then the one coming up. */
  private card(gates: number, now: number): Hud['card'] {
    // The next question shows while the bird is still on its way through the gate before it.
    const next = this.course.question(gates) ?? this.course.question(gates + 1)
    const longest = (q: Question) => q.options.reduce((a, o) => (o.length > a.length ? o : a), '')
    const lanes = next?.options.length ?? this.answered?.q.options.length ?? 3
    const a = this.answered
    if (a && now < a.until) return { text: a.q.text, slot: longest(a.q), fill: a.q.options[a.q.answer], right: a.right, lanes }
    return next ? { text: next.text, slot: longest(next), fill: null, right: false, lanes } : null
  }

  frame(dt: number, view: View): Frame {
    const o = this.o
    const now = Date.now()
    const b = this.bird
    if (b && !this.destroyed) this.advance(b, dt, now)

    const birds: BirdDraw[] = []
    const at = performance.now() - LAG_MS
    const finishX = this.course.finishX
    const strip = o.mode === 'race' && finishX ? [] as { kind: number; p: number; me: boolean }[] : null
    let leadX = 0
    let leadGates = 0
    o.roster.forEach((r, i) => {
      if (i === o.meIndex) return
      const s = this.remoteAt(this.remote[i], at)
      if (!s) {
        birds.push({ kind: r.kind, hat: r.hat, x: START_X, y: startY(i), vy: 0, state: 0, shield: false, name: r.name, plain: o.same })
        strip?.push({ kind: r.kind, p: 0, me: false })
        return
      }
      // Another bird reaching the garland is heard, faintly.
      if (s.state === 1) this.flying.add(i)
      else if (s.state === 3 && this.flying.delete(i)) birdCall(r.kind, true)
      leadX = Math.max(leadX, s.x)
      leadGates = Math.max(leadGates, s.gates)
      birds.push({ kind: r.kind, hat: r.hat, x: s.x, y: s.y, vy: s.vy, state: s.state, shield: s.shield, wind: s.wind && s.state === 1, name: r.name, plain: o.same })
      strip?.push({ kind: r.kind, p: finishX ? s.x / finishX : 0, me: false })
    })
    if (b) {
      birds.push({ kind: o.roster[o.meIndex].kind, hat: o.roster[o.meIndex].hat, x: b.x, y: b.y, vy: b.vy, state: stateCode(b), shield: b.shield > 0, wind: b.wind && b.state === 'fly', me: true, plain: o.same })
      strip?.push({ kind: o.roster[o.meIndex].kind, p: finishX ? b.x / finishX : 0, me: true })
    }

    // The camera keeps this bird (or, when watching, the leader) a third of the way across.
    const focus = b ? (b.state === 'crash' ? b.crashX : b.x) : leadX
    const target = focus - Math.min(view.w * 0.3, 280)
    this.camX = this.camX === null ? target : this.camX + (target - this.camX) * (1 - Math.exp(-dt * 12))

    // Feathers and seeds near the screen that this bird (or, when watching, nobody) has taken yet.
    const items: Item[] = []
    if (this.course.items) {
      for (let i = Math.max(0, (b ? b.nextItem : leadGates) - 3), n = 0; n < 10; i++, n++) {
        const it = this.course.item(i)
        if (!it || it.x > this.camX + view.w + 40) break
        if (it.kind !== 0 && it.x > this.camX - 40 && !this.taken.has(i)) items.push(it)
      }
    }

    let call: string | null = null
    let note: string | null = null
    if (o.mode === 'race') {
      const left = o.startAt - now
      if (left > 0) {
        const n = Math.ceil(left / 1000)
        if (n <= 3) {
          call = String(n)
          note = this.course.theme.name + (this.weather ? `, ${WEATHER[this.weather]}` : '')
          if (n < this.lastCount) sfx('tick')
        }
        this.lastCount = n
      } else if (left > -700) call = 'Go!'
    } else if (b && b.state === 'ready') call = 'Tap!'

    const gates = b ? b.gates : leadGates
    const quiz = this.course.quiz >= 0
    // Everyone's right answers so far, best first.
    const scores = quiz
      ? o.roster
          .map((r, i) => {
            const list = this.remote[i]
            return { name: r.name, me: i === o.meIndex, score: i === o.meIndex && b ? b.score : (list[list.length - 1]?.score ?? 0) }
          })
          .sort((x, y) => y.score - x.score)
      : null
    const day = finishX ? Math.max(0, Math.min(1, focus / finishX)) : Math.min(1, gates / 40)
    return {
      camX: this.camX,
      day,
      course: this.course,
      birds,
      weather: this.weather,
      clock: o.mode === 'race' ? Math.max(0, now - o.startAt) / 1000 : (b?.clock ?? 0),
      items,
      hud: {
        gates: quiz ? Math.ceil(gates / 2) : gates,
        total: o.gates,
        card: this.card(gates, now),
        scores,
        best: o.mode === 'solo' ? o.best : null,
        strip,
        call,
        note,
        feather: b !== null && b.feather,
        seed: b !== null && b.seed,
        boost: b !== null && b.boost > 0,
        wind: b !== null && b.wind && b.state === 'fly',
        place: b && this.place ? `${ORDINALS[this.place - 1] ?? this.place} of ${o.roster.length}` : null,
        flash: now < this.flashUntil ? this.flash : null,
        wait: b && b.state === 'crash' ? Math.max(0, b.timer / (b.penalty || flightType(b.kind).penalty)) : null,
        waitAt: b ? { x: b.crashX, y: b.y } : null,
      },
    }
  }
}

export function clearSavedRun(): void {
  safeStorageRemove(RUN_KEY, 'session')
}
