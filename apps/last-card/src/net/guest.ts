import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Action, GameState, PlayerView } from '../game/types.ts'
import type { RejectReason } from './protocol.ts'
import { ReactionFeed } from './reactions.ts'
import { getAvatar } from '../prefs.ts'
import type { Reaction } from './reactions.ts'
import {
  hostPeerId,
  parseHostMessage,
  randomId,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './protocol.ts'

export type GuestStatus = 'connecting' | 'connected' | 'reconnecting' | 'rejected' | 'not-found' | 'closed' | 'takeover'

export interface GuestSnapshot {
  code: string
  status: GuestStatus
  rejectReason: RejectReason | null
  view: PlayerView | null
  reactions: Reaction[]
  /** When the current turn's timer runs out, on this device's clock, or null. */
  turnEndsAt: number | null
}

/** The room this device was last playing in as a guest, so the home screen can offer the way back. */
export interface LastRoom {
  code: string
  name: string
}

const RETRY_MS = 2000
const RETRY_MAX = 75 // ~150 s, long enough to outlast a takeover (the broker can take ~60 s to free a dead host's id)
/** How long the host must be gone before the deputy tries to take the room over. */
const CLAIM_AFTER_MS = 10000
/** Spacing between attempts to claim the host id. */
const CLAIM_GAP_MS = 4000
/** A backup older than this (since the host was lost) is not trusted any more. */
const BACKUP_STALE_MS = 100000
/** A room we were in a moment ago may be between hosts: do not call it gone for this long. */
const KNOWN_GRACE_MS = 80000
/** ...but only if we heard from it this recently. An older room is most likely over, and should say so at once. */
const RECENT_ROOM_MS = 180000
const LAST_KEY = 'wwmlab-lastcard-last'
const PING_MS = 2500
/** A host that answers heartbeats and then goes quiet for this long is treated as lost. */
const HOST_QUIET_MS = 9000
/** A room nobody has touched for this long is not offered again. */
const LAST_MAX_AGE_MS = 3 * 60 * 60 * 1000

/** What the app needs to start hosting after a successful claim. */
export interface Claim {
  peer: Peer
  state: GameState
  formerHostId: string
  code: string
  playerId: string
  name: string
}

export class GuestRoom {
  private readonly code: string
  private readonly name: string
  private readonly playerId: string
  private peer: Peer | null = null
  private conn: DataConnection | null = null
  private status: GuestStatus = 'connecting'
  private rejectReason: RejectReason | null = null
  private view: PlayerView | null = null
  private turnEndsAt: number | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  /** When the host last answered a heartbeat on the current connection; 0 until it has (older hosts never do). */
  private lastPong = 0
  private lastBeat = 0
  private everConnected = false
  /** The deputy's copy of the whole game; memory only. */
  private backup: { state: GameState; hostPlayerId: string } | null = null
  /** When the host was lost (0 while connected). */
  private lostAt = 0
  /** Until when a missing host is treated as "between hosts" and not as "no such room". */
  private readonly graceUntil: number
  private probe: Peer | null = null
  private lastProbeAt = 0
  private claim: { peer: Peer; state: GameState; formerHostId: string } | null = null
  private attempts = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false
  private readonly listeners = new Set<() => void>()
  private readonly feed = new ReactionFeed(() => this.commit())
  private snapshot: GuestSnapshot

  constructor(code: string, name: string) {
    this.code = code
    this.name = name
    const key = 'wwmlab-lastcard-pid-' + code
    let id = safeStorageGet(key)
    if (!id || !/^[a-z0-9]{8,32}$/.test(id)) {
      id = randomId()
      safeStorageSet(key, id)
    }
    this.playerId = id
    this.graceUntil = GuestRoom.heardRecently(code) ? Date.now() + KNOWN_GRACE_MS : 0
    this.snapshot = this.buildSnapshot()
    this.makePeer()
    this.scheduleRetry()
    this.pingTimer = setInterval(() => this.beat(), PING_MS)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.wake)
      window.addEventListener('online', this.wake)
    }
  }

  static loadLast(): LastRoom | null {
    try {
      const v = JSON.parse(safeStorageGet(LAST_KEY) ?? 'null') as { code?: unknown; name?: unknown; at?: unknown } | null
      if (v && typeof v.code === 'string' && typeof v.name === 'string' && typeof v.at === 'number' && Date.now() - v.at < LAST_MAX_AGE_MS) {
        return { code: v.code, name: v.name }
      }
    } catch {
      /* corrupt */
    }
    return null
  }

  /** Whether this device had word from the room in the last few minutes. */
  private static heardRecently(code: string): boolean {
    try {
      const v = JSON.parse(safeStorageGet(LAST_KEY) ?? 'null') as { code?: unknown; at?: unknown } | null
      return v !== null && v.code === code && typeof v.at === 'number' && Date.now() - v.at < RECENT_ROOM_MS
    } catch {
      return false
    }
  }

  static clearLast(): void {
    safeStorageRemove(LAST_KEY)
  }

  /** Try again after the connection was given up on. The seat is still ours if the host is still there. */
  retry(): void {
    if (this.destroyed || this.status === 'connected') return
    this.attempts = 0
    this.rejectReason = null
    this.status = this.everConnected ? 'reconnecting' : 'connecting'
    this.commit()
    this.reconnectNow()
    this.scheduleRetry()
  }

  /** A phone coming back from the lock screen or regaining signal: do not wait for the next retry tick. */
  private wake = (): void => {
    if (this.destroyed || this.status === 'takeover' || document.visibilityState !== 'visible') return
    if (this.status !== 'reconnecting' && this.status !== 'connecting') return
    this.attempts = 0
    this.reconnectNow()
  }

  /** Tell the host we are still here, and notice if the host has stopped answering. */
  private beat(): void {
    const now = Date.now()
    // A beat that comes long after the one before means this device was asleep, not the host.
    const slept = this.lastBeat > 0 && now - this.lastBeat > PING_MS * 3
    this.lastBeat = now
    if (this.destroyed || this.status !== 'connected') return
    if (this.lastPong > 0 && now - this.lastPong > HOST_QUIET_MS) {
      if (slept) {
        // We cannot tell when the host went, and our copy of the game is as old as our sleep:
        // start the wait from now and leave any takeover to a player who stayed awake.
        this.backup = null
        this.markLost(now)
      } else {
        // The host went quiet at its last answer, not just now.
        this.markLost(this.lastPong)
      }
      this.lastPong = 0
      this.setStatus('reconnecting')
      this.reconnectNow()
      this.scheduleRetry()
      return
    }
    this.sendRaw({ t: 'ping' })
  }

  private reconnectNow(): void {
    const peer = this.peer
    if (!peer || peer.destroyed) this.makePeer()
    else if (peer.disconnected) {
      try {
        peer.reconnect()
      } catch {
        /* the retry loop will try again */
      }
    } else this.connectToHost()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): GuestSnapshot => this.snapshot

  act(action: Action): void {
    this.sendRaw({ t: 'action', action })
  }

  react(emoji: string): void {
    this.sendRaw({ t: 'react', emoji })
  }

  leave(): void {
    this.sendRaw({ t: 'leave' })
    safeStorageRemove('wwmlab-lastcard-pid-' + this.code)
    GuestRoom.clearLast()
    this.setStatus('closed')
    this.destroy()
  }

  /** Hands the claimed peer over to a new HostRoom; this room will no longer destroy it. */
  takeClaim(): Claim | null {
    const c = this.claim
    if (!c) return null
    this.claim = null
    return { ...c, code: this.code, playerId: this.playerId, name: this.name }
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.dropProbe()
    if (this.claim) {
      try {
        this.claim.peer.destroy()
      } catch {
        /* ignore */
      }
      this.claim = null
    }
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.pingTimer) clearInterval(this.pingTimer)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.wake)
      window.removeEventListener('online', this.wake)
    }
    this.feed.clear()
    try {
      this.conn?.close()
    } catch {
      /* ignore */
    }
    try {
      this.peer?.destroy()
    } catch {
      /* ignore */
    }
    this.conn = null
    this.peer = null
    this.listeners.clear()
  }

  private buildSnapshot(): GuestSnapshot {
    return {
      code: this.code,
      status: this.status,
      rejectReason: this.rejectReason,
      view: this.view,
      reactions: this.feed.list,
      turnEndsAt: this.turnEndsAt,
    }
  }

  private commit(): void {
    if (this.destroyed) return
    this.snapshot = this.buildSnapshot()
    for (const l of [...this.listeners]) l()
  }

  private setStatus(s: GuestStatus): void {
    if (this.status === s) return
    this.status = s
    this.commit()
  }

  private markLost(at = Date.now()): void {
    if (this.lostAt === 0) this.lostAt = at
  }

  private dropProbe(): void {
    const p = this.probe
    this.probe = null
    if (!p) return
    try {
      p.destroy()
    } catch {
      /* ignore */
    }
  }

  /** If the host has been gone a while and we hold a backup, try to take over its peer id. */
  private maybeClaim(): void {
    const b = this.backup
    if (!b || !this.everConnected || this.status !== 'reconnecting' || this.probe || this.claim) return
    const now = Date.now()
    if (this.lostAt === 0 || now - this.lostAt < CLAIM_AFTER_MS) return
    if (now - this.lastProbeAt < CLAIM_GAP_MS) return
    if (!b.state.players.some((p) => p.id === this.playerId && !p.isBot)) return
    this.lastProbeAt = now
    const p = new Peer(hostPeerId(this.code))
    this.probe = p
    const onOpen = () => {
      if (this.destroyed || this.status !== 'reconnecting' || this.probe !== p || !this.backup) {
        if (this.probe === p) this.probe = null
        p.destroy()
        return
      }
      // The id is ours: nobody else is hosting this room.
      // The peer is handed to the new host room and fires 'open' again after every broker reconnect,
      // so nothing of ours may stay attached to it.
      p.off('open', onOpen)
      p.off('error', onError)
      this.probe = null
      this.stopRetry()
      this.claim = { peer: p, state: this.backup.state, formerHostId: this.backup.hostPlayerId }
      this.setStatus('takeover')
    }
    const onError = () => {
      if (this.probe !== p) return
      this.probe = null
      try {
        p.destroy()
      } catch {
        /* ignore */
      }
    }
    p.on('open', onOpen)
    p.on('error', onError)
  }

  private sendRaw(msg: unknown): void {
    try {
      if (this.conn?.open) this.conn.send(msg)
    } catch {
      /* ignore */
    }
  }

  private makePeer(): void {
    if (this.destroyed) return
    const peer = new Peer()
    this.peer = peer
    peer.on('open', () => {
      if (this.peer === peer) this.connectToHost()
    })
    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return
      try {
        peer.reconnect()
      } catch {
        /* retry loop will recover */
      }
    })
    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return
      const type = (err as { type?: string }).type
      if (type === 'peer-unavailable' && !this.everConnected && this.status === 'connecting' && Date.now() > this.graceUntil) {
        this.stopRetry()
        this.forgetIfLast()
        this.setStatus('not-found')
      }
      // Anything else is left to the retry loop.
    })
  }

  private connectToHost(): void {
    const peer = this.peer
    if (this.destroyed || !peer || peer.destroyed || !peer.open) return
    if (this.status === 'rejected' || this.status === 'not-found' || this.status === 'takeover') return
    const old = this.conn
    this.conn = null
    try {
      old?.close()
    } catch {
      /* ignore */
    }
    const conn = peer.connect(hostPeerId(this.code), { reliable: true })
    this.conn = conn
    this.lastPong = 0
    conn.on('open', () => {
      if (this.conn !== conn) return
      try {
        conn.send({ t: 'hello', playerId: this.playerId, name: this.name, canHost: true, avatar: getAvatar() })
        conn.send({ t: 'ping' }) // start the heartbeat at once, so a quick drop is still noticed
      } catch {
        /* retry loop */
      }
    })
    conn.on('data', (raw) => {
      if (this.conn !== conn) return
      const msg = parseHostMessage(raw)
      if (!msg) return
      if (msg.t === 'pong') {
        this.lastPong = Date.now()
        return
      }
      if (this.lastPong > 0) this.lastPong = Date.now()
      if (msg.t === 'backup') {
        this.backup = msg.state ? { state: msg.state, hostPlayerId: msg.hostPlayerId } : null
        return
      }
      if (msg.t === 'state') {
        // Back after a drop: any copy of the game we held is out of date. The host sends a new one if we are still the deputy.
        if (this.lostAt > 0) this.backup = null
        this.lostAt = 0
        if (this.probe && !this.claim) this.dropProbe()
        this.everConnected = true
        this.attempts = 0
        this.stopRetry()
        this.view = msg.view
        this.turnEndsAt = msg.view.turnTimer ? Date.now() + msg.view.turnTimer.left : null
        this.status = 'connected'
        safeStorageSet(LAST_KEY, JSON.stringify({ code: this.code, name: this.name, at: Date.now() }))
        this.commit()
      } else if (msg.t === 'react') {
        this.feed.add(msg.playerId, msg.emoji)
      } else {
        this.stopRetry()
        this.forgetIfLast()
        this.rejectReason = msg.reason
        this.status = 'rejected'
        this.commit()
      }
    })
    const lost = () => {
      if (this.conn !== conn || this.destroyed) return
      if (this.status === 'rejected' || this.status === 'closed' || this.status === 'not-found' || this.status === 'takeover') return
      if (this.everConnected) {
        this.markLost()
        this.setStatus('reconnecting')
      }
      this.scheduleRetry()
    }
    conn.on('close', lost)
    conn.on('error', lost)
  }

  /** The room turned us away or is gone: stop offering it on the home screen. */
  private forgetIfLast(): void {
    if (GuestRoom.loadLast()?.code === this.code) GuestRoom.clearLast()
  }

  private stopRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  private scheduleRetry(): void {
    if (this.destroyed || this.retryTimer) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (this.destroyed) return
      if (this.status === 'connected' || this.status === 'rejected' || this.status === 'not-found' || this.status === 'takeover') return
      if (this.backup && this.lostAt > 0 && Date.now() - this.lostAt > BACKUP_STALE_MS) this.backup = null
      this.maybeClaim()
      this.attempts += 1
      if (this.attempts > RETRY_MAX) {
        this.setStatus(this.everConnected ? 'closed' : 'not-found')
        return
      }
      this.reconnectNow()
      this.scheduleRetry()
    }, RETRY_MS)
  }
}
