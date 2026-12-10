import { useEffect, useState, useSyncExternalStore } from 'react'
import { HostRoom } from './net/host.ts'
import type { SavedHost } from './net/host.ts'
import { GuestRoom } from './net/guest.ts'
import type { LastRoom } from './net/guest.ts'
import { STORE, normalizeCode, safeStorageGet, safeStorageSet } from './net/protocol.ts'
import { setDebug } from './debug.ts'
import Home from './components/Home.tsx'
import Room from './components/Room.tsx'
import './App.css'

const NAME_KEY = STORE + 'name'

/** Host rooms that have already been swapped for a guest seat. */
const demoted = new WeakSet<HostRoom>()

type Session = { kind: 'host'; room: HostRoom } | { kind: 'guest'; room: GuestRoom } | null

function HostSession({ room, onLeave, onDemoted }: { room: HostRoom; onLeave: () => void; onDemoted: (room: HostRoom) => void }) {
  const snap = useSyncExternalStore(room.subscribe, room.getSnapshot)
  const taken = snap.status === 'taken'
  useEffect(() => {
    if (taken) onDemoted(room)
  }, [taken, room, onDemoted])
  return (
    <>
      {snap.status !== 'open' && (
        <div className={`notice${snap.status === 'error' ? ' notice--bad' : ''}`} role="status">
          {snap.status === 'error' ? snap.error : snap.error ?? 'Opening the room…'}
        </div>
      )}
      <Room
        view={snap.view}
        host={{
          addBot: () => room.addBot(),
          removePlayer: (id) => room.removePlayer(id),
          start: () => room.start(),
          next: () => room.next(snap.view.phase, snap.view.round),
          playAgain: () => room.playAgain(),
          setSettings: (x) => room.setSettings(x),
        }}
        timerEndsAt={snap.timerEndsAt}
        onAction={(a) => {
          room.act(a)
        }}
        onLeave={onLeave}
      />
    </>
  )
}

/** `onLeave` gives the seat up for good; `onClose` only goes back to the home screen, so the seat can be taken again. */
function GuestSession({
  room,
  onLeave,
  onClose,
  onTakeover,
}: {
  room: GuestRoom
  onLeave: () => void
  onClose: () => void
  onTakeover: (room: GuestRoom) => void
}) {
  const snap = useSyncExternalStore(room.subscribe, room.getSnapshot)
  const takeover = snap.status === 'takeover'
  useEffect(() => {
    if (takeover) onTakeover(room)
  }, [takeover, room, onTakeover])
  const back = (
    <button type="button" className="btn" onClick={onClose}>
      Back
    </button>
  )
  if (snap.status === 'not-found') {
    return (
      <div className="screen">
        <div className="notice notice--bad" role="alert">
          No room with that code. Check the four letters with the person who made the room.
        </div>
        {back}
      </div>
    )
  }
  if (snap.status === 'rejected') {
    const msg =
      snap.rejectReason === 'full'
        ? 'That room is full.'
        : 'The host could not let you in.'
    return (
      <div className="screen">
        <div className="notice notice--bad" role="alert">
          {msg}
        </div>
        {back}
      </div>
    )
  }
  if (snap.status === 'closed') {
    return (
      <div className="screen">
        <div className="notice notice--bad" role="alert">
          The connection to the room was lost. Your seat and points are kept while the game is still on.
        </div>
        <div className="screen__row">
          <button type="button" className="btn btn--primary" onClick={() => room.retry()}>
            Try again
          </button>
          {back}
        </div>
      </div>
    )
  }
  if (!snap.view) {
    return (
      <div className="screen">
        <p role="status">Connecting to room {snap.code}…</p>
        {back}
      </div>
    )
  }
  return (
    <>
      {(snap.status === 'reconnecting' || snap.status === 'takeover') && (
        <div className="notice" role="status">
          Reconnecting… If the host has gone, another player takes over in a few seconds.
        </div>
      )}
      <Room
        view={snap.view}
        host={null}
        timerEndsAt={snap.timerEndsAt}
        onAction={(a) => room.act(a)}
        onLeave={onLeave}
      />
    </>
  )
}

