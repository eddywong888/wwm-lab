import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import { Course, START_X, SURPRISE, THEMES } from '../game/course.ts'
import { isHat } from '../game/hats.ts'
import { isQuiz } from '../game/quiz.ts'
import { flightType, newBird, minFinishMs, startY, step, PLAIN, SPEED, STEP, TOP_SPEED, WIND_SPEED } from '../game/physics.ts'
import type { Bird, FlightEvent } from '../game/physics.ts'
import { botFlaps, newBrain } from '../game/bot.ts'
import type { BotBrain, BotLevel } from '../game/bot.ts'
import { rank } from '../game/race.ts'
import { randomSeed, seeded } from '../game/rng.ts'
import { BIRD_COUNT, COUNTDOWN_MS, GATE_CHOICES, GRACE_MS, MAX_PLAYERS, MIN_PLAYERS, SERIES_CHOICES } from '../game/types.ts'
import type { BirdListener, BirdRow, Match, Phase, PlayerInfo, PosReport, RaceSetup, RoomLink, RoomView, Standing } from '../game/types.ts'
import type { HostMessage, RejectReason } from './protocol.ts'
import { isReaction, ReactionFeed } from './reactions.ts'
import type { Reaction } from './reactions.ts'
import { generateCode, hostPeerId, isBird, parseGuestMessage, PROTO, randomId, safeStorageGet, safeStorageRemove, safeStorageSet } from './protocol.ts'

const SAVE_KEY = 'wwmlab-wingit-host'
/** A player's reactions closer together than this are dropped. */
const REACT_GAP_MS = 700
/** A guest that sends heartbeats and then goes quiet for this long is treated as dropped. */
const STALE_MS = 8000
const SWEEP_MS = 2000
const ID_RETRY_MS = 2000
const ID_RETRY_MAX = 6
/** How often every bird's position goes out to every device. */
const RELAY_MS = 80
/** How often a race in progress is written down, so it survives the host reloading the page. */
const SAVE_EVERY = 12
/** After such a reload the race is not ended for this long while guests are still finding the room again. */
const REJOIN_MS = 20000
const REOPEN_MS = 30000
/** The bird in last place gets the catch-up wind once it is this far behind the next one, and keeps it until it is this close. */
const WIND_ON = 400
const WIND_OFF = 150
/** Places are not counted until the birds have had this long to spread out. */
const SETTLE_MS = 3000
/** How far ahead one bird must be of another to count as leading it. */
const LEAD = 60
/** Two birds closer than this are level, and share a place on the screen. */
const LEVEL = 20
const PLACES_FROM_MS = 1500
/** In a grammar race the questions still ahead of a slow bird are worth points, so the others wait longer for it. */
const QUIZ_GRACE_MS = 45000
/** A report older than this says too little about where a bird is now. */
const FRESH_MS = 400
const BOT_NAMES = ['Mei', 'Arjun', 'Sofia', 'Kenji', 'Zara', 'Omar', 'Lena', 'Ravi']

export type HostStatus = 'connecting' | 'open' | 'error'

export interface HostSnapshot {
  code: string
  status: HostStatus
  error: string | null
  view: RoomView
  reactions: Reaction[]
  /** When the birds take off, on this device's clock, or null outside a race. */
  startAt: number | null
}

interface HostState {
  phase: Phase
  players: PlayerInfo[]
  gates: number
  same?: boolean
  series?: number
  theme?: number
  items?: boolean
  wind?: boolean
  quiz?: number
  match?: Match | null
  race: RaceSetup | null
  startAt: number
  results: Standing[] | null
}

/** A race in progress, as it is written down for a reload. */
interface SavedRace {
  tracks: [string, Track][]
  bots: [string, { bird: Bird; steps: number; offset: number; reaim: number; asleep: number }][]
  firstDoneAt: number
  relayCount: number
  /** Players who walked out of this race. */
  gone?: string[]
}

