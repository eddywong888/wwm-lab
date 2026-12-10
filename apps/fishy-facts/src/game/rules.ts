import type { Action, GameState, Gain, Option, Phase, Player, Question, Settings, Topic } from './types.ts'
import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_OPTIONS,
  MIN_PLAYERS,
  PACE_CHOICES,
  POINTS_FOOLED,
  POINTS_KNEW,
  POINTS_TRUTH,
  ROUND_CHOICES,
  TOPICS,
} from './types.ts'
import { QUESTIONS, questionById } from './questions.ts'
import { answerKey, cleanFib, fibProblem } from './text.ts'

export type Rand = () => number

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function normalizeSettings(x: unknown): Settings {
  const r = (typeof x === 'object' && x !== null ? x : {}) as Partial<Record<keyof Settings, unknown>>
  const rounds = (ROUND_CHOICES as readonly number[]).includes(r.rounds as number) ? (r.rounds as number) : DEFAULT_SETTINGS.rounds
  const writeSeconds = (PACE_CHOICES as readonly number[]).includes(r.writeSeconds as number)
    ? (r.writeSeconds as number)
    : DEFAULT_SETTINGS.writeSeconds
  const picked = Array.isArray(r.topics) ? TOPICS.filter((t) => (r.topics as unknown[]).includes(t)) : []
  return { rounds, writeSeconds, topics: picked.length > 0 ? picked : [...TOPICS] }
}

/** Seconds allowed for a phase, or 0 when the phase has no clock. */
export function phaseSeconds(settings: Settings, phase: Phase): number {
  if (phase === 'write') return settings.writeSeconds
  if (phase === 'vote') return Math.max(25, Math.round(settings.writeSeconds / 2))
  return 0
}

export function createLobby(): GameState {
  return {
    version: 1,
    phase: 'lobby',
    players: [],
    settings: { ...DEFAULT_SETTINGS, topics: [...DEFAULT_SETTINGS.topics] },
    game: 0,
    round: 0,
    order: [],
    seen: [],
    fibs: {},
    knew: [],
    options: [],
    votes: {},
    gains: {},
  }
}

/** Fills in anything a save from an older version of the page leaves out. */
export function normalizeState(s: GameState): GameState {
  const base = createLobby()
  return {
    ...base,
    ...s,
    settings: normalizeSettings(s.settings),
    players: (s.players ?? []).map((p, i) => ({
      ...p,
      fish: typeof p.fish === 'number' ? p.fish : i % MAX_PLAYERS,
      score: p.score ?? 0,
      truths: p.truths ?? 0,
      fooled: p.fooled ?? 0,
    })),
  }
}

function bump(s: GameState, patch: Partial<GameState>): GameState {
  return { ...s, ...patch, version: s.version + 1 }
}

export function currentQuestion(s: GameState): Question | null {
  return s.round > 0 ? questionById(s.order[s.round - 1]) : null
}

function uniqueName(players: Player[], name: string): string {
  const taken = new Set(players.map((p) => p.name.toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  for (let n = 2; n < 20; n++) {
    const next = `${name.slice(0, 14)} ${n}`
    if (!taken.has(next.toLowerCase())) return next
  }
  return name
}

/** Someone can sit down at any point in a game; they join in with the next thing to do. */
export function addPlayer(s: GameState, id: string, name: string, isBot: boolean): GameState {
  if (s.players.length >= MAX_PLAYERS || s.players.some((p) => p.id === id)) return s
  const used = new Set(s.players.map((p) => p.fish))
  let fish = 0
  while (used.has(fish)) fish += 1
  const player: Player = { id, name: uniqueName(s.players, name), isBot, connected: true, fish, score: 0, truths: 0, fooled: 0 }
  return bump(s, { players: [...s.players, player] })
}

/** Only between games: in a game a player who goes is marked as away and keeps the points. */
export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== 'lobby' && s.phase !== 'final') return s
  if (!s.players.some((p) => p.id === id)) return s
  return bump(s, { players: s.players.filter((p) => p.id !== id) })
}

/**
 * Marks a player as away or back. It does not move the round on, even when the others were waiting
 * only for this player: the host calls `moveOnIfReady` after giving them a moment to come back.
 */
export function setConnected(s: GameState, id: string, connected: boolean): GameState {
  const p = s.players.find((x) => x.id === id)
  if (!p || p.connected === connected) return s
  return bump(s, { players: s.players.map((x) => (x.id === id ? { ...x, connected } : x)) })
}

