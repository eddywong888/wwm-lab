import { BIRD_COUNT, GATE_CHOICES, MAX_PLAYERS } from '../game/types.ts'
import type { BirdRow, Phase, PlayerInfo, RaceSetup, RoomView, Standing, Match } from '../game/types.ts'
import { LAST_QUIZ } from '../game/quiz.ts'
import { isHat } from '../game/hats.ts'
import { isReaction } from './reactions.ts'

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const PEER_PREFIX = 'wwmlab-wingit-'

/**
 * Raised whenever a change means two versions of the page would fly different races (a new course
 * shape, a new rule). A guest and a host on different numbers are kept apart.
 */
export const PROTO = 11

export type RejectReason = 'full' | 'bad-request' | 'version'

/** A device's report about its own bird: [x, y, vy, gates, state, crashes, finishMs, sent at, score]. */
export type PosTuple = number[]

export type GuestMessage =
  | { t: 'hello'; playerId: string; name: string; bird: number; hat: number; v: number }
  | { t: 'bird'; bird: number }
  | { t: 'hat'; hat: number }
  /** `n` counts up, so a report that arrives late can be told from a newer one. */
  | { t: 'pos'; r: number; n: number; p: PosTuple }
  | { t: 'leave' }
  | { t: 'react'; emoji: string }
  /** Heartbeat. `c` is the sender's clock, echoed back so it can measure the round trip. */
  | { t: 'ping'; c: number }

export type HostMessage =
  /** `elapsed` is milliseconds since take-off (negative during the countdown), or null outside a race. */
  | { t: 'state'; view: RoomView; elapsed: number | null; v: number }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'react'; playerId: string; emoji: string }
  | { t: 'pong'; c: number }
  | { t: 'birds'; r: number; n: number; b: BirdRow[] }

export function generateCode(rand: () => number = Math.random): string {
  let s = ''
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]
  return s
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
}

export function isValidCode(code: string): boolean {
  return code.length === 4 && [...code].every((ch) => CODE_ALPHABET.includes(ch))
}

export function hostPeerId(code: string): string {
  return PEER_PREFIX + code
}

export function randomId(len = 16): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  let s = ''
  for (const b of bytes) s += chars[b % chars.length]
  return s
}

export const PLAYER_ID_RE = /^[a-z0-9]{8,32}$/

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let cleaned = ''
  for (const ch of raw) {
    const code = ch.codePointAt(0) as number
    if (code < 32 || (code >= 127 && code <= 159)) continue
    cleaned += ch
  }
  cleaned = cleaned.trim().slice(0, 16).trim()
  return cleaned
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const int = (x: unknown, lo: number, hi: number): x is number => num(x) && Number.isInteger(x) && x >= lo && x <= hi

export function isBird(x: unknown): x is number {
  return int(x, 0, BIRD_COUNT - 1)
}

function numbers(x: unknown, len: number): x is number[] {
  return Array.isArray(x) && x.length === len && x.every(num)
}

/** Validates an untrusted guest->host message. Returns null for anything malformed. */
export function parseGuestMessage(x: unknown): GuestMessage | null {
  if (!isRecord(x) || typeof x.t !== 'string') return null
  if (x.t === 'pos') return int(x.r, 0, 1e9) && int(x.n, 0, 1e9) && numbers(x.p, 9) ? { t: 'pos', r: x.r, n: x.n, p: x.p } : null
  if (x.t === 'ping') return { t: 'ping', c: num(x.c) ? x.c : 0 }
  if (x.t === 'leave') return { t: 'leave' }
  if (x.t === 'react') return isReaction(x.emoji) ? { t: 'react', emoji: x.emoji } : null
  if (x.t === 'bird') return isBird(x.bird) ? { t: 'bird', bird: x.bird } : null
  if (x.t === 'hat') return isHat(x.hat) ? { t: 'hat', hat: x.hat } : null
  if (x.t === 'hello') {
    if (typeof x.playerId !== 'string' || !PLAYER_ID_RE.test(x.playerId)) return null
    const name = sanitizeName(x.name)
    if (!name) return null
    return { t: 'hello', playerId: x.playerId, name, bird: isBird(x.bird) ? x.bird : 0, hat: isHat(x.hat) ? x.hat : 0, v: int(x.v, 0, 1e6) ? x.v : 1 }
  }
  return null
}

function parsePlayer(x: unknown): PlayerInfo | null {
  if (!isRecord(x) || typeof x.id !== 'string' || x.id.length > 40) return null
  const name = sanitizeName(x.name)
  if (!name) return null
  return {
    id: x.id,
    name,
    isBot: x.isBot === true,
    connected: x.connected !== false,
    bird: isBird(x.bird) ? x.bird : 0,
    hat: isHat(x.hat) ? x.hat : 0,
    wins: int(x.wins, 0, 1e6) ? x.wins : 0,
    skill: x.skill === 0 || x.skill === 2 ? x.skill : 1,
  }
}