export interface SavedHost {
  code: string
  state: HostState
  hostPlayerId: string
  live?: SavedRace
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function validRace(state: HostState, live: SavedRace | undefined): live is SavedRace {
  const race = state.race
  if (state.phase !== 'race' || !race || !live || !Array.isArray(race.roster) || !num(race.seed) || !num(race.gates) || !num(state.startAt)) return false
  if (!Array.isArray(live.tracks) || !Array.isArray(live.bots) || !num(live.firstDoneAt) || !num(live.relayCount)) return false
  const tracks = new Map(live.tracks)
  const bots = new Map(live.bots)
  return race.roster.every((id) => {
    const t = tracks.get(id)
    if (!t || !num(t.x) || !num(t.y) || !num(t.vy) || !num(t.gates) || !num(t.state) || !num(t.crashes)) return false
    const p = state.players.find((x) => x.id === id)
    if (!p?.isBot) return true
    const b = bots.get(id)
    return !!b && !!b.bird && num(b.bird.x) && num(b.bird.y) && num(b.bird.vy) && num(b.bird.gates) && num(b.steps)
  })
}

/** What the host knows about one bird in the current race. */
interface Track {
  x: number
  y: number
  vy: number
  gates: number
  state: number
  crashes: number
  shield: boolean
  finishMs: number | null
  /** The newest report number seen, so late arrivals are ignored. */
  n: number
  /** The catch-up wind is behind it. */
  wind?: boolean
  /** The worst place it has held in this race. */
  worst?: number
  /** Its place now, or 0 when there is none to show. */
  place?: number
  /** When it last reported, on the host's clock. */
  at?: number
  /** Right answers so far, in a grammar race. */
  score?: number
  /** The race time that report was sent at, by the sender's reckoning. */
  sent?: number
}

interface BotPilot {
  bird: Bird
  brain: BotBrain
  steps: number
}

export class HostRoom implements RoomLink {
  private code: string
  private state: HostState
  private readonly hostPlayerId: string
  private readonly resumed: boolean
  private peer: Peer | null = null
  private status: HostStatus = 'connecting'
  private error: string | null = null
  private idRetries = 0
  private destroyed = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  /** Heartbeats: when each connection was last heard from. Only connections that send them are listed. */
  private readonly lastSeen = new Map<DataConnection, number>()
  private readonly sweep: ReturnType<typeof setInterval>
  private readonly relay: ReturnType<typeof setInterval>
  private readonly conns = new Map<string, DataConnection>()
  private readonly connPlayer = new Map<DataConnection, string>()
  /** A second, faster channel per guest that carries only positions. */
  private readonly posConns = new Map<string, DataConnection>()
  private readonly listeners = new Set<() => void>()
  private readonly feed = new ReactionFeed(() => this.commit())
  private readonly lastReact = new Map<string, number>()
  private snapshot: HostSnapshot

  // The race in progress.
  private course: Course | null = null
  private readonly tracks = new Map<string, Track>()
  private readonly bots = new Map<string, BotPilot>()
  /** Players who walked out mid-race; they are taken off the list when it ends. */
  private readonly gone = new Set<string>()
  private firstDoneAt = 0
  private relayCount = 0
  /** When this page took a race over from the one before it, or 0. */
  private resumeAt = 0
  private openAt = 0
  /** Guests heard from since that takeover: their word on where their bird is counts again. */
  private readonly heard = new Set<string>()
  private birdListener: BirdListener | null = null

  constructor(hostName: string, bird: number, resume?: SavedHost, hat = 0) {
    if (resume) {
      this.code = resume.code
      this.hostPlayerId = resume.hostPlayerId
      this.resumed = true
      const s = resume.state
      // Guests must re-attach with hello; until then they are offline. A race the reload cut into
      // carries on if it was written down; otherwise the room goes back to the lobby.
      const racing = HostRoom.raceInProgress(resume)
      this.state = {
        ...s,
        // A room saved by an older page may hold a number that now means another quiz, or none.
        quiz: s.quiz !== undefined && isQuiz(s.quiz) ? s.quiz : -1,
        phase: s.phase === 'race' && !racing ? 'lobby' : s.phase,
        players: s.players.map((p) => (p.isBot || p.id === this.hostPlayerId ? p : { ...p, connected: false })),
      }
      if (racing) this.restoreRace(resume.live as SavedRace)
    } else {
      this.code = generateCode()
      this.hostPlayerId = randomId()
      this.resumed = false
      this.state = {
        phase: 'lobby',
        players: [{ id: this.hostPlayerId, name: hostName, isBot: false, connected: true, bird, hat, wins: 0, skill: 1 }],
        gates: GATE_CHOICES[1],
        race: null,
        startAt: 0,
        results: null,
      }
    }
    this.snapshot = this.buildSnapshot()
    this.persist()
    this.createPeer()
    this.sweep = setInterval(() => this.dropQuiet(), SWEEP_MS)
    this.relay = setInterval(() => this.tick(), RELAY_MS)
  }

  static loadSaved(): SavedHost | null {
    const raw = safeStorageGet(SAVE_KEY, 'session')
    if (!raw) return null
    try {
      const v = JSON.parse(raw) as SavedHost
      if (typeof v.code === 'string' && typeof v.hostPlayerId === 'string' && v.state && Array.isArray(v.state.players)) {
        return v
      }
    } catch {
      /* corrupt */
    }
    return null
  }

  /** Whether a saved room was in the middle of a race that can still be picked up. */
  static raceInProgress(saved: SavedHost): boolean {
    try {
      const s = saved.state
      if (!validRace(s, saved.live)) return false
      if (!s.players.every((p) => p && typeof p.id === 'string')) return false
      const elapsed = Date.now() - s.startAt
      const r = s.race as RaceSetup
      return elapsed < r.gates * ((r.quiz ?? -1) >= 0 ? 2 : 1) * 5000 + 90000
    } catch {
      // A damaged save: the room can still be reopened in its lobby, or discarded.
      return false
    }
  }

  private restoreRace(live: SavedRace): void {
    const race = this.state.race as RaceSetup
    this.course = new Course(race.seed, race.gates, race.theme, race.items, true, race.quiz ?? -1)
    for (const [id, t] of live.tracks) this.tracks.set(id, { ...t, n: -1 })
    for (const [id, b] of live.bots) {
      const p = this.state.players.find((x) => x.id === id)
      if (!p?.isBot) continue
      const brain = newBrain(p.skill, seeded(randomSeed()))
      brain.offset = num(b.offset) ? b.offset : 0
      brain.reaim = num(b.reaim) ? b.reaim : 0
      brain.asleep = num(b.asleep) ? b.asleep : 0
      this.bots.set(id, { bird: { ...newBird(3), ...b.bird, kind: race.same ? PLAIN : p.bird }, brain, steps: b.steps })
    }
    this.firstDoneAt = live.firstDoneAt
    if (Array.isArray(live.gone)) for (const id of live.gone) if (typeof id === 'string') this.gone.add(id)
    // Guests ignore position sets numbered at or below the last one they saw.
    this.relayCount = live.relayCount + 1000
    this.resumeAt = Date.now()
  }