/** Gives a seat a new player id: the same person coming back on another device. */
export function reseat(s: GameState, oldId: string, newId: string): GameState {
  if (!s.players.some((p) => p.id === oldId) || s.players.some((p) => p.id === newId)) return s
  const swap = (id: string) => (id === oldId ? newId : id)
  const rekey = <T,>(rec: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(rec).map(([k, v]) => [swap(k), v]))
  return bump(s, {
    players: s.players.map((p) => (p.id === oldId ? { ...p, id: newId, connected: true } : p)),
    fibs: rekey(s.fibs),
    votes: rekey(s.votes),
    gains: rekey(s.gains),
    knew: s.knew.map(swap),
    options: s.options.map((o) => ({ ...o, authors: o.authors.map(swap) })),
  })
}

export function setSettings(s: GameState, settings: Settings): GameState {
  if (s.phase !== 'lobby') return s
  return bump(s, { settings: normalizeSettings(settings) })
}

/** Picks the questions for a game: from the chosen topics, new to this room where possible, no topic twice in a row. */
export function pickQuestions(settings: Settings, seen: readonly string[], rand: Rand): string[] {
  const topics = new Set<Topic>(settings.topics)
  const all = QUESTIONS.filter((x) => topics.has(x.topic))
  const fresh = all.filter((x) => !seen.includes(x.id))
  const pool = shuffle(fresh, rand)
  if (pool.length < settings.rounds) {
    // The room has been through nearly everything: the oldest questions come round again.
    const again = shuffle(all.filter((x) => seen.includes(x.id)), rand)
    pool.push(...again)
  }
  const picked: Question[] = []
  while (picked.length < settings.rounds && pool.length > 0) {
    const last = picked[picked.length - 1]?.topic
    const i = pool.findIndex((x) => x.topic !== last)
    picked.push(pool.splice(i === -1 ? 0 : i, 1)[0])
  }
  return picked.map((x) => x.id)
}

export function startGame(s: GameState, rand: Rand): GameState {
  if ((s.phase !== 'lobby' && s.phase !== 'final') || s.players.length < MIN_PLAYERS) return s
  const order = pickQuestions(s.settings, s.seen, rand)
  if (order.length === 0) return s
  // The room remembers what it has seen across every topic. Once it has been through all the
  // questions of the topics that are on now, it forgets those, and only those.
  const inTopics = new Set(QUESTIONS.filter((x) => s.settings.topics.includes(x.topic)).map((x) => x.id))
  const merged = [...s.seen.filter((id) => !order.includes(id)), ...order]
  const seenHere = merged.filter((id) => inTopics.has(id)).length
  const seen = seenHere >= inTopics.size ? [...merged.filter((id) => !inTopics.has(id)), ...order] : merged
  return bump(s, {
    phase: 'write',
    game: s.game + 1,
    round: 1,
    order,
    seen,
    players: s.players.map((p) => ({ ...p, score: 0, truths: 0, fooled: 0 })),
    fibs: {},
    knew: [],
    options: [],
    votes: {},
    gains: {},
  })
}

/** Back to the lobby after a game, keeping the players who are still here. */
export function toLobby(s: GameState): GameState {
  if (s.phase !== 'final') return s
  return bump(s, {
    phase: 'lobby',
    round: 0,
    order: [],
    players: s.players.filter((p) => p.isBot || p.connected),
    fibs: {},
    knew: [],
    options: [],
    votes: {},
    gains: {},
  })
}

/** Whether this player has done what the phase asks of them. */
export function isDone(s: GameState, id: string): boolean {
  if (s.phase === 'write') return id in s.fibs
  if (s.phase === 'vote') return id in s.votes || s.knew.includes(id)
  return false
}

/** The players the round is waiting for. People who have dropped out are not waited for. */
export function waitingOn(s: GameState): Player[] {
  if (s.phase !== 'write' && s.phase !== 'vote') return []
  return s.players.filter((p) => (p.isBot || p.connected) && !isDone(s, p.id))
}

/** Moves on as soon as nobody is left to wait for. */
export function moveOnIfReady(s: GameState, rand: Rand): GameState {
  return settle(s, rand)
}

function settle(s: GameState, rand: Rand): GameState {
  if ((s.phase === 'write' || s.phase === 'vote') && waitingOn(s).length === 0) return advance(s, rand)
  return s
}

