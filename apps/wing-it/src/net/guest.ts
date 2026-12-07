import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { BirdListener, PosReport, RoomLink, RoomView } from '../game/types.ts'
import type { RejectReason } from './protocol.ts'
import { ReactionFeed } from './reactions.ts'
import type { Reaction } from './reactions.ts'
import { hostPeerId, parseHostMessage, PLAYER_ID_RE, PROTO, randomId, safeStorageGet, safeStorageRemove, safeStorageSet } from './protocol.ts'

export type GuestStatus = 'connecting' | 'connected' | 'reconnecting' | 'rejected' | 'not-found' | 'closed'

export interface GuestSnapshot {
  code: string
  status: GuestStatus
  rejectReason: RejectReason | null
  view: RoomView | null
  /** The room is listed, but a direct link to the host's device has not opened after a fair wait. */
  blocked: boolean
  reactions: Reaction[]
  /** When the birds take off, on this device's clock, or null outside a race. */
  startAt: number | null
}

/** The room this device was last playing in as a guest, so the home screen can offer the way back. */
export interface LastRoom {
  code: string
  name: string
}

const RETRY_MS = 2000
const RETRY_MAX = 45 // ~90 s
/** Retries without ever reaching a room that is there, before saying the network is in the way. */
const BLOCKED_AFTER = 10
/** An attempt to reach the host is given this long before another replaces it. */
const CONNECT_PATIENCE_MS = 8000
const LAST_KEY = 'wwmlab-wingit-last'
const PID_KEY = 'wwmlab-wingit-pid-'
const PING_MS = 2500
/** A host that answers heartbeats and then goes quiet for this long is treated as lost. */
const HOST_QUIET_MS = 9000
/** A room nobody has touched for this long is not offered again. */
const LAST_MAX_AGE_MS = 3 * 60 * 60 * 1000

export class GuestRoom implements RoomLink {
  private readonly code: string
  private readonly name: string
  private bird: number
  private hat: number
  private readonly playerId: string
  private peer: Peer | null = null
  private conn: DataConnection | null = null
  /** A second, faster channel that carries only positions. */
  private posConn: DataConnection | null = null
  private status: GuestStatus = 'connecting'
  private rejectReason: RejectReason | null = null
  private view: RoomView | null = null
  private raceId = -1
  private startAt: number | null = null
  /** Round trip to the host in milliseconds, from the heartbeat. */
  private rtt = 0
  private posCount = 0
  private birdsSeen = 0
  private birdListener: BirdListener | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  /** When the host last answered a heartbeat on the current connection; 0 until it has. */
  private lastPong = 0
  private everConnected = false
  private blocked = false
  /** When the current attempt to reach the host began, or 0 if it is known to have failed. */
  private connStarted = 0
  private attempts = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false
  private readonly listeners = new Set<() => void>()
  private readonly feed = new ReactionFeed(() => this.commit())
  private snapshot: GuestSnapshot

