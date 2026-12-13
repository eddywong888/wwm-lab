import Peer from 'peerjs'
import type { DataConnection } from 'peerjs'
import type { Action, GameState, HouseRules, PlayerView } from '../game/types.ts'
import { MAX_PLAYERS, MIN_PLAYERS } from '../game/types.ts'
import {
  addPlayer,
  applyAction,
  createLobby,
  normalizeState,
  removePlayer,
  reseat,
  setAvatars,
  setConnected,
  setRules,
  startRound,
  timeoutTurn,
} from '../game/rules.ts'
import { chooseBotAction } from '../game/bot.ts'
import { toView } from '../game/view.ts'
import { freeAvatar } from '../game/avatars.ts'
import { getAvatar } from '../prefs.ts'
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
/** A guest that sends heartbeats and then goes quiet for this long is treated as dropped. */
const STALE_MS = 8000
const SWEEP_MS = 2000
const ID_RETRY_MS = 2000
const ID_RETRY_MAX = 6
/** How many rounds of retries a host makes for its own id before giving up. */
const ID_ROUNDS_MAX = 5
const TAKEN_CHECK_MS = 6000
const BOT_NAMES = ['Mei', 'Arjun', 'Sofia', 'Kenji', 'Zara', 'Omar', 'Lena', 'Ravi']

export type HostStatus = 'connecting' | 'open' | 'error' | 'taken'