function truthKeys(q: Question): Set<string> {
  return new Set([q.a, ...(q.alt ?? [])].map(answerKey))
}

function toVote(s: GameState, rand: Rand): GameState {
  const q = currentQuestion(s)
  // A page older than the question (it took the room over from a newer host) cannot run this
  // round, so it goes on to the next one and the game does not stop.
  if (!q) return nextRound(s, rand)
  const real = truthKeys(q)
  const knew: string[] = []
  const groups = new Map<string, { text: string; authors: string[] }>()
  for (const p of s.players) {
    const fib = s.fibs[p.id]
    if (fib === undefined) continue
    const key = answerKey(fib)
    if (real.has(key)) knew.push(p.id)
    else if (groups.has(key)) groups.get(key)!.authors.push(p.id) // two players, one fib: they share it
    else groups.set(key, { text: fib, authors: [p.id] })
  }
  const options: Omit<Option, 'id'>[] = [{ text: q.a, truth: true, authors: [] }]
  for (const g of groups.values()) options.push({ text: g.text, truth: false, authors: g.authors })
  for (const d of shuffle(q.decoys, rand)) {
    if (options.length >= MIN_OPTIONS) break
    const key = answerKey(d)
    if (!real.has(key) && !groups.has(key)) options.push({ text: d, truth: false, authors: [] })
  }
  const shown = shuffle(options, rand).map((o, i) => ({ ...o, id: `o${i + 1}` }))
  return settle(bump(s, { phase: 'vote', knew, options: shown, votes: {} }), rand)
}

function toReveal(s: GameState): GameState {
  const gains: Record<string, Gain> = {}
  for (const p of s.players) gains[p.id] = { truth: 0, fooled: 0, knew: 0 }
  for (const id of s.knew) if (gains[id]) gains[id].knew = POINTS_KNEW
  for (const [voter, optionId] of Object.entries(s.votes)) {
    const o = s.options.find((x) => x.id === optionId)
    if (!o || !gains[voter]) continue
    if (o.truth) gains[voter].truth = POINTS_TRUTH
    else for (const a of o.authors) if (gains[a]) gains[a].fooled += POINTS_FOOLED
  }
  const players = s.players.map((p) => {
    const g = gains[p.id]
    return {
      ...p,
      score: p.score + g.truth + g.fooled + g.knew,
      truths: p.truths + (g.truth > 0 || g.knew > 0 ? 1 : 0),
      fooled: p.fooled + g.fooled / POINTS_FOOLED,
    }
  })
  return bump(s, { phase: 'reveal', players, gains })
}

function nextRound(s: GameState, rand: Rand): GameState {
  if (s.round >= s.order.length) return bump(s, { phase: 'final' })
  return settle(bump(s, { phase: 'write', round: s.round + 1, fibs: {}, knew: [], options: [], votes: {}, gains: {} }), rand)
}

/** The next step of the game: when the clock runs out, when everyone is done, or when the host moves on. */
export function advance(s: GameState, rand: Rand): GameState {
  if (s.phase === 'write') return toVote(s, rand)
  if (s.phase === 'vote') return toReveal(s)
  if (s.phase === 'reveal') return nextRound(s, rand)
  return s
}

export type ActionError = 'not-now' | 'no-player' | 'empty' | 'rude' | 'no-option' | 'own-fib'

export function applyAction(s: GameState, playerId: string, action: Action, rand: Rand): { state: GameState; error?: ActionError } {
  if (!s.players.some((p) => p.id === playerId)) return { state: s, error: 'no-player' }
  if (action.type === 'fib') {
    if (s.phase !== 'write') return { state: s, error: 'not-now' }
    const text = cleanFib(action.text)
    const problem = fibProblem(text)
    if (problem) return { state: s, error: problem }
    return { state: settle(bump(s, { fibs: { ...s.fibs, [playerId]: text } }), rand) }
  }
  if (s.phase !== 'vote' || s.knew.includes(playerId)) return { state: s, error: 'not-now' }
  const o = s.options.find((x) => x.id === action.optionId)
  if (!o) return { state: s, error: 'no-option' }
  if (o.authors.includes(playerId)) return { state: s, error: 'own-fib' }
  return { state: settle(bump(s, { votes: { ...s.votes, [playerId]: o.id } }), rand) }
}