  constructor(code: string, name: string, bird: number, hat = 0) {
    this.code = code
    this.name = name
    this.bird = bird
    this.hat = hat
    let id = safeStorageGet(PID_KEY + code)
    if (!id || !PLAYER_ID_RE.test(id)) {
      id = randomId()
      safeStorageSet(PID_KEY + code, id)
    }
    this.playerId = id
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

  static clearLast(): void {
    safeStorageRemove(LAST_KEY)
  }

  /** Try again after the connection was given up on. The seat is still ours if the host is still there. */
  retry(): void {
    if (this.destroyed || this.status === 'connected') return
    this.attempts = 0
    this.blocked = false
    this.rejectReason = null
    this.status = this.everConnected ? 'reconnecting' : 'connecting'
    this.commit()
    this.reconnectNow()
    this.scheduleRetry()
  }

  /** A phone coming back from the lock screen or regaining signal: do not wait for the next retry tick. */
  private wake = (): void => {
    if (this.destroyed || document.visibilityState !== 'visible') return
    if (this.status !== 'reconnecting' && this.status !== 'connecting') return
    this.attempts = 0
    this.reconnectNow()
  }

  /** Tell the host we are still here, and notice if the host has stopped answering. */
  private beat(): void {
    if (this.destroyed || this.status !== 'connected') return
    if (this.lastPong > 0 && Date.now() - this.lastPong > HOST_QUIET_MS) {
      this.lastPong = 0
      this.setStatus('reconnecting')
      this.reconnectNow()
      this.scheduleRetry()
      return
    }
    this.sendRaw({ t: 'ping', c: Date.now() })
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

  setBird(bird: number): void {
    this.bird = bird
    this.sendRaw({ t: 'bird', bird })
  }

  setHat(hat: number): void {
    this.hat = hat
    this.sendRaw({ t: 'hat', hat })
  }

  react(emoji: string): void {
    this.sendRaw({ t: 'react', emoji })
  }

  sendPos(raceId: number, p: PosReport): void {
    const msg = { t: 'pos', r: raceId, n: this.posCount++, p: [Math.round(p.x * 10) / 10, Math.round(p.y), Math.round(p.vy), p.gates, p.state, p.crashes, Math.round(p.finishMs), Math.round(p.at), Math.round(p.score)] }
    try {
      if (this.posConn?.open) this.posConn.send(msg)
      else if (this.conn?.open) this.conn.send(msg)
    } catch {
      /* ignore */
    }
  }

  setBirdListener(fn: BirdListener | null): void {
    this.birdListener = fn
  }

  leave(): void {
    this.sendRaw({ t: 'leave' })
    safeStorageRemove(PID_KEY + this.code)
    GuestRoom.clearLast()
    this.setStatus('closed')
    this.destroy()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.pingTimer) clearInterval(this.pingTimer)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.wake)
      window.removeEventListener('online', this.wake)
    }
    this.feed.clear()
    for (const c of [this.posConn, this.conn]) {
      try {
        c?.close()
      } catch {
        /* ignore */
      }
    }
    try {
      this.peer?.destroy()
    } catch {
      /* ignore */
    }
    this.conn = null
    this.posConn = null
    this.peer = null
    this.listeners.clear()
    this.birdListener = null
  }

  private buildSnapshot(): GuestSnapshot {
    return {
      code: this.code,
      status: this.status,
      rejectReason: this.rejectReason,
      view: this.view,
      blocked: this.blocked,
      reactions: this.feed.list,
      startAt: this.view?.phase === 'race' ? this.startAt : null,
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
      if (type === 'peer-unavailable') this.connStarted = 0
      if (type === 'peer-unavailable' && !this.everConnected && this.status === 'connecting') {
        this.stopRetry()
        this.forgetIfLast()
        this.setStatus('not-found')
      }
      // Anything else is left to the retry loop.
    })
  }

  private onHostData(raw: unknown): void {
    const msg = parseHostMessage(raw)
    if (!msg) return
    if (msg.t === 'birds') {
      // Positions may arrive out of order; an older set is of no use.
      if (msg.r === this.raceId && msg.n > this.birdsSeen) {
        this.birdsSeen = msg.n
        this.birdListener?.(msg.r, msg.b)
      }
      return
    }
    if (msg.t === 'pong') {
      this.lastPong = Date.now()
      const trip = this.lastPong - msg.c
      if (msg.c > 0 && trip >= 0 && trip < 5000) this.rtt = this.rtt ? Math.min(this.rtt, trip) : trip
      return
    }
    if (this.lastPong > 0) this.lastPong = Date.now()
    if (msg.t === 'state' && msg.v !== PROTO) {
      // The host's page is older or newer than this one: the two would not fly the same race.
      this.stopRetry()
      this.rejectReason = 'version'
      this.status = 'rejected'
      this.commit()
      return
    }
    if (msg.t === 'state') {
      this.everConnected = true
      this.blocked = false
      this.attempts = 0
      this.stopRetry()
      const race = msg.view.race
      if (msg.view.phase === 'race' && race && msg.elapsed !== null && (race.id !== this.raceId || this.startAt === null)) {
        // Work out take-off on this device's own clock, allowing for the message's time in flight.
        this.raceId = race.id
        this.birdsSeen = 0
        this.startAt = Date.now() - msg.elapsed - this.rtt / 2
      }
      if (msg.view.phase !== 'race') this.startAt = null
      this.view = msg.view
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
  }

  private connectToHost(): void {
    const peer = this.peer
    if (this.destroyed || !peer || peer.destroyed || !peer.open) return
    if (this.status === 'rejected' || this.status === 'not-found') return
    for (const old of [this.posConn, this.conn]) {
      try {
        old?.close()
      } catch {
        /* ignore */
      }
    }
    this.posConn = null
    const conn = peer.connect(hostPeerId(this.code), { reliable: true })
    this.conn = conn
    this.connStarted = Date.now()
    this.lastPong = 0
    conn.on('open', () => {
      if (this.conn !== conn) return
      try {
        conn.send({ t: 'hello', playerId: this.playerId, name: this.name, bird: this.bird, hat: this.hat, v: PROTO })
        conn.send({ t: 'ping', c: Date.now() }) // start the heartbeat at once, so a quick drop is still noticed
      } catch {
        /* retry loop */
      }
      this.openPosChannel(peer, conn)
    })
    conn.on('data', (raw) => {
      if (this.conn === conn) this.onHostData(raw)
    })
    const lost = () => {
      if (this.conn !== conn || this.destroyed) return
      if (this.status === 'rejected' || this.status === 'closed' || this.status === 'not-found') return
      this.connStarted = 0
      if (this.everConnected) this.setStatus('reconnecting')
      this.scheduleRetry()
    }
    conn.on('close', lost)
    conn.on('error', lost)
  }

  /**
   * Positions go over a channel that does not hold newer messages back while an older one is
   * re-sent. If it never opens, they travel on the main channel and the game still works.
   */
  private openPosChannel(peer: Peer, main: DataConnection): void {
    try {
      const pos = peer.connect(hostPeerId(this.code), { reliable: false, serialization: 'json', label: 'pos', metadata: { pos: this.playerId } })
      pos.on('open', () => {
        if (this.conn === main && !this.destroyed) this.posConn = pos
        else pos.close()
      })
      pos.on('data', (raw) => {
        if (this.posConn === pos) this.onHostData(raw)
      })
      const drop = () => {
        if (this.posConn === pos) this.posConn = null
      }
      pos.on('close', drop)
      pos.on('error', drop)
    } catch {
      /* the main channel carries positions instead */
    }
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
      if (this.status === 'connected' || this.status === 'rejected' || this.status === 'not-found') return
      this.attempts += 1
      if (this.attempts > RETRY_MAX) {
        this.setStatus(this.everConnected || this.blocked ? 'closed' : 'not-found')
        return
      }
      // The broker answers and has not said the room is missing, yet the link to the host never opens.
      if (!this.everConnected && !this.blocked && this.attempts >= BLOCKED_AFTER && this.peer?.open) {
        this.blocked = true
        this.commit()
      }
      // On a slow link the handshake can take several seconds: leave an attempt that is still under way alone.
      const underWay = this.conn !== null && !this.conn.open && this.connStarted > 0 && Date.now() - this.connStarted < CONNECT_PATIENCE_MS
      if (!underWay || !this.peer?.open) this.reconnectNow()
      this.scheduleRetry()
    }, RETRY_MS)
  }
}