  static clearSaved(): void {
    safeStorageRemove(SAVE_KEY, 'session')
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): HostSnapshot => this.snapshot

  // ---------- public host controls ----------

  addBot(): void {
    if (this.state.phase === 'race' || this.state.players.length >= MAX_PLAYERS) return
    const used = new Set(this.state.players.map((p) => p.name))
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.state.players.length}`
    const bots = this.state.players.filter((p) => p.isBot).length
    const skill = ([1, 0, 2] as BotLevel[])[bots % 3]
    const bot: PlayerInfo = { id: 'bot' + randomId(10), name, isBot: true, connected: true, bird: this.freeBird(0), wins: 0, skill }
    this.setState({ ...this.state, players: [...this.state.players, bot] })
  }

  /** Steps a bot through easy, normal and sharp. */
  cycleBotSkill(id: string): void {
    if (this.state.phase === 'race') return
    this.setState({
      ...this.state,
      players: this.state.players.map((p) => (p.id === id && p.isBot ? { ...p, skill: ((p.skill + 1) % 3) as BotLevel } : p)),
    })
  }

  removePlayer(id: string): void {
    if (id === this.hostPlayerId || this.state.phase === 'race') return
    if (!this.state.players.some((p) => p.id === id)) return
    const conn = this.conns.get(id)
    if (conn) {
      this.send(conn, { t: 'reject', reason: 'bad-request' })
      this.detach(conn)
    }
    this.setState({ ...this.state, players: this.state.players.filter((p) => p.id !== id) })
  }

  setGates(gates: number): void {
    if (this.state.phase === 'race' || !(GATE_CHOICES as readonly number[]).includes(gates)) return
    this.setState({ ...this.state, gates })
  }

  /** Whether every bird flies the same way, or each its own. */
  setSame(same: boolean): void {
    if (this.state.phase === 'race' || (this.state.same === true) === same) return
    this.setState({ ...this.state, same })
  }

  setSeries(series: number): void {
    if (this.state.phase !== 'lobby' || !(SERIES_CHOICES as readonly number[]).includes(series)) return
    this.setState({ ...this.state, series, match: null })
  }

  /** A course theme, or SURPRISE for a different one each race. */
  setTheme(theme: number): void {
    if (this.state.phase === 'race' || !Number.isInteger(theme) || theme < 0 || theme > SURPRISE) return
    this.setState({ ...this.state, theme })
  }

  setItems(items: boolean): void {
    if (this.state.phase === 'race') return
    this.setState({ ...this.state, items })
  }

  setWind(wind: boolean): void {
    if (this.state.phase === 'race') return
    this.setState({ ...this.state, wind })
  }

  /** A quiz for the next race (topic and level in one number, see quiz.ts), or -1 for an ordinary race of gates. */
  setQuiz(quiz: number): void {
    if (this.state.phase === 'race' || (quiz !== -1 && !isQuiz(quiz))) return
    this.setState({ ...this.state, quiz })
  }

  setBird(bird: number): void {
    this.birdFor(this.hostPlayerId, bird)
  }

  setHat(hat: number): void {
    this.hatFor(this.hostPlayerId, hat)
  }

  react(emoji: string): void {
    this.reactFor(this.hostPlayerId, emoji)
  }

  start(): void {
    if (this.state.phase === 'race' || this.state.players.length < MIN_PLAYERS) return
    const players = this.state.players
    const s = this.state
    // A series runs until somebody has won it, or the host changes its length.
    const series = s.series ?? 1
    const match: Match | null = s.match && !s.match.over && s.match.of === series ? s.match : series > 1 ? { of: series, wins: {}, names: {}, over: false } : null
    let theme = s.theme ?? 0
    if (theme >= THEMES.length) {
      // Surprise: any theme but the one just flown.
      const last = s.race?.theme ?? -1
      do theme = Math.floor(Math.random() * THEMES.length)
      while (theme === last)
    }
    const quiz = s.quiz ?? -1
    const race: RaceSetup = {
      id: (this.state.race?.id ?? 0) + 1,
      seed: randomSeed(),
      gates: this.state.gates,
      // A grammar race is about the answers: every bird flies alike, with nothing to pick up and no wind.
      same: this.state.same === true || quiz >= 0,
      theme,
      items: this.state.items !== false && quiz < 0,
      wind: this.state.wind !== false && quiz < 0,
      quiz,
      roster: players.map((p) => p.id),
    }
    this.course = new Course(race.seed, race.gates, race.theme, race.items, true, race.quiz)
    this.tracks.clear()
    this.bots.clear()
    this.gone.clear()
    this.firstDoneAt = 0
    players.forEach((p, place) => {
      this.tracks.set(p.id, { x: START_X, y: startY(place), vy: 0, gates: 0, state: 0, crashes: 0, shield: false, finishMs: null, n: -1 })
      if (p.isBot) this.bots.set(p.id, { bird: newBird(place, race.same ? PLAIN : p.bird), brain: newBrain(p.skill, seeded(randomSeed())), steps: 0 })
    })
    this.setState({ ...this.state, phase: 'race', race, match, startAt: Date.now() + COUNTDOWN_MS, results: null })
  }

  backToLobby(): void {
    if (this.state.phase !== 'results') return
    // A series in progress is kept, so the host can add a bot or change the course mid-series.
    this.setState({ ...this.state, phase: 'lobby', results: null, match: this.state.match?.over ? null : this.state.match })
  }

  /** The host's own bird reports through here, the same way a guest's does over the network. */
  sendPos(raceId: number, p: PosReport): void {
    this.report(this.hostPlayerId, raceId, Number.MAX_SAFE_INTEGER, p)
  }

  setBirdListener(fn: BirdListener | null): void {
    this.birdListener = fn
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    clearInterval(this.sweep)
    clearInterval(this.relay)
    this.lastSeen.clear()
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.feed.clear()
    for (const c of [...this.conns.values(), ...this.posConns.values()]) {
      try {
        c.close()
      } catch {
        /* ignore */
      }
    }
    this.conns.clear()
    this.posConns.clear()
    this.connPlayer.clear()
    try {
      this.peer?.destroy()
    } catch {
      /* ignore */
    }
    this.peer = null
    HostRoom.clearSaved()
    this.listeners.clear()
    this.birdListener = null
  }

  // ---------- state plumbing ----------

  private viewFor(youId: string): RoomView {
    const s = this.state
    return {
      roomCode: this.code,
      youId,
      hostId: this.hostPlayerId,
      phase: s.phase,
      players: s.players,
      gates: s.gates,
      same: s.same === true,
      series: s.series ?? 1,
      theme: s.theme ?? 0,
      items: s.items !== false,
      wind: s.wind !== false,
      quiz: s.quiz ?? -1,
      match: s.match ? { ...s.match, names: s.match.names ?? {} } : null,
      race: s.race,
      results: s.results,
    }
  }

  private buildSnapshot(): HostSnapshot {
    return {
      code: this.code,
      status: this.status,
      error: this.error,
      view: this.viewFor(this.hostPlayerId),
      reactions: this.feed.list,
      startAt: this.state.phase === 'race' ? this.state.startAt : null,
    }
  }

  /** The lowest-numbered bird nobody in the room is flying, starting the search at `wanted`. */
  private freeBird(wanted: number, except?: string): number {
    const used = new Set(this.state.players.filter((p) => p.id !== except).map((p) => p.bird))
    for (let i = 0; i < BIRD_COUNT; i++) {
      const b = (wanted + i) % BIRD_COUNT
      if (!used.has(b)) return b
    }
    return wanted
  }

  /** A hat only changes how a bird looks, so it can be changed at any time; a race under way keeps the hats it started with. */
  private hatFor(playerId: string, hat: number): void {
    if (!isHat(hat) || !this.state.players.some((p) => p.id === playerId && (p.hat ?? 0) !== hat)) return
    this.setState({ ...this.state, players: this.state.players.map((p) => (p.id === playerId ? { ...p, hat } : p)) })
  }

  private birdFor(playerId: string, bird: number): void {
    if (this.state.phase === 'race' || !isBird(bird)) return
    if (this.state.players.some((p) => p.id !== playerId && p.bird === bird)) return
    this.setState({ ...this.state, players: this.state.players.map((p) => (p.id === playerId ? { ...p, bird } : p)) })
  }

  /** Shows a reaction on every device. Unknown emoji and bursts from one player are dropped. */
  private reactFor(playerId: string, emoji: string): void {
    if (this.destroyed || !isReaction(emoji)) return
    if (!this.state.players.some((p) => p.id === playerId)) return
    const now = Date.now()
    if (now - (this.lastReact.get(playerId) ?? 0) < REACT_GAP_MS) return
    this.lastReact.set(playerId, now)
    for (const conn of this.conns.values()) this.send(conn, { t: 'react', playerId, emoji })
    this.feed.add(playerId, emoji)
  }

  private commit(): void {
    if (this.destroyed) return
    this.snapshot = this.buildSnapshot()
    for (const l of [...this.listeners]) l()
  }

  private setState(next: HostState): void {
    if (this.destroyed || next === this.state) return
    this.state = next
    this.persist()
    this.broadcast()
    this.commit()
  }

  private setConnected(id: string, connected: boolean): void {
    const p = this.state.players.find((x) => x.id === id)
    if (!p || p.connected === connected) return
    this.setState({ ...this.state, players: this.state.players.map((x) => (x.id === id ? { ...x, connected } : x)) })
  }

  private persist(): void {
    const saved: SavedHost = { code: this.code, state: this.state, hostPlayerId: this.hostPlayerId }
    if (this.state.phase === 'race' && this.course) {
      saved.live = {
        tracks: [...this.tracks],
        bots: [...this.bots].map(([id, b]) => [id, { bird: b.bird, steps: b.steps, offset: b.brain.offset, reaim: b.brain.reaim, asleep: b.brain.asleep }]),
        firstDoneAt: this.firstDoneAt,
        relayCount: this.relayCount,
        gone: [...this.gone],
      }
    }
    safeStorageSet(SAVE_KEY, JSON.stringify(saved), 'session')
  }

  private send(conn: DataConnection, msg: HostMessage): void {
    try {
      if (conn.open) conn.send(msg)
    } catch {
      /* connection gone */
    }
  }

  private stateMessage(pid: string): HostMessage {
    return { t: 'state', view: this.viewFor(pid), elapsed: this.state.phase === 'race' ? Date.now() - this.state.startAt : null, v: PROTO }
  }

  private broadcast(): void {
    for (const [pid, conn] of this.conns) this.send(conn, this.stateMessage(pid))
  }

  // ---------- the race ----------

  /** Takes one device's report about its own bird, keeping only what is believable. */
  private report(pid: string, raceId: number, n: number, p: PosReport): void {
    const race = this.state.race
    const course = this.course
    if (this.state.phase !== 'race' || !race || !course || raceId !== race.id) return
    const t = this.tracks.get(pid)
    if (!t || n <= t.n || t.finishMs !== null) return
    if (n !== Number.MAX_SAFE_INTEGER) t.n = n
    t.at = Date.now()
    t.sent = p.at
    if (this.resumeAt) this.heard.add(pid)
    const elapsed = Date.now() - this.state.startAt
    const finishX = course.finishX as number
    // Nobody can be further along than flying flat out since take-off allows.
    // Only a burst or the catch-up wind can beat the common speed, and they add up.
    const flyer = this.state.players.find((x) => x.id === pid)
    const top = (!race.same && flyer && flightType(flyer.bird).special === 'burst' ? TOP_SPEED : SPEED) * (race.wind ? WIND_SPEED : 1)
    const maxX = START_X + top * (Math.max(0, elapsed) / 1000) + SPEED * 1.5
    const x = Math.max(START_X, Math.min(p.x, maxX, finishX + 3000))
    const total = course.total as number
    let gates = Math.max(0, Math.min(Math.floor(p.gates), total))
    while (gates > 0 && (course.gate(gates - 1)?.x ?? 0) > x) gates -= 1
    t.x = x
    t.y = Math.max(-50, Math.min(p.y, 800))
    t.vy = Math.max(-2000, Math.min(p.vy, 2000))
    t.gates = Math.max(t.gates, gates)
    t.crashes = Math.max(t.crashes, Math.min(Math.floor(p.crashes), 9999))
    // A score can never be more than the questions passed, which are every other gate from the first.
    if (course.quiz >= 0) t.score = Math.max(t.score ?? 0, Math.min(Math.floor(p.score) || 0, Math.ceil(t.gates / 2)))
    t.state = p.state === 0 || p.state === 2 ? p.state : 1
    t.shield = false
    if (p.state === 3 && t.gates >= total && x >= finishX - 2) {
      t.state = 3
      t.finishMs = Math.max(minFinishMs(course, top), Math.min(p.finishMs, elapsed + 500))
      if (!this.firstDoneAt) this.firstDoneAt = Date.now()
    }
  }

  private flyBots(elapsed: number): void {
    const course = this.course as Course
    const events: FlightEvent[] = []
    const due = Math.floor(elapsed / 1000 / STEP)
    for (const [id, bot] of this.bots) {
      const t = this.tracks.get(id)
      if (!t) continue
      const b = bot.bird
      if (b.state === 'ready') {
        b.state = 'fly'
        b.vy = -300
      }
      // If this tab was held up, catch the bots up, but not by more than ten seconds at once.
      let budget = 600
      while (bot.steps < due && budget-- > 0) {
        b.clock = bot.steps * STEP
        if (b.state !== 'done') {
          step(b, course, b.state === 'fly' && botFlaps(b, course, bot.brain), false, events)
          if ((b.state as string) === 'done') {
            t.finishMs = (bot.steps + 1) * STEP * 1000
            if (!this.firstDoneAt) this.firstDoneAt = Date.now()
          }
        } else step(b, course, false, false, events)
        bot.steps += 1
      }
      t.x = b.x
      t.y = b.y
      t.vy = b.vy
      t.gates = b.gates
      t.crashes = b.crashes
      t.score = b.score
      t.shield = b.shield > 0
      t.state = b.state === 'crash' ? 2 : b.state === 'done' ? 3 : 1
    }
  }

  /**
   * Works out who is where: each bird's place, the worst place it has held, and whether the
   * catch-up wind is behind it. The wind goes to the last bird still in the race once it has fallen
   * well behind the next one. A bird the host has not heard from lately is judged on nothing: its
   * place on record is old, so it earns no wind and no worst place from it.
   */
  private placeBirds(now: number, elapsed: number, race: RaceSetup): void {
    const players = this.state.players
    const finishX = (this.course as Course).finishX as number
    const birds = race.roster.map((id) => {
      const t = this.tracks.get(id) as Track
      const p = players.find((x) => x.id === id)
      const bot = p?.isBot === true
      const present = !!p && (bot || p.connected)
      const age = bot ? 0 : now - (t.at ?? 0)
      // How long ago the bird was where it said, journey included, within reason.
      const since = Math.max(age, Math.min(elapsed - (t.sent ?? elapsed), 800))
      const fresh = present && (bot || (age < FRESH_MS && (!this.resumeAt || id === this.hostPlayerId || this.heard.has(id))))
      const done = t.finishMs !== null
      // A person's bird has flown on a little since it last reported. Past the garland nothing counts.
      const x = done ? finishX : Math.min(finishX, t.x + (fresh && t.state === 1 ? (SPEED * since) / 1000 : 0))
      return { t, present, fresh, done, x }
    })
    const ahead = (e: (typeof birds)[number], margin: number, known: boolean) =>
      birds.filter((o) => o !== e && (!known || o.done || o.fresh) && (o.done || o.x > e.x + margin)).length
    const quiz = race.quiz >= 0
    for (const e of birds) {
      if (quiz) {
        // In a grammar race everyone flies level: the place is by right answers.
        e.t.place = !e.done && elapsed > PLACES_FROM_MS ? birds.filter((o) => (o.t.score ?? 0) > (e.t.score ?? 0)).length + 1 : 0
        continue
      }
      e.t.place = !e.done && elapsed > PLACES_FROM_MS ? ahead(e, LEVEL, false) + 1 : 0
      if (!e.done && e.fresh && elapsed > SETTLE_MS) e.t.worst = Math.max(e.t.worst ?? 0, ahead(e, LEAD, true) + 1)
    }
    // Birds whose players have gone are not chased and get no help.
    const present = birds.filter((e) => e.present).sort((a, b) => Number(b.done) - Number(a.done) || b.x - a.x)
    // The wind is for the last bird the host can vouch for. One it has lost touch with for a moment
    // keeps what it had, so a late report does not cost it the wind.
    const known = present.filter((e) => e.fresh && !e.done)
    const last = known[known.length - 1]
    for (const e of birds) if (e !== last && (e.fresh || e.done || !race.wind)) e.t.wind = false
    if (last) {
      const next = present[present.indexOf(last) - 1]
      last.t.wind = race.wind && elapsed > 0 && !!next && next.x - last.x > (last.t.wind ? WIND_OFF : WIND_ON)
    }
    for (const [id, bot] of this.bots) bot.bird.wind = this.tracks.get(id)?.wind === true
  }

  /** Runs a dozen times a second: flies the bots, tells everyone where every bird is, and ends the race. */
  private tick(): void {
    const race = this.state.race
    if (this.destroyed || this.state.phase !== 'race' || !race || !this.course) return
    const now = Date.now()
    const elapsed = now - this.state.startAt
    if (elapsed >= 0) this.flyBots(elapsed)
    this.placeBirds(now, elapsed, race)

    const players = this.state.players
    const rows: BirdRow[] = race.roster.map((id, i) => {
      const t = this.tracks.get(id) as Track
      const p = players.find((x) => x.id === id)
      const away = !p || (!p.isBot && !p.connected && t.state !== 3)
      return [i, Math.round(t.x * 10) / 10, Math.round(t.y), Math.round(t.vy), t.gates, away ? 4 : t.state, (t.shield ? 1 : 0) | (t.wind ? 2 : 0) | ((t.place ?? 0) << 2), t.score ?? 0]
    })
    this.relayCount += 1
    if (this.relayCount % SAVE_EVERY === 0) this.persist()
    const msg: HostMessage = { t: 'birds', r: race.id, n: this.relayCount, b: rows }
    for (const [pid, conn] of this.conns) {
      const fast = this.posConns.get(pid)
      this.send(fast && fast.open && fast.peer === conn.peer ? fast : conn, msg)
    }
    this.birdListener?.(race.id, rows)

    const flying = race.roster.filter((id) => {
      const p = players.find((x) => x.id === id)
      return p && (p.isBot || p.connected)
    })
    const allHome = flying.every((id) => this.tracks.get(id)?.finishMs != null)
    const graceOver = this.firstDoneAt > 0 && now - this.firstDoneAt > (race.quiz >= 0 ? QUIZ_GRACE_MS : GRACE_MS)
    const tooLong = elapsed > ((this.course.total as number) ?? race.gates) * 5000 + 90000
    if (tooLong || ((allHome || graceOver) && !this.awaitingGuests(now, race))) this.endRace()
  }

  /**
   * Just after the host reloads mid-race, guests need a moment to find the room again, and then to
   * say where their birds have got to (one may have finished while the host was away).
   */
  private awaitingGuests(now: number, race: RaceSetup): boolean {
    if (!this.resumeAt) return false
    const until = this.openAt ? this.openAt + REJOIN_MS : this.resumeAt + REOPEN_MS
    if (now > until) {
      this.resumeAt = 0
      return false
    }
    return this.state.players.some(
      (p) => !p.isBot && p.id !== this.hostPlayerId && !this.gone.has(p.id) && race.roster.includes(p.id) && !(p.connected && this.heard.has(p.id)),
    )
  }

  private endRace(): void {
    const race = this.state.race as RaceSetup
    const results = rank(
      race.roster.map((id) => {
        const t = this.tracks.get(id) as Track
        return { id, gates: t.gates, x: t.x, crashes: t.crashes, timeMs: t.finishMs }
      }),
    )
    for (const r of results) {
      const p = this.state.players.find((x) => x.id === r.id)
      r.name = p?.name
      r.bird = p?.bird
      r.worst = this.tracks.get(r.id)?.worst
    }
    let winner = results[0]?.timeMs != null ? results[0].id : null
    if (race.quiz >= 0) {
      // A grammar race goes to the most right answers. Birds level on answers stay in the order they came home.
      for (const r of results) r.score = this.tracks.get(r.id)?.score ?? 0
      results.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      results.forEach((r, i) => (r.place = i + 1))
      winner = (results[0]?.score ?? 0) > 0 ? results[0].id : null
    }
    const players = this.state.players
      .filter((p) => !this.gone.has(p.id))
      .map((p) => (p.id === winner ? { ...p, wins: p.wins + 1 } : p))
    this.gone.clear()
    this.bots.clear()
    let match = this.state.match ?? null
    if (match && winner) {
      const wins = { ...match.wins, [winner]: (match.wins[winner] ?? 0) + 1 }
      const name = this.state.players.find((p) => p.id === winner)?.name ?? 'A bird'
      match = { ...match, wins, names: { ...match.names, [winner]: name }, over: wins[winner] > match.of / 2 }
    }
    this.setState({ ...this.state, phase: 'results', players, results, match })
  }

  // ---------- networking ----------

  private createPeer(): void {
    if (this.destroyed) return
    const peer = new Peer(hostPeerId(this.code))
    this.peer = peer
    peer.on('open', () => {
      if (this.peer !== peer) return
      this.status = 'open'
      if (!this.openAt) this.openAt = Date.now()
      this.error = null
      this.idRetries = 0
      this.commit()
    })
    peer.on('connection', (conn) => {
      if (this.peer !== peer) return
      this.onConnection(conn)
    })
    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return
      this.status = 'connecting'
      this.commit()
      try {
        peer.reconnect()
      } catch {
        /* will retry on next event */
      }
    })
    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return
      const type = (err as { type?: string }).type
      if (type === 'unavailable-id') {
        this.handleIdTaken(peer)
      } else if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
        this.status = 'connecting'
        this.error = 'Trouble reaching the connection broker. Retrying…'
        this.commit()
      } else if (type !== 'peer-unavailable') {
        this.status = 'error'
        this.error = 'Connection error: ' + String(type ?? err)
        this.commit()
      }
    })
  }

  private handleIdTaken(peer: Peer): void {
    try {
      peer.destroy()
    } catch {
      /* ignore */
    }
    this.peer = null
    this.idRetries += 1
    if (this.idRetries > ID_RETRY_MAX) {
      this.status = 'error'
      this.error = 'That room code is already in use. Leave and create a new room.'
      this.commit()
      return
    }
    this.status = 'connecting'
    this.commit()
    if (!this.resumed && this.state.phase === 'lobby' && this.conns.size === 0) {
      // Fresh room, nobody joined yet: simply pick another code.
      this.code = generateCode()
      this.persist()
      this.commit()
      this.createPeer()
      return
    }
    // Reload case: the broker may still hold our previous registration. Retry the same id.
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.createPeer()
    }, ID_RETRY_MS)
  }

  private onConnection(conn: DataConnection): void {
    const meta = conn.metadata as { pos?: unknown } | null | undefined
    if (meta && typeof meta.pos === 'string') {
      this.onPosConnection(conn, meta.pos)
      return
    }
    conn.on('data', (raw) => this.onData(conn, raw))
    conn.on('close', () => this.onClose(conn))
    conn.on('error', () => this.onClose(conn))
  }

  /** The positions-only channel. It is trusted only while it comes from the same peer as the player's main one. */
  private onPosConnection(conn: DataConnection, pid: string): void {
    const mine = () => this.conns.get(pid)?.peer === conn.peer
    this.posConns.get(pid)?.close()
    this.posConns.set(pid, conn)
    conn.on('data', (raw) => {
      if (this.destroyed || !mine()) return
      const msg = parseGuestMessage(raw)
      if (msg?.t === 'pos') this.onPos(pid, msg.r, msg.n, msg.p)
    })
    const drop = () => {
      if (this.posConns.get(pid) === conn) this.posConns.delete(pid)
    }
    conn.on('close', drop)
    conn.on('error', drop)
  }

  private onPos(pid: string, raceId: number, n: number, p: number[]): void {
    this.report(pid, raceId, n, { x: p[0], y: p[1], vy: p[2], gates: p[3], state: p[4], crashes: p[5], finishMs: p[6], at: p[7], score: p[8] })
  }

  private onData(conn: DataConnection, raw: unknown): void {
    if (this.destroyed) return
    const msg = parseGuestMessage(raw)
    if (!msg) return
    if (msg.t === 'hello') {
      if (msg.v !== PROTO) this.reject(conn, 'version')
      else this.onHello(conn, msg.playerId, msg.name, msg.bird, msg.hat)
      return
    }
    const pid = this.connPlayer.get(conn)
    if (!pid || this.conns.get(pid) !== conn) return
    if (msg.t === 'ping') {
      this.lastSeen.set(conn, Date.now())
      this.send(conn, { t: 'pong', c: msg.c })
      return
    }
    if (this.lastSeen.has(conn)) this.lastSeen.set(conn, Date.now())
    if (msg.t === 'pos') this.onPos(pid, msg.r, msg.n, msg.p)
    else if (msg.t === 'bird') this.birdFor(pid, msg.bird)
    else if (msg.t === 'hat') this.hatFor(pid, msg.hat)
    else if (msg.t === 'react') this.reactFor(pid, msg.emoji)
    else if (msg.t === 'leave') {
      this.detach(conn)
      this.dropPlayer(pid, true)
    }
  }

  /**
   * During a race a player who goes keeps their bird in it, marked away. Between races they are taken
   * off the list, unless they only dropped out by accident and have wins to come back to.
   */
  private dropPlayer(pid: string, forGood: boolean): void {
    const racing = this.state.phase === 'race' && this.state.race?.roster.includes(pid)
    const wins = this.state.players.find((p) => p.id === pid)?.wins ?? 0
    if (!racing && (forGood || wins === 0)) {
      this.setState({ ...this.state, players: this.state.players.filter((p) => p.id !== pid) })
      return
    }
    if (forGood) this.gone.add(pid)
    this.setConnected(pid, false)
  }

  private reject(conn: DataConnection, reason: RejectReason): void {
    this.send(conn, { t: 'reject', reason })
    setTimeout(() => {
      try {
        conn.close()
      } catch {
        /* ignore */
      }
    }, 500)
  }

  private onHello(conn: DataConnection, playerId: string, name: string, bird: number, hat: number): void {
    const existing = this.state.players.find((p) => p.id === playerId)
    if (existing) {
      if (existing.isBot || playerId === this.hostPlayerId) {
        this.reject(conn, 'bad-request')
        return
      }
      const old = this.conns.get(playerId)
      if (old && old !== conn) this.detach(old)
      this.conns.set(playerId, conn)
      this.connPlayer.set(conn, playerId)
      this.gone.delete(playerId)
      // A reloaded guest numbers its reports from zero again.
      const track = this.tracks.get(playerId)
      if (track) track.n = -1
      this.setConnected(playerId, true)
      this.send(conn, this.stateMessage(playerId)) // setConnected is a no-op if already connected
      return
    }
    // Someone who lost their saved seat (another device, cleared storage) can take it back by name,
    // as long as nobody is sitting in it.
    const wanted = name.trim().toLowerCase()
    const seat = this.state.players.find(
      (p) => !p.isBot && !p.connected && p.id !== this.hostPlayerId && p.name.trim().toLowerCase() === wanted,
    )
    if (seat) {
      this.conns.set(playerId, conn)
      this.connPlayer.set(conn, playerId)
      this.gone.delete(seat.id)
      const track = this.tracks.get(seat.id)
      if (track) {
        this.tracks.delete(seat.id)
        this.tracks.set(playerId, { ...track, n: -1 })
      }
      const race = this.state.race
      const old = this.state.match
      let match = old ?? null
      if (old && seat.id in old.wins) {
        const { [seat.id]: won, ...rest } = old.wins
        const { [seat.id]: name, ...others } = old.names ?? {}
        match = { ...old, wins: { ...rest, [playerId]: won }, names: name ? { ...others, [playerId]: name } : others }
      }
      this.setState({
        ...this.state,
        match,
        players: this.state.players.map((p) => (p.id === seat.id ? { ...p, id: playerId, connected: true } : p)),
        race: race ? { ...race, roster: race.roster.map((id) => (id === seat.id ? playerId : id)) } : null,
        results: this.state.results?.map((s) => (s.id === seat.id ? { ...s, id: playerId } : s)) ?? null,
      })
      return
    }
    if (this.state.players.length >= MAX_PLAYERS) {
      this.reject(conn, 'full')
      return
    }
    this.conns.set(playerId, conn)
    this.connPlayer.set(conn, playerId)
    // Arriving mid-race is fine: they watch this one and fly in the next.
    const joined: PlayerInfo = { id: playerId, name, isBot: false, connected: true, bird: this.freeBird(bird), hat, wins: 0, skill: 1 }
    this.setState({ ...this.state, players: [...this.state.players, joined] })
  }

  /**
   * A closed page or a dead phone can leave its connection looking open for a long time. Guests send a
   * heartbeat, so one that has gone quiet is dropped here.
   */
  private dropQuiet(): void {
    if (this.destroyed) return
    const now = Date.now()
    for (const [conn, at] of [...this.lastSeen]) {
      if (now - at <= STALE_MS) continue
      this.onClose(conn)
      try {
        conn.close()
      } catch {
        /* ignore */
      }
    }
  }

  /** Forget a connection (without treating it as a drop) and close it. */
  private detach(conn: DataConnection): void {
    this.lastSeen.delete(conn)
    const pid = this.connPlayer.get(conn)
    this.connPlayer.delete(conn)
    if (pid && this.conns.get(pid) === conn) {
      this.conns.delete(pid)
      this.posConns.get(pid)?.close()
      this.posConns.delete(pid)
    }
    try {
      conn.close()
    } catch {
      /* ignore */
    }
  }

  private onClose(conn: DataConnection): void {
    if (this.destroyed) return
    this.lastSeen.delete(conn)
    const pid = this.connPlayer.get(conn)
    if (!pid) return
    this.connPlayer.delete(conn)
    if (this.conns.get(pid) !== conn) return // superseded by a newer connection
    this.conns.delete(pid)
    this.posConns.get(pid)?.close()
    this.posConns.delete(pid)
    this.dropPlayer(pid, false)
  }
}