function parseMatch(x: unknown): Match | null {
  if (!isRecord(x) || !int(x.of, 1, 9) || !isRecord(x.wins)) return null
  const wins: Record<string, number> = {}
  for (const [id, n] of Object.entries(x.wins).slice(0, 12)) if (id.length <= 40 && int(n, 0, 9)) wins[id] = n
  const names: Record<string, string> = {}
  if (isRecord(x.names)) {
    for (const [id, n] of Object.entries(x.names).slice(0, 12)) {
      const name = sanitizeName(n)
      if (id.length <= 40 && name) names[id] = name
    }
  }
  return { of: x.of, wins, names, over: x.over === true }
}

function parseView(x: unknown): RoomView | null {
  if (!isRecord(x) || !Array.isArray(x.players)) return null
  if (typeof x.roomCode !== 'string' || typeof x.youId !== 'string' || typeof x.hostId !== 'string') return null
  const phase: Phase | null = x.phase === 'lobby' || x.phase === 'race' || x.phase === 'results' ? x.phase : null
  if (!phase) return null
  const players = x.players.slice(0, MAX_PLAYERS).map(parsePlayer)
  if (players.some((p) => p === null)) return null
  let race: RaceSetup | null = null
  if (isRecord(x.race)) {
    const r = x.race
    if (!int(r.id, 0, 1e9) || !int(r.seed, 0, 0xffffffff) || !int(r.gates, 1, 200) || !Array.isArray(r.roster)) return null
    if (r.roster.length > MAX_PLAYERS || !r.roster.every((id) => typeof id === 'string' && id.length <= 40)) return null
    race = { id: r.id, seed: r.seed, gates: r.gates, same: r.same === true, theme: int(r.theme, 0, 20) ? r.theme : 0, items: r.items === true, wind: r.wind === true, quiz: int(r.quiz, 0, LAST_QUIZ) ? r.quiz : -1, roster: r.roster as string[] }
  }
  if (phase === 'race' && !race) return null
  let results: Standing[] | null = null
  if (Array.isArray(x.results)) {
    results = []
    for (const s of x.results.slice(0, MAX_PLAYERS)) {
      if (!isRecord(s) || typeof s.id !== 'string' || !int(s.place, 1, MAX_PLAYERS) || !int(s.gates, 0, 200) || !int(s.crashes, 0, 1e5)) return null
      results.push({
        id: s.id,
        place: s.place,
        gates: s.gates,
        crashes: s.crashes,
        timeMs: num(s.timeMs) && s.timeMs > 0 ? s.timeMs : null,
        name: sanitizeName(s.name) ?? undefined,
        bird: isBird(s.bird) ? s.bird : undefined,
        worst: int(s.worst, 1, MAX_PLAYERS) ? s.worst : undefined,
        score: int(s.score, 0, 200) ? s.score : undefined,
      })
    }
  }
  return {
    roomCode: x.roomCode,
    youId: x.youId,
    hostId: x.hostId,
    phase,
    players: players as PlayerInfo[],
    gates: (GATE_CHOICES as readonly number[]).includes(x.gates as number) ? (x.gates as number) : GATE_CHOICES[1],
    same: x.same === true,
    series: x.series === 3 || x.series === 5 ? x.series : 1,
    theme: int(x.theme, 0, 20) ? x.theme : 0,
    items: x.items === true,
    wind: x.wind === true,
    quiz: int(x.quiz, 0, LAST_QUIZ) ? x.quiz : -1,
    match: parseMatch(x.match),
    race,
    results,
  }
}

export function parseHostMessage(x: unknown): HostMessage | null {
  if (!isRecord(x)) return null
  if (x.t === 'birds') {
    if (!int(x.r, 0, 1e9) || !int(x.n, 0, 1e9) || !Array.isArray(x.b) || x.b.length > MAX_PLAYERS) return null
    return x.b.every((row) => numbers(row, 8)) ? { t: 'birds', r: x.r, n: x.n, b: x.b as BirdRow[] } : null
  }
  if (x.t === 'pong') return { t: 'pong', c: num(x.c) ? x.c : 0 }
  if (x.t === 'state') {
    const view = parseView(x.view)
    return view ? { t: 'state', view, elapsed: num(x.elapsed) ? x.elapsed : null, v: int(x.v, 0, 1e6) ? x.v : 1 } : null
  }
  if (x.t === 'reject' && (x.reason === 'full' || x.reason === 'bad-request' || x.reason === 'version')) return { t: 'reject', reason: x.reason }
  if (x.t === 'react' && typeof x.playerId === 'string' && x.playerId.length <= 40 && isReaction(x.emoji)) {
    return { t: 'react', playerId: x.playerId, emoji: x.emoji }
  }
  return null
}

export function safeStorageGet(key: string, area: 'local' | 'session' = 'local'): string | null {
  try {
    return (area === 'local' ? localStorage : sessionStorage).getItem(key)
  } catch {
    return null
  }
}

export function safeStorageSet(key: string, value: string, area: 'local' | 'session' = 'local'): void {
  try {
    ;(area === 'local' ? localStorage : sessionStorage).setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

export function safeStorageRemove(key: string, area: 'local' | 'session' = 'local'): void {
  try {
    ;(area === 'local' ? localStorage : sessionStorage).removeItem(key)
  } catch {
    /* storage unavailable */
  }
}
