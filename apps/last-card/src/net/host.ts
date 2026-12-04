import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Action, GameState, HouseRules, PlayerView } from '../game/types.ts'
import { MAX_PLAYERS, MIN_PLAYERS } from '../game/types.ts'
import {
  addPlayer,
  applyAction,
  createLobby,
  normalizeRules,
  removePlayer,
  setConnected,
  setRules,
  startRound,
} from '../game/rules.ts'
import { chooseBotAction } from '../game/bot.ts'
import { toView } from '../game/view.ts'
import type { HostMessage, RejectReason } from './protocol.ts'
import { isReaction, ReactionFeed } from './reactions.ts'
import type { Reaction } from './reactions.ts'
import {
  generateCode,
  hostPeerId,
  parseGuestMessage,
  randomId,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './protocol.ts'

const SAVE_KEY = 'wwmlab-lastcard-host'
const BOT_DELAY_MS = 900
const OFFLINE_GRACE_MS = 8000
/** How long a person has to say "Last card" before a bot catches them. */
const BOT_CATCH_MS = 2500
/** While someone can be caught, the next bot waits this long so people get a chance to tap. */
const CATCH_WINDOW_MS = 3000
/** Chance that a bot forgets to say "Last card". */
const BOT_FORGET = 0.15
/** A player's reactions closer together than this are dropped. */
const REACT_GAP_MS = 700
const ID_RETRY_MS = 2000
const ID_RETRY_MAX = 6
const BOT_NAMES = ['Mei', 'Arjun', 'Sofia', 'Kenji', 'Zara', 'Omar', 'Lena', 'Ravi']

export type HostStatus = 'connecting' | 'open' | 'error'

export interface HostSnapshot {
  code: string
  status: HostStatus
  error: string | null
  state: GameState
  view: PlayerView
  reactions: Reaction[]
}

export interface SavedHost {
  code: string
  state: GameState
  hostPlayerId: string
}

export class HostRoom {
  private code: string
  private state: GameState
  private readonly hostPlayerId: string
  private readonly resumed: boolean
  private peer: Peer | null = null
  private status: HostStatus = 'connecting'
  private error: string | null = null
  private idRetries = 0
  private destroyed = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  /** Who the bots are waiting to catch, and when; kept so unrelated updates do not restart the countdown. */
  private catchFor: string | null = null
  private catchAt = 0
  private readonly conns = new Map<string, DataConnection>()
  private readonly connPlayer = new Map<DataConnection, string>()
  private readonly listeners = new Set<() => void>()
  private readonly feed = new ReactionFeed(() => this.commit())
  private readonly lastReact = new Map<string, number>()
  private snapshot: HostSnapshot

  constructor(hostName: string, resume?: SavedHost) {
    if (resume) {
      this.code = resume.code
      this.hostPlayerId = resume.hostPlayerId
      this.resumed = true
      let s = structuredClone(resume.state)
      s.rules = normalizeRules(s.rules) // saves from before house rules existed
      // Guests must re-attach with hello; until then they are offline.
      for (const p of s.players) {
        if (!p.isBot && p.id !== this.hostPlayerId) s = setConnected(s, p.id, false)
      }
      this.state = setConnected(s, this.hostPlayerId, true)
    } else {
      this.code = generateCode()
      this.hostPlayerId = randomId()
      this.resumed = false
      this.state = addPlayer(createLobby(), this.hostPlayerId, hostName, false)
    }
    this.snapshot = this.buildSnapshot()
    this.persist()
    this.createPeer()
    this.schedule()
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

  get playerId(): string {
    return this.hostPlayerId
  }

  // ---------- public host controls ----------

  addBot(): void {
    if (this.state.phase !== 'lobby' || this.state.players.length >= MAX_PLAYERS) return
    const used = new Set(this.state.players.map((p) => p.name))
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.state.players.length}`
    this.setState(addPlayer(this.state, 'bot' + randomId(10), name, true))
  }

  removePlayer(id: string): void {
    if (id === this.hostPlayerId) return
    const next = removePlayer(this.state, id)
    if (next === this.state) return
    const conn = this.conns.get(id)
    if (conn) {
      this.send(conn, { t: 'reject', reason: 'bad-request' })
      this.detach(conn)
    }
    this.setState(next)
  }

  setRules(rules: HouseRules): void {
    this.setState(setRules(this.state, rules))
  }

  react(emoji: string): void {
    this.reactFor(this.hostPlayerId, emoji)
  }

  start(): void {
    if (this.state.phase !== 'lobby' || this.state.players.length < MIN_PLAYERS) return
    this.setState(startRound(this.state, Math.random))
  }

  nextRound(): void {
    if (this.state.phase !== 'roundOver' || this.state.players.length < MIN_PLAYERS) return
    this.setState(startRound(this.state, Math.random))
  }

  act(action: Action): void {
    this.applyFor(this.hostPlayerId, action)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.clearTimer()
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.feed.clear()
    for (const c of this.conns.values()) {
      try {
        c.close()
      } catch {
        /* ignore */
      }
    }
    this.conns.clear()
    this.connPlayer.clear()
    try {
      this.peer?.destroy()
    } catch {
      /* ignore */
    }
    this.peer = null
    HostRoom.clearSaved()
    this.listeners.clear()
  }

  // ---------- state plumbing ----------

  private buildSnapshot(): HostSnapshot {
    return {
      code: this.code,
      status: this.status,
      error: this.error,
      state: this.state,
      view: toView(this.state, this.hostPlayerId, { roomCode: this.code, hostPlayerId: this.hostPlayerId }),
      reactions: this.feed.list,
    }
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

  private setState(next: GameState): void {
    if (this.destroyed || next === this.state) return
    this.state = next
    this.persist()
    this.schedule()
    this.broadcast()
    this.commit()
  }

  private persist(): void {
    const saved: SavedHost = { code: this.code, state: this.state, hostPlayerId: this.hostPlayerId }
    safeStorageSet(SAVE_KEY, JSON.stringify(saved), 'session')
  }

  private applyFor(playerId: string, action: Action): void {
    const r = applyAction(this.state, playerId, action, Math.random)
    if (!r.error) this.setState(r.state)
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /** Single timer: bots move after a short delay; offline humans are played by the bot after a grace period. */
  private schedule(): void {
    this.clearTimer()
    if (this.destroyed || this.state.phase !== 'playing') {
      this.catchFor = null
      return
    }
    const p = this.state.players[this.state.turn]
    const slow = this.state.players.find((x) => x.id === this.state.uncalled)
    let delay: number | null = null
    if (p.isBot) delay = slow ? CATCH_WINDOW_MS : BOT_DELAY_MS
    else if (!p.connected && p.id !== this.hostPlayerId) delay = OFFLINE_GRACE_MS
    // A bot catches a person who forgot to call. Bots do not catch each other.
    const catcher = slow && !slow.isBot ? this.state.players.find((x) => x.isBot) : undefined
    let catchIn = 0
    if (catcher && slow) {
      if (this.catchFor !== slow.id) {
        this.catchFor = slow.id
        this.catchAt = Date.now() + BOT_CATCH_MS
      }
      catchIn = Math.max(0, this.catchAt - Date.now())
    } else {
      this.catchFor = null
    }
    if (catcher && (delay === null || catchIn < delay)) {
      this.arm(catchIn, () => this.applyFor(catcher.id, { type: 'catch' }))
    } else if (delay !== null) {
      this.arm(delay, () => {
        const cur = this.state.players[this.state.turn]
        const forget = cur.isBot ? BOT_FORGET : 0
        const first = chooseBotAction(this.state, cur.id, forget)
        this.applyFor(cur.id, first)
        // Saying "Last card" is not a move; make the move in the same beat.
        if (first.type === 'call' && this.state.phase === 'playing' && this.state.players[this.state.turn].id === cur.id) {
          this.applyFor(cur.id, chooseBotAction(this.state, cur.id, forget))
        }
      })
    }
  }

  private arm(delay: number, run: () => void): void {
    const version = this.state.version
    this.timer = setTimeout(() => {
      this.timer = null
      if (this.destroyed || this.state.version !== version) return
      run()
    }, delay)
  }

  private send(conn: DataConnection, msg: HostMessage): void {
    try {
      if (conn.open) conn.send(msg)
    } catch {
      /* connection gone */
    }
  }

  private broadcast(): void {
    for (const [pid, conn] of this.conns) {
      this.send(conn, {
        t: 'state',
        view: toView(this.state, pid, { roomCode: this.code, hostPlayerId: this.hostPlayerId }),
      })
    }
  }

  // ---------- networking ----------

  private createPeer(): void {
    if (this.destroyed) return
    const peer = new Peer(hostPeerId(this.code))
    this.peer = peer
    peer.on('open', () => {
      if (this.peer !== peer) return
      this.status = 'open'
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
    conn.on('data', (raw) => this.onData(conn, raw))
    conn.on('close', () => this.onClose(conn))
    conn.on('error', () => this.onClose(conn))
  }

  private onData(conn: DataConnection, raw: unknown): void {
    if (this.destroyed) return
    const msg = parseGuestMessage(raw)
    if (!msg) return
    if (msg.t === 'hello') {
      this.onHello(conn, msg.playerId, msg.name)
      return
    }
    const pid = this.connPlayer.get(conn)
    if (!pid || this.conns.get(pid) !== conn) return
    if (msg.t === 'action') {
      this.applyFor(pid, msg.action)
    } else if (msg.t === 'react') {
      this.reactFor(pid, msg.emoji)
    } else if (msg.t === 'leave') {
      this.detach(conn)
      if (this.state.phase === 'playing') this.setState(setConnected(this.state, pid, false))
      else this.setState(removePlayer(this.state, pid))
    }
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

  private onHello(conn: DataConnection, playerId: string, name: string): void {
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
      this.setState(setConnected(this.state, playerId, true))
      this.broadcast() // setState is a no-op if already connected; make sure this guest gets a view
      return
    }
    if (this.state.phase !== 'lobby') {
      this.reject(conn, 'in-progress')
      return
    }
    if (this.state.players.length >= MAX_PLAYERS) {
      this.reject(conn, 'full')
      return
    }
    this.conns.set(playerId, conn)
    this.connPlayer.set(conn, playerId)
    this.setState(addPlayer(this.state, playerId, name, false))
  }

  /** Forget a connection (without treating it as a drop) and close it. */
  private detach(conn: DataConnection): void {
    const pid = this.connPlayer.get(conn)
    this.connPlayer.delete(conn)
    if (pid && this.conns.get(pid) === conn) this.conns.delete(pid)
    try {
      conn.close()
    } catch {
      /* ignore */
    }
  }

  private onClose(conn: DataConnection): void {
    if (this.destroyed) return
    const pid = this.connPlayer.get(conn)
    if (!pid) return
    this.connPlayer.delete(conn)
    if (this.conns.get(pid) !== conn) return // superseded by a newer connection
    this.conns.delete(pid)
    if (this.state.phase === 'lobby') this.setState(removePlayer(this.state, pid))
    else this.setState(setConnected(this.state, pid, false))
  }
}
