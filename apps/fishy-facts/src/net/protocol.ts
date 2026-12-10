import type { Action, GameState, PlayerView } from '../game/types.ts'
import { normalizeState } from '../game/rules.ts'

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const PEER_PREFIX = 'wwmlab-fishyfacts-'
/** Prefix of everything this game keeps in the browser's storage. */
export const STORE = 'wwmlab-fishyfacts-'

export type RejectReason = 'full' | 'bad-request'

export type GuestMessage =
  /** `key` is a secret only this guest and the host know. It stops another guest from claiming the seat. */
  | { t: 'hello'; playerId: string; name: string; canHost: boolean; key: string }
  | { t: 'action'; action: Action }
  | { t: 'leave' }
  /** Heartbeat: lets each side notice quickly when the other has gone quiet. */
  | { t: 'ping' }

export type HostMessage =
  | { t: 'state'; view: PlayerView }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'pong' }
  /** The deputy gets the full game so it can take over as host; null tells a former deputy to drop it. */
  | { t: 'backup'; state: GameState | null; hostPlayerId: string }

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
  cleaned = Array.from(cleaned.trim()).slice(0, 16).join('').trim()
  return cleaned
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

export function parseAction(x: unknown): Action | null {
  if (!isRecord(x)) return null
  if (x.type === 'fib' && typeof x.text === 'string' && x.text.length <= 400) return { type: 'fib', text: x.text }
  if (x.type === 'vote' && typeof x.optionId === 'string' && x.optionId.length <= 8) return { type: 'vote', optionId: x.optionId }
  return null
}

/** Validates an untrusted guest->host message. Returns null for anything malformed. */
export function parseGuestMessage(x: unknown): GuestMessage | null {
  if (!isRecord(x) || typeof x.t !== 'string') return null
  if (x.t === 'leave') return { t: 'leave' }
  if (x.t === 'ping') return { t: 'ping' }
  if (x.t === 'hello') {
    if (typeof x.playerId !== 'string' || !PLAYER_ID_RE.test(x.playerId)) return null
    const name = sanitizeName(x.name)
    if (!name) return null
    const key = typeof x.key === 'string' && PLAYER_ID_RE.test(x.key) ? x.key : ''
    return { t: 'hello', playerId: x.playerId, name, canHost: x.canHost === true, key }
  }
  if (x.t === 'action') {
    const action = parseAction(x.action)
    return action ? { t: 'action', action } : null
  }
  return null
}

export function parseHostMessage(x: unknown): HostMessage | null {
  if (!isRecord(x)) return null
  if (x.t === 'pong') return { t: 'pong' }
  if (x.t === 'state' && isRecord(x.view)) {
    const v = x.view
    if (typeof v.phase !== 'string' || !Array.isArray(v.players) || !Array.isArray(v.options) || !isRecord(v.settings)) return null
    return { t: 'state', view: v as unknown as PlayerView }
  }
  if (x.t === 'backup' && typeof x.hostPlayerId === 'string') {
    if (x.state === null) return { t: 'backup', state: null, hostPlayerId: x.hostPlayerId }
    const s = x.state
    if (isRecord(s) && Array.isArray(s.players) && Array.isArray(s.order) && typeof s.phase === 'string') {
      return { t: 'backup', state: normalizeState(s as unknown as GameState), hostPlayerId: x.hostPlayerId }
    }
    return null
  }
  if (x.t === 'reject' && (x.reason === 'full' || x.reason === 'bad-request')) return { t: 'reject', reason: x.reason }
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
