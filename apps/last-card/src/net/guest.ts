import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Action, PlayerView } from '../game/types.ts'
import type { RejectReason } from './protocol.ts'
import { ReactionFeed } from './reactions.ts'
import type { Reaction } from './reactions.ts'
import {
  hostPeerId,
  parseHostMessage,
  randomId,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './protocol.ts'

export type GuestStatus = 'connecting' | 'connected' | 'reconnecting' | 'rejected' | 'not-found' | 'closed'

export interface GuestSnapshot {
  code: string
  status: GuestStatus
  rejectReason: RejectReason | null
  view: PlayerView | null
  reactions: Reaction[]
}

const RETRY_MS = 2000
const RETRY_MAX = 30 // ~60 s

export class GuestRoom {
  private readonly code: string
  private readonly name: string
  private readonly playerId: string
  private peer: Peer | null = null
  private conn: DataConnection | null = null
  private status: GuestStatus = 'connecting'
  private rejectReason: RejectReason | null = null
  private view: PlayerView | null = null
  private everConnected = false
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
    this.snapshot = this.buildSnapshot()
    this.makePeer()
    this.scheduleRetry()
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
    this.setStatus('closed')
    this.destroy()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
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
      if (type === 'peer-unavailable' && !this.everConnected && this.status === 'connecting') {
        this.stopRetry()
        this.setStatus('not-found')
      }
      // Anything else is left to the retry loop.
    })
  }

  private connectToHost(): void {
    const peer = this.peer
    if (this.destroyed || !peer || peer.destroyed || !peer.open) return
    if (this.status === 'rejected' || this.status === 'not-found') return
    const old = this.conn
    this.conn = null
    try {
      old?.close()
    } catch {
      /* ignore */
    }
    const conn = peer.connect(hostPeerId(this.code), { reliable: true })
    this.conn = conn
    conn.on('open', () => {
      if (this.conn !== conn) return
      try {
        conn.send({ t: 'hello', playerId: this.playerId, name: this.name })
      } catch {
        /* retry loop */
      }
    })
    conn.on('data', (raw) => {
      if (this.conn !== conn) return
      const msg = parseHostMessage(raw)
      if (!msg) return
      if (msg.t === 'state') {
        this.everConnected = true
        this.attempts = 0
        this.stopRetry()
        this.view = msg.view
        this.status = 'connected'
        this.commit()
      } else if (msg.t === 'react') {
        this.feed.add(msg.playerId, msg.emoji)
      } else {
        this.stopRetry()
        this.rejectReason = msg.reason
        this.status = 'rejected'
        this.commit()
      }
    })
    const lost = () => {
      if (this.conn !== conn || this.destroyed) return
      if (this.status === 'rejected' || this.status === 'closed' || this.status === 'not-found') return
      if (this.everConnected) this.setStatus('reconnecting')
      this.scheduleRetry()
    }
    conn.on('close', lost)
    conn.on('error', lost)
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
        this.setStatus(this.everConnected ? 'closed' : 'not-found')
        return
      }
      const peer = this.peer
      if (!peer || peer.destroyed) this.makePeer()
      else if (peer.disconnected) {
        try {
          peer.reconnect()
        } catch {
          /* next tick */
        }
      } else this.connectToHost()
      this.scheduleRetry()
    }, RETRY_MS)
  }
}
