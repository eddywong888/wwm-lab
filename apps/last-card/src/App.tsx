import { useState, useSyncExternalStore } from 'react'
import { HostRoom } from './net/host.ts'
import type { SavedHost } from './net/host.ts'
import { GuestRoom } from './net/guest.ts'
import { normalizeCode, safeStorageGet, safeStorageSet } from './net/protocol.ts'
import { setDebug } from './debug.ts'
import Home from './components/Home.tsx'
import Room from './components/Room.tsx'
import './App.css'

const NAME_KEY = 'wwmlab-lastcard-name'

type Session = { kind: 'host'; room: HostRoom } | { kind: 'guest'; room: GuestRoom } | null

function HostSession({ room, onLeave }: { room: HostRoom; onLeave: () => void }) {
  const snap = useSyncExternalStore(room.subscribe, room.getSnapshot)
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
          nextRound: () => room.nextRound(),
          setRules: (r) => room.setRules(r),
        }}
        reactions={snap.reactions}
        onReact={(e) => room.react(e)}
        onAction={(a) => room.act(a)}
        onLeave={onLeave}
      />
    </>
  )
}

function GuestSession({ room, onLeave }: { room: GuestRoom; onLeave: () => void }) {
  const snap = useSyncExternalStore(room.subscribe, room.getSnapshot)
  const back = (
    <button type="button" className="btn" onClick={onLeave}>
      Back
    </button>
  )
  if (snap.status === 'not-found') {
    return (
      <div className="screen">
        <div className="notice notice--bad" role="alert">
          No room with that code.
        </div>
        {back}
      </div>
    )
  }
  if (snap.status === 'rejected') {
    const msg =
      snap.rejectReason === 'full'
        ? 'That room is full.'
        : snap.rejectReason === 'in-progress'
          ? 'That game has already started.'
          : 'The host could not accept you.'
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
          The connection to the room was lost.
        </div>
        {back}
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
      {snap.status === 'reconnecting' && (
        <div className="notice" role="status">
          Reconnecting…
        </div>
      )}
      <Room
        view={snap.view}
        host={null}
        reactions={snap.reactions}
        onReact={(e) => room.react(e)}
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
  const [initialCode] = useState(readInitialCode)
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
    try {
      history.replaceState(null, '', location.pathname)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="app">
      {session === null ? (
        <Home
          initialName={initialName}
          initialCode={initialCode}
          saved={saved}
          onCreate={create}
          onJoin={join}
          onResume={resume}
          onDiscardSaved={() => {
            HostRoom.clearSaved()
            setSaved(null)
          }}
        />
      ) : session.kind === 'host' ? (
        <HostSession room={session.room} onLeave={leave} />
      ) : (
        <GuestSession room={session.room} onLeave={leave} />
      )}
      {session === null && (
        <footer className="app__footer">
          <a href="/">← wwm-lab</a>
        </footer>
      )}
    </div>
  )
}