export interface HostSnapshot {
  code: string
  status: HostStatus
  error: string | null
  state: GameState
  view: PlayerView
  reactions: Reaction[]
  /** When the current turn's timer runs out, on this device's clock, or null. */
  turnEndsAt: number | null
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

/**
 * Gives a face to anyone without one (a guest on an older page, a new bot), and moves a bot off a face
 * that a person or another bot shows, so people keep the face they picked.
 */
function settleFaces(state: GameState): GameState {
  const taken = new Set<string>()
  for (const p of state.players) if (!p.isBot && p.avatar) taken.add(p.avatar)
  const faces: Record<string, string> = {}
  for (const p of state.players) {
    if (p.isBot ? p.avatar && !taken.has(p.avatar) : p.avatar) {
      taken.add(p.avatar)
      continue
    }
    faces[p.id] = freeAvatar(taken)
    taken.add(faces[p.id])
  }
  return setAvatars(state, faces)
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
  private timer: ReturnType<typeof setTimeout> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  /** Who the bots are waiting to catch, and when; kept so unrelated updates do not restart the countdown. */
  private catchFor: string | null = null
  private catchAt = 0
  /** The turn timer: which turn it is running for, and when it ends. */
  private turnTimer: ReturnType<typeof setTimeout> | null = null
  private turnKey: string | null = null
  private turnDeadline = 0
  /** When each offline player dropped, so the bot only waits for them once. */
  private readonly offlineSince = new Map<string, number>()
  /** Heartbeats: when each connection was last heard from. Only connections that send them are listed. */
  private readonly lastSeen = new Map<DataConnection, number>()
  private readonly sweep: ReturnType<typeof setInterval>
  private readonly conns = new Map<string, DataConnection>()
  private readonly connPlayer = new Map<DataConnection, string>()
  private readonly listeners = new Set<() => void>()
  private readonly feed = new ReactionFeed(() => this.commit())
  private readonly lastReact = new Map<string, number>()
  private snapshot: HostSnapshot

  constructor(hostName: string, resume?: SavedHost, opts?: HostOptions) {
    this.takeoverPeer = opts?.peer ?? null
    if (resume) {
      this.code = resume.code
      this.hostPlayerId = resume.hostPlayerId
      this.resumed = true
      let s = normalizeState(resume.state) // saves from an older version of the page
      // Guests must re-attach with hello; until then they are offline.
      for (const p of s.players) {
        if (!p.isBot && p.id !== this.hostPlayerId) {
          s = setConnected(s, p.id, false)
          this.offlineSince.set(p.id, Date.now())
        }
      }
      s = setConnected(s, this.hostPlayerId, true)
      if (opts?.formerHostId) {
        if (s.phase === 'lobby') s = removePlayer(s, opts.formerHostId)
        const me = s.players.find((p) => p.id === this.hostPlayerId)
        if (me) s = { ...s, log: [...s.log, `${me.name} is the host now`], version: s.version + 1 }
      }
      this.state = settleFaces(setAvatars(s, { [this.hostPlayerId]: getAvatar() }))
    } else {
      this.code = generateCode()
      this.hostPlayerId = randomId()
      this.resumed = false
      this.state = addPlayer(createLobby(), this.hostPlayerId, hostName, false, getAvatar())
    }
    this.snapshot = this.buildSnapshot()
    this.persist()
    this.createPeer()
    this.schedule()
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
    const used = new Set(this.state.players.map((p) => p.name))
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.state.players.length}`
    this.setState(settleFaces(addPlayer(this.state, 'bot' + randomId(10), name, true)))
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
    if (this.turnTimer) clearTimeout(this.turnTimer)
    clearInterval(this.sweep)
    this.lastSeen.clear()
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
      view: toView(this.state, this.hostPlayerId, this.meta()),
      reactions: this.feed.list,
      turnEndsAt: this.turnKey ? this.turnDeadline : null,
    }
  }

  private meta(): { roomCode: string; hostPlayerId: string; turnTimer: { total: number; left: number } | null } {
    const total = this.state.rules.turnSeconds * 1000
    return {
      roomCode: this.code,
      hostPlayerId: this.hostPlayerId,
      turnTimer: this.turnKey ? { total, left: Math.max(0, this.turnDeadline - Date.now()) } : null,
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
    this.scheduleTurnTimer()
    if (this.destroyed || this.state.phase !== 'playing') {
      this.catchFor = null
      return
    }
    const p = this.state.players[this.state.turn]
    const slow = this.state.players.find((x) => x.id === this.state.uncalled)
    let delay: number | null = null
    if (p.isBot) delay = slow ? CATCH_WINDOW_MS : BOT_DELAY_MS
    else if (!p.connected && p.id !== this.hostPlayerId) {
      // Give a dropped player one grace period to come back; after that the bot keeps the game moving.
      const gone = Date.now() - (this.offlineSince.get(p.id) ?? 0)
      delay = Math.min(OFFLINE_GRACE_MS, Math.max(BOT_DELAY_MS, OFFLINE_GRACE_MS - gone))
    }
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

  /**
   * The turn timer runs for people who are at the table (bots and dropped players are moved by the
   * bot timer above). It starts once per turn and is not restarted by a draw, a call or a catch.
   */
  private scheduleTurnTimer(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer)
      this.turnTimer = null
    }
    const s = this.state
    const p = s.phase === 'playing' ? s.players[s.turn] : undefined
    const timed = !this.destroyed && !!p && s.rules.turnSeconds > 0 && !p.isBot && (p.connected || p.id === this.hostPlayerId)
    if (!timed) {
      this.turnKey = null
      return
    }
    const key = `${s.round}:${s.turnCount}:${p.id}`
    if (key !== this.turnKey) {
      this.turnKey = key
      this.turnDeadline = Date.now() + s.rules.turnSeconds * 1000
    }
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null
      if (this.destroyed || this.turnKey !== key) return
      this.setState(timeoutTurn(this.state, Math.random))
    }, Math.max(0, this.turnDeadline - Date.now()))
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

  /** The first person in seat order who can take over: not a bot, not us, still connected, and new enough to say so. */
  private pickDeputy(): string | null {
    for (const p of this.state.players) {
      if (p.isBot || p.id === this.hostPlayerId || !this.canHost.has(p.id)) continue
      if (this.conns.get(p.id)?.open) return p.id
    }
    return null
  }

  private broadcast(): void {
    for (const [pid, conn] of this.conns) {
      this.send(conn, {
        t: 'state',
        view: toView(this.state, pid, this.meta()),
      })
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
      this.onHello(conn, msg.playerId, msg.name, msg.canHost, msg.avatar)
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
    } else if (msg.t === 'react') {
      this.reactFor(pid, msg.emoji)
    } else if (msg.t === 'leave') {
      this.detach(conn)
      if (this.state.phase === 'playing') {
        this.offlineSince.set(pid, 0) // they chose to go: no grace period, the bot plays on at once
        this.setState(setConnected(this.state, pid, false))
      } else this.setState(removePlayer(this.state, pid))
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

  private onHello(conn: DataConnection, playerId: string, name: string, canHost: boolean, avatar: string): void {
    if (canHost) this.canHost.add(playerId)
    else this.canHost.delete(playerId)
    this.everGuest = true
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
      this.offlineSince.delete(playerId)
      const back = setConnected(this.state, playerId, true)
      // The face is only taken on a real return. A seat that is already connected cannot change the state
      // by saying hello again (each change restarts the bots' thinking time).
      this.setState(settleFaces(avatar && !existing.connected ? setAvatars(back, { [playerId]: avatar }) : back))
      this.broadcast() // setState is a no-op if already connected; make sure this guest gets a view
      return
    }
    if (this.state.phase !== 'lobby') {
      // Someone who lost their saved seat (another device, cleared storage) can take it back by name,
      // as long as nobody is sitting in it.
      const wanted = name.trim().toLowerCase()
      const seat = this.state.players.find(
        (p) => !p.isBot && !p.connected && p.id !== this.hostPlayerId && p.name.trim().toLowerCase() === wanted,
      )
      if (!seat) {
        this.reject(conn, 'in-progress')
        return
      }
      this.offlineSince.delete(seat.id)
      this.conns.set(playerId, conn)
      this.connPlayer.set(conn, playerId)
      const sat = reseat(this.state, seat.id, playerId)
      this.setState(settleFaces(avatar ? setAvatars(sat, { [playerId]: avatar }) : sat))
      return
    }
    if (this.state.players.length >= MAX_PLAYERS) {
      this.reject(conn, 'full')
      return
    }
    this.conns.set(playerId, conn)
    this.connPlayer.set(conn, playerId)
    this.setState(settleFaces(addPlayer(this.state, playerId, name, false, avatar)))
  }

  /**
   * A closed page or a dead phone can leave its connection looking open for a long time. Guests send a
   * heartbeat, so one that has gone quiet is dropped here and the bot can keep the game moving.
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
    if (this.state.phase === 'lobby') this.setState(removePlayer(this.state, pid))
    else {
      this.offlineSince.set(pid, Date.now())
      this.setState(setConnected(this.state, pid, false))
    }
  }
}