function readInitialCode(): string {
  try {
    return normalizeCode(new URLSearchParams(location.search).get('room') ?? '')
  } catch {
    return ''
  }
}

export default function App() {
  const [session, setSession] = useState<Session>(null)
  const [saved, setSaved] = useState<SavedHost | null>(() => HostRoom.loadSaved())
  const [lastRoom, setLastRoom] = useState<LastRoom | null>(() => GuestRoom.loadLast())
  const [initialCode, setInitialCode] = useState(readInitialCode)
  const [initialName] = useState(() => safeStorageGet(NAME_KEY) ?? '')

  const remember = (name: string) => safeStorageSet(NAME_KEY, name)

  const create = (name: string) => {
    remember(name)
    const room = new HostRoom(name)
    setDebug(room, null)
    setSession({ kind: 'host', room })
  }
  const resume = (s: SavedHost, name: string) => {
    remember(name)
    const room = new HostRoom(name, s)
    setDebug(room, null)
    setSaved(null)
    setSession({ kind: 'host', room })
  }
  const join = (code: string, name: string) => {
    remember(name)
    const room = new GuestRoom(code, name)
    setDebug(null, room)
    setSession({ kind: 'guest', room })
  }
  const leave = () => {
    if (session?.kind === 'guest') session.room.leave()
    else session?.room.destroy()
    setDebug(null, null)
    setSession(null)
    setSaved(null)
    setInitialCode('') // the invite link has been used
    setLastRoom(GuestRoom.loadLast())
    try {
      history.replaceState(null, '', location.pathname)
    } catch {
      /* ignore */
    }
  }

  /** This guest won the room's id while the host was gone: carry on as the host, with the same code and seat. */
  const takeover = (room: GuestRoom) => {
    const c = room.takeClaim()
    if (!c) return // already handled (React runs effects twice in development)
    room.destroy() // not leave(): the seat must stay ours
    GuestRoom.clearLast()
    const host = new HostRoom(c.name, { code: c.code, state: c.state, hostPlayerId: c.playerId }, { peer: c.peer, formerHostId: c.formerHostId })
    setDebug(host, null)
    setSession({ kind: 'host', room: host })
  }

  /** The old host came back after someone else took over: rejoin as a normal player in the old seat. */
  const demote = (room: HostRoom) => {
    if (demoted.has(room)) return // already handled (React runs effects twice in development)
    demoted.add(room)
    const snap = room.getSnapshot()
    const name = snap.state.players.find((p) => p.id === room.playerId)?.name ?? room.name
    const code = snap.code
    safeStorageSet(STORE + 'pid-' + code, room.playerId)
    room.destroy()
    const guest = new GuestRoom(code, name)
    setDebug(null, guest)
    setSession({ kind: 'guest', room: guest })
  }

  /** Back to the home screen without giving the seat up. */
  const close = () => {
    session?.room.destroy()
    setDebug(null, null)
    setSession(null)
    setInitialCode('') // a code that did not work is not offered again
    setLastRoom(GuestRoom.loadLast())
  }

  return (
    <div className="app">
      {session === null ? (
        <Home
          initialName={initialName}
          initialCode={initialCode}
          saved={saved}
          lastRoom={saved ? null : lastRoom}
          onForgetLast={() => {
            GuestRoom.clearLast()
            setLastRoom(null)
          }}
          onCreate={create}
          onJoin={join}
          onResume={resume}
          onDiscardSaved={() => {
            HostRoom.clearSaved()
            setSaved(null)
          }}
        />
      ) : session.kind === 'host' ? (
        <HostSession room={session.room} onLeave={leave} onDemoted={demote} />
      ) : (
        <GuestSession room={session.room} onLeave={leave} onClose={close} onTakeover={takeover} />
      )}
      {session === null && (
        <footer className="app__footer">
          <a href="/">← wwm-lab</a>
        </footer>
      )}
    </div>
  )
}
