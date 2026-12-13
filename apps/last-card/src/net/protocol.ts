import type { Action, GameState, PlayerView, Suit } from '../game/types.ts'
import { isSuit } from '../game/deck.ts'
import { isAvatar } from '../game/avatars.ts'
import { normalizeRules, normalizeState } from '../game/rules.ts'
import { isReaction } from './reactions.ts'

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const PEER_PREFIX = 'wwmlab-lastcard-'

export type RejectReason = 'full' | 'in-progress' | 'bad-request'

export type GuestMessage =
  /** `avatar` is the face the player picked, or '' (older pages do not send one). */
  | { t: 'hello'; playerId: string; name: string; canHost: boolean; avatar: string }
  | { t: 'action'; action: Action }
  | { t: 'leave' }
  | { t: 'react'; emoji: string }
  /** Heartbeat: lets each side notice quickly when the other has gone quiet. */
  | { t: 'ping' }

export type HostMessage =
  | { t: 'state'; view: PlayerView }
  | { t: 'reject'; reason: RejectReason }
  | { t: 'react'; playerId: string; emoji: string }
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

const PLAYER_ID_RE = /^[a-z0-9]{8,32}$/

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

export function parseAction(x: unknown): Action | null {
  if (!isRecord(x)) return null
  if (x.type === 'draw') return { type: 'draw' }
  if (x.type === 'pass') return { type: 'pass' }
  if (x.type === 'call') return { type: 'call' }
  if (x.type === 'catch') return { type: 'catch' }
  if (x.type === 'play') {
    if (typeof x.cardId !== 'string' || x.cardId.length === 0 || x.cardId.length > 24) return null
    if (x.suit === undefined) return { type: 'play', cardId: x.cardId }
    if (!isSuit(x.suit)) return null
    return { type: 'play', cardId: x.cardId, suit: x.suit as Suit }
  }
  return null
}

/** Validates an untrusted guest->host message. Returns null for anything malformed. */
export function parseGuestMessage(x: unknown): GuestMessage | null {
  if (!isRecord(x) || typeof x.t !== 'string') return null
  if (x.t === 'leave') return { t: 'leave' }
  if (x.t === 'ping') return { t: 'ping' }
  if (x.t === 'react') return isReaction(x.emoji) ? { t: 'react', emoji: x.emoji } : null
  if (x.t === 'hello') {
    if (typeof x.playerId !== 'string' || !PLAYER_ID_RE.test(x.playerId)) return null
    const name = sanitizeName(x.name)
    if (!name) return null
    return { t: 'hello', playerId: x.playerId, name, canHost: x.canHost === true, avatar: isAvatar(x.avatar) ? x.avatar : '' }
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
    // A host still running an older version of the page leaves newer fields out; fill in the defaults.
    const players = Array.isArray(x.view.players)
      ? x.view.players.map((p: unknown) =>
          isRecord(p) ? { ...p, score: typeof p.score === 'number' ? p.score : 0, left: typeof p.left === 'number' ? p.left : 0, avatar: isAvatar(p.avatar) ? p.avatar : '' } : p,
        )
      : []
    const t = x.view.turnTimer
    const turnTimer =
      isRecord(t) && typeof t.total === 'number' && typeof t.left === 'number' && t.total > 0
        ? { total: t.total, left: Math.max(0, Math.min(t.left, t.total)) }
        : null
    const view = {
      ...x.view,
      rules: normalizeRules(x.view.rules),
      // Older hosts do not say who hosts; there it is always the first seat.
      hostId: typeof x.view.hostId === 'string' ? x.view.hostId : isRecord(players[0]) && typeof players[0].id === 'string' ? players[0].id : '',
      players,
      turnTimer,
      matchWinnerId: typeof x.view.matchWinnerId === 'string' ? x.view.matchWinnerId : null,
      roundPoints: typeof x.view.roundPoints === 'number' ? x.view.roundPoints : 0,
    } as unknown as PlayerView
    return { t: 'state', view }
  }
  if (x.t === 'backup' && typeof x.hostPlayerId === 'string') {
    if (x.state === null) return { t: 'backup', state: null, hostPlayerId: x.hostPlayerId }
    const s = x.state
    if (isRecord(s) && Array.isArray(s.players) && Array.isArray(s.deck) && Array.isArray(s.discard)) {
      return { t: 'backup', state: normalizeState(s as unknown as GameState), hostPlayerId: x.hostPlayerId }
    }
    return null
  }
  if (x.t === 'reject' && (x.reason === 'full' || x.reason === 'in-progress' || x.reason === 'bad-request')) {
    return { t: 'reject', reason: x.reason }
  }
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
