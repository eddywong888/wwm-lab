import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Action, GameState, Phase, PhaseTimer, PlayerView, Settings } from '../game/types.ts'
import { MAX_BOTS, MAX_PLAYERS, MIN_PLAYERS } from '../game/types.ts'
import {
  addPlayer,
  advance,
  applyAction,
  createLobby,
  moveOnIfReady,
  normalizeState,
  phaseSeconds,
  removePlayer,
  reseat,
  setConnected,
  setSettings,
  startGame,
  toLobby,
  waitingOn,
} from '../game/rules.ts'
import type { ActionError } from '../game/rules.ts'
import { chooseBotAction } from '../game/bot.ts'
import { toView } from '../game/view.ts'
import type { HostMessage, RejectReason } from './protocol.ts'
import {
  STORE,
  generateCode,
  hostPeerId,
  parseGuestMessage,
  randomId,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './protocol.ts'

const SAVE_KEY = STORE + 'host'
/** Bots take a moment to "think", so their answers do not all arrive at once. */
const BOT_MIN_MS = 2500
const BOT_MAX_MS = 6500
/** When the round is waiting only for someone who dropped out, they get this long to come back. */
const OFFLINE_GRACE_MS = 7000
/** A guest that sends heartbeats and then goes quiet for this long is treated as dropped. */
const STALE_MS = 8000
const SWEEP_MS = 2000
const ID_RETRY_MS = 2000
const ID_RETRY_MAX = 6
/** How many rounds of retries a host makes for its own id before giving up. */
const ID_ROUNDS_MAX = 5
const TAKEN_CHECK_MS = 6000
/** A removed player's page may not hear that it was removed, and would walk back in: it is kept out this long. */
const KICK_MS = 15000
const BOT_NAMES = ['Bubbles', 'Finn', 'Splash', 'Guppy']

export type HostStatus = 'connecting' | 'open' | 'error' | 'taken'

export interface HostSnapshot {
  code: string
  status: HostStatus
  error: string | null
  state: GameState
  view: PlayerView
  /** When the clock for this phase runs out, on this device's clock, or null. */
  timerEndsAt: number | null
}

export interface SavedHost {
  code: string
  state: GameState
  hostPlayerId: string
}

/** Extra things a takeover brings: the peer that already owns the room's id, and who hosted before. */
export interface HostOptions {
  peer?: Peer
  formerHostId?: string
}

export class HostRoom {
  private code: string
  private state: GameState
  private readonly hostPlayerId: string
  private readonly resumed: boolean
  private everGuest = false
  /** Players who said they can take over as host. */
  private readonly canHost = new Set<string>()
  private deputyId: string | null = null
  private readonly takeoverPeer: Peer | null
  private takeoverUsed = false
  private peer: Peer | null = null
  private status: HostStatus = 'connecting'
  private error: string | null = null
  private idRetries = 0
  private idRounds = 0
  private destroyed = false
  /** Moves bots, and moves the round on when it waits only for people who have gone. */
  private timer: ReturnType<typeof setTimeout> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  /** The clock: which phase it is running for, and when it ends. */
  private phaseTimer: ReturnType<typeof setTimeout> | null = null
  private phaseKey: string | null = null
  private phaseDeadline = 0
  private phaseTotal = 0
  /** Heartbeats: when each connection was last heard from. Only connections that send them are listed. */
  private readonly lastSeen = new Map<DataConnection, number>()
  private readonly sweep: ReturnType<typeof setInterval>
  private readonly conns = new Map<string, DataConnection>()
  private readonly connPlayer = new Map<DataConnection, string>()
  private readonly listeners = new Set<() => void>()
  /** Players the host removed, and when. */
  private readonly kicked = new Map<string, number>()
  /** The secret each guest showed when it first sat down. Never sent to anyone. */
  private readonly keys = new Map<string, string>()
  private snapshot: HostSnapshot

  constructor(hostName: string, resume?: SavedHost, opts?: HostOptions) {
    this.takeoverPeer = opts?.peer ?? null
    if (resume) {
      this.code = resume.code
      this.hostPlayerId = resume.hostPlayerId
      this.resumed = true
      let s = normalizeState(resume.state) // saves from an older version of the page
      // Guests must re-attach with hello; until then they are away.
      s = {
        ...s,
        players: s.players.map((p) => (p.isBot ? p : { ...p, connected: p.id === this.hostPlayerId })),
        version: s.version + 1,
      }
      if (opts?.formerHostId && (s.phase === 'lobby' || s.phase === 'final')) s = removePlayer(s, opts.formerHostId)
      this.state = s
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
    this.snapshot = this.buildSnapshot() // the clock has started
    this.sweep = setInterval(() => this.dropQuiet(), SWEEP_MS)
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

  /** The host's own display name. */
  get name(): string {
    return this.state.players.find((p) => p.id === this.hostPlayerId)?.name ?? ''
  }

  // ---------- public host controls ----------

  addBot(): void {
    if (this.state.phase !== 'lobby' || this.state.players.length >= MAX_PLAYERS) return
    if (this.state.players.filter((p) => p.isBot).length >= MAX_BOTS) return
    const used = new Set(this.state.players.map((p) => p.name))
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.state.players.length}`
    this.setState(addPlayer(this.state, 'bot' + randomId(10), name, true))
  }

  removePlayer(id: string): void {
    if (id === this.hostPlayerId) return
    const next = removePlayer(this.state, id)
    if (next === this.state) return
    this.kicked.set(id, Date.now())
    this.keys.delete(id)
    const conn = this.conns.get(id)
    if (conn) {
      // Forget the connection now, but close it only after the message has had time to leave.
      this.lastSeen.delete(conn)
      this.connPlayer.delete(conn)
      this.conns.delete(id)
      this.reject(conn, 'bad-request')
    }
    this.setState(next)
  }

  setSettings(settings: Settings): void {
    this.setState(setSettings(this.state, settings))
  }

  start(): void {
    if (this.state.players.length < MIN_PLAYERS) return
    this.setState(startGame(this.state, Math.random))
  }

  /**
   * Moves the game on: ends the writing or the voting early, or goes from the answers to the next
   * question. `phase` and `round` say which screen the host tapped on; if the game has already left
   * it (the clock ran out at the same moment, or a second tap), nothing happens.
   */
  next(phase: Phase, round: number): void {
    if (this.state.phase !== phase || this.state.round !== round) return
    this.setState(advance(this.state, Math.random))
  }

  /** After a game: back to the lobby with the same players. */
  playAgain(): void {
    this.setState(toLobby(this.state))
  }

  act(action: Action): ActionError | null {
    return this.applyFor(this.hostPlayerId, action)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.clearTimer()
    if (this.phaseTimer) clearTimeout(this.phaseTimer)
    clearInterval(this.sweep)
    this.lastSeen.clear()
    if (this.retryTimer) clearTimeout(this.retryTimer)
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
      view: toView(this.state, this.hostPlayerId, this.meta()),
      timerEndsAt: this.phaseKey ? this.phaseDeadline : null,
    }
  }

  private meta(): { roomCode: string; hostPlayerId: string; timer: PhaseTimer | null } {
    return {
      roomCode: this.code,
      hostPlayerId: this.hostPlayerId,
      timer: this.phaseKey ? { total: this.phaseTotal, left: Math.max(0, this.phaseDeadline - Date.now()) } : null,
    }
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

  private applyFor(playerId: string, action: Action): ActionError | null {
    const r = applyAction(this.state, playerId, action, Math.random)
    if (!r.error) this.setState(r.state)
    return r.error ?? null
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /** One timer: the next bot answers after a pause, or a round that waits only for absent players moves on. */
  private schedule(): void {
    this.clearTimer()
    this.schedulePhaseTimer()
    const s = this.state
    if (this.destroyed || (s.phase !== 'write' && s.phase !== 'vote')) return
    const waiting = waitingOn(s)
    if (waiting.length === 0) {
      this.arm(OFFLINE_GRACE_MS, () => this.setState(moveOnIfReady(this.state, Math.random)))
      return
    }
    const bot = waiting.find((p) => p.isBot)
    if (!bot) return
    this.arm(BOT_MIN_MS + Math.random() * (BOT_MAX_MS - BOT_MIN_MS), () => {
      const action = chooseBotAction(this.state, bot.id, Math.random)
      if (action) this.applyFor(bot.id, action)
    })
  }

  /** The clock for writing and for voting. It starts once per phase and is not restarted by anything a player does. */
  private schedulePhaseTimer(): void {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer)
      this.phaseTimer = null
    }
    const s = this.state
    const seconds = this.destroyed ? 0 : phaseSeconds(s.settings, s.phase)
    if (seconds === 0) {
      this.phaseKey = null
      return
    }
    const key = `${s.game}:${s.round}:${s.phase}`
    if (key !== this.phaseKey) {
      this.phaseKey = key
      this.phaseTotal = seconds * 1000
      this.phaseDeadline = Date.now() + this.phaseTotal
    }
    this.phaseTimer = setTimeout(() => {
      this.phaseTimer = null
      if (this.destroyed || this.phaseKey !== key) return
      this.setState(advance(this.state, Math.random))
    }, Math.max(0, this.phaseDeadline - Date.now()))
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

  /** The first person in seat order who can take over: not a bot, not us, still connected, and able to. */
  private pickDeputy(): string | null {
    for (const p of this.state.players) {
      if (p.isBot || p.id === this.hostPlayerId || !this.canHost.has(p.id)) continue
      if (this.conns.get(p.id)?.open) return p.id
    }
    return null
  }

  private broadcast(): void {
    for (const [pid, conn] of this.conns) {
      this.send(conn, { t: 'state', view: toView(this.state, pid, this.meta()) })
    }
    // The deputy also keeps a full copy of the game, so it can carry on if this tab goes away.
    const deputy = this.pickDeputy()
    if (deputy !== this.deputyId) {
      const prev = this.deputyId ? this.conns.get(this.deputyId) : undefined
      if (prev?.open) this.send(prev, { t: 'backup', state: null, hostPlayerId: this.hostPlayerId })
      this.deputyId = deputy
    }
    const conn = deputy ? this.conns.get(deputy) : undefined
    if (conn) this.send(conn, { t: 'backup', state: this.state, hostPlayerId: this.hostPlayerId })
  }

  // ---------- networking ----------

  private createPeer(): void {
    if (this.destroyed) return
    // A takeover hands us a peer that already owns the id; only the first attempt may use it.
    let given = this.takeoverPeer && !this.takeoverUsed ? this.takeoverPeer : null
    if (given?.destroyed) given = null
    this.takeoverUsed = true
    const peer = given ?? new Peer(hostPeerId(this.code))
    this.peer = peer
    peer.on('open', () => {
      if (this.peer !== peer) return
      this.status = 'open'
      this.error = null
      this.idRetries = 0
      this.idRounds = 0
      this.commit()
    })
    if (given?.disconnected) {
      // It lost the broker before we got here, and that event has already gone by.
      try {
        given.reconnect()
      } catch {
        /* the next event will retry */
      }
    } else if (given?.open) {
      this.status = 'open'
      this.error = null
      this.commit()
    }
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
        this.error = 'Trouble reaching the connection service. Trying again…'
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
      if (this.resumed || this.everGuest) {
        // Either someone took the room over while we were away, or the broker is still holding
        // our own old registration. Find out which before giving the room up.
        this.checkTaken()
      } else {
        this.status = 'error'
        this.error = 'That room code is already in use. Leave and create a new room.'
        this.commit()
      }
      return
    }
    this.status = 'connecting'
    this.commit()
    if (!this.resumed && !this.everGuest && this.state.phase === 'lobby' && this.conns.size === 0) {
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

  /** Dials our own room code as a stranger. Only a live host answers, so an answer means the room was taken over. */
  private checkTaken(): void {
    this.idRounds += 1
    const probe = new Peer()
    let done = false
    const finish = (taken: boolean) => {
      if (done) return
      done = true
      clearTimeout(timeout)
      try {
        probe.destroy()
      } catch {
        /* ignore */
      }
      if (this.destroyed) return
      if (taken) {
        this.status = 'taken'
        this.error = 'Another player is hosting this room now.'
        this.commit()
      } else if (this.idRounds >= ID_ROUNDS_MAX) {
        this.status = 'error'
        this.error = 'That room code is already in use. Leave and create a new room.'
        this.commit()
      } else {
        // Nobody answered: the broker has not let go of our old registration yet. Keep trying.
        this.idRetries = 0
        this.createPeer()
      }
    }
    const timeout = setTimeout(() => finish(false), TAKEN_CHECK_MS)
    probe.on('open', () => {
      const conn = probe.connect(hostPeerId(this.code))
      conn.on('open', () => finish(true))
    })
    probe.on('error', () => finish(false))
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
      this.onHello(conn, msg.playerId, msg.name, msg.canHost, msg.key)
      return
    }
    const pid = this.connPlayer.get(conn)
    if (!pid || this.conns.get(pid) !== conn) return
    if (msg.t === 'ping') {
      this.lastSeen.set(conn, Date.now())
      this.send(conn, { t: 'pong' })
      return
    }
    if (this.lastSeen.has(conn)) this.lastSeen.set(conn, Date.now())
    if (msg.t === 'action') {
      this.applyFor(pid, msg.action)
    } else if (msg.t === 'leave') {
      this.detach(conn)
      this.gone(pid)
    }
  }

  /** A player is no longer here: between games the seat is cleared, in a game it is kept with its points. */
  private gone(pid: string): void {
    if (this.state.phase === 'lobby' || this.state.phase === 'final') this.setState(removePlayer(this.state, pid))
    else this.setState(setConnected(this.state, pid, false))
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

  private attach(conn: DataConnection, playerId: string): void {
    const old = this.conns.get(playerId)
    if (old && old !== conn) this.detach(old)
    this.conns.set(playerId, conn)
    this.connPlayer.set(conn, playerId)
  }

  private onHello(conn: DataConnection, playerId: string, name: string, canHost: boolean, key: string): void {
    const bound = this.connPlayer.get(conn)
    const kickedAt = this.kicked.get(playerId)
    const known = this.keys.get(playerId)
    // Refused: a connection asking for a second seat, a player who was just removed, and anyone
    // asking for a seat without the secret its owner sat down with.
    if ((bound && bound !== playerId) || (kickedAt && Date.now() - kickedAt < KICK_MS) || (known !== undefined && known !== key)) {
      this.reject(conn, 'bad-request')
      return
    }
    this.keys.set(playerId, key)
    if (canHost) this.canHost.add(playerId)
    else this.canHost.delete(playerId)
    this.everGuest = true
    const existing = this.state.players.find((p) => p.id === playerId)
    if (existing) {
      if (existing.isBot || playerId === this.hostPlayerId) {
        this.reject(conn, 'bad-request')
        return
      }
      this.attach(conn, playerId)
      this.setState(setConnected(this.state, playerId, true))
      this.broadcast() // setState is a no-op if already connected; make sure this guest gets a view
      return
    }
    if (this.state.phase !== 'lobby') {
      // Someone who lost their saved seat (another device, cleared storage) takes it back by name,
      // as long as nobody is sitting in it.
      const wanted = name.trim().toLowerCase()
      const seat = this.state.players.find(
        (p) => !p.isBot && !p.connected && p.id !== this.hostPlayerId && p.name.trim().toLowerCase() === wanted,
      )
      if (seat) {
        this.attach(conn, playerId)
        this.keys.delete(seat.id)
        this.setState(reseat(this.state, seat.id, playerId))
        return
      }
    }
    // A new player can sit down at any time, even in the middle of a game.
    if (this.state.players.length >= MAX_PLAYERS) {
      this.reject(conn, 'full')
      return
    }
    this.attach(conn, playerId)
    this.setState(addPlayer(this.state, playerId, name, false))
  }

  /**
   * A closed page or a dead phone can leave its connection looking open for a long time. Guests send a
   * heartbeat, so one that has gone quiet is dropped here and the round stops waiting for it.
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
    if (pid && this.conns.get(pid) === conn) this.conns.delete(pid)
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
    // In the lobby a dropped guest frees the seat. Once a game has started the seat and its points are kept.
    if (this.state.phase === 'lobby') this.setState(removePlayer(this.state, pid))
    else this.setState(setConnected(this.state, pid, false))
  }
}
