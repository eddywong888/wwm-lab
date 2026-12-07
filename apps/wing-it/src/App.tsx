import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HostRoom } from './net/host.ts'
import type { SavedHost } from './net/host.ts'
import { GuestRoom } from './net/guest.ts'
import type { LastRoom } from './net/guest.ts'
import { normalizeCode } from './net/protocol.ts'
import { Attract } from './play/attract.ts'
import { clearSavedRun } from './play/flight.ts'
import { Stage } from './render/stage.ts'
import { loadBird, loadName, saveBird, saveName } from './prefs.ts'
import { loadHat, saveHat } from './play/streak.ts'
import { setDebug } from './debug.ts'
import { trackPlay } from './track.ts'
import Home from './components/Home.tsx'
import Room from './components/Room.tsx'
import SoloRun from './components/SoloRun.tsx'
import Practice from './components/Practice.tsx'
import './App.css'

type Session = { kind: 'host'; room: HostRoom } | { kind: 'guest'; room: GuestRoom } | { kind: 'solo' } | { kind: 'practice' } | null

function HostSession({ room, stage, onHat, onLeave }: { room: HostRoom; stage: Stage; onHat: (hat: number) => void; onLeave: () => void }) {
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
        startAt={snap.startAt}
        link={room}
        stage={stage}
        host={{
          addBot: () => room.addBot(),
          cycleBotSkill: (id) => room.cycleBotSkill(id),
          removePlayer: (id) => room.removePlayer(id),
          setGates: (n) => room.setGates(n),
          setSame: (v) => room.setSame(v),
          setSeries: (n) => room.setSeries(n),
          setTheme: (n) => room.setTheme(n),
          setItems: (v) => room.setItems(v),
          setWind: (v) => room.setWind(v),
          setQuiz: (v) => room.setQuiz(v),
          start: () => room.start(),
          backToLobby: () => room.backToLobby(),
        }}
        reactions={snap.reactions}
        onReact={(e) => room.react(e)}
        onBird={(b) => room.setBird(b)}
        onHat={onHat}
        onLeave={onLeave}
      />
    </>
  )
}

/** `onLeave` gives the seat up for good; `onClose` only goes back to the home screen, so the seat can be taken again. */
function GuestSession({ room, stage, onHat, onLeave, onClose }: { room: GuestRoom; stage: Stage; onHat: (hat: number) => void; onLeave: () => void; onClose: () => void }) {
  const snap = useSyncExternalStore(room.subscribe, room.getSnapshot)
  const back = (
    <button type="button" className="btn" onClick={onClose}>
      Back
    </button>
  )
  if (snap.status === 'not-found') {
    return (
      <div className="sheet sheet--short">
        <p className="notice notice--bad" role="alert">
          No room has the code {snap.code}. Check it with the host, then try again.
        </p>
        {back}
      </div>
    )
  }
  if (snap.status === 'rejected') {
    return (
      <div className="sheet sheet--short">
        <p className="notice notice--bad" role="alert">
          {snap.rejectReason === 'full'
            ? 'That room already has 6 players.'
            : snap.rejectReason === 'version'
              ? 'This phone and the host have different versions of the game. Reload the page on both phones, then join again.'
              : 'The host removed you from the room.'}
        </p>
        {back}
      </div>
    )
  }
  if (snap.status === 'closed') {
    return (
      <div className="sheet sheet--short">
        <p className="notice notice--bad" role="alert">
          {snap.blocked
            ? `Could not connect to room ${snap.code}. Check that the host's phone is awake with the game on screen. If it is, this network may be blocking the link: put both phones on the same Wi-Fi, then try again.`
            : "The connection to the room was lost. Your place is kept while the host's room is still open."}
        </p>
        <div className="row">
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
      <div className="sheet sheet--short">
        <p role="status">Connecting to room {snap.code}…</p>
        {snap.blocked && (
          <p className="hint" role="status">
            This is taking longer than it should. Check that the host's phone is awake with the game on screen. Some mobile networks also block the direct link between phones; putting both phones on the same Wi-Fi usually fixes that.
          </p>
        )}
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
        startAt={snap.startAt}
        link={room}
        stage={stage}
        host={null}
        reactions={snap.reactions}
        onReact={(e) => room.react(e)}
        onBird={(b) => room.setBird(b)}
        onHat={onHat}
        onLeave={onLeave}
      />
    </>
  )
}

let reopened: HostRoom | null | undefined

/** A duplicated tab copies the saved room too; only a reload (or a restored tab) may take the race over by itself. */
function isReload(): boolean {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return nav !== undefined && nav.type !== 'navigate'
  } catch {
    return false
  }
}

/** A host who reloads the page mid-race goes straight back into it, with no button to press. */
function reopenRace(): HostRoom | null {
  if (reopened === undefined) {
    const s = isReload() ? HostRoom.loadSaved() : null
    reopened = s && HostRoom.raceInProgress(s) ? new HostRoom('', 0, s) : null
    if (reopened) setDebug({ host: reopened, guest: null })
  }
  return reopened
}

function readInitialCode(): string {
  try {
    return normalizeCode(new URLSearchParams(location.search).get('room') ?? '')
  } catch {
    return ''
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [attract] = useState(() => new Attract())
  const [stage, setStage] = useState<Stage | null>(null)
  const [session, setSession] = useState<Session>(() => {
    const room = reopenRace()
    return room ? { kind: 'host', room } : null
  })
  const [saved, setSaved] = useState<SavedHost | null>(() => (reopenRace() ? null : HostRoom.loadSaved()))
  const [lastRoom, setLastRoom] = useState<LastRoom | null>(() => GuestRoom.loadLast())
  const [initialCode] = useState(readInitialCode)
  const [initialName] = useState(loadName)
  const [bird, setBird] = useState(loadBird)
  const [hat, setHat] = useState(loadHat)

  useEffect(() => {
    const st = new Stage(canvasRef.current as HTMLCanvasElement, attract)
    setStage(st)
    setDebug({ stage: st })
    return () => {
      st.destroy()
      setStage(null)
    }
  }, [attract])

  useEffect(() => {
    attract.setKind(bird)
  }, [attract, bird])

  const pickBird = (b: number) => {
    setBird(b)
    saveBird(b)
  }

  useEffect(() => {
    attract.setHat(hat)
  }, [attract, hat])

  const pickHat = (h: number) => {
    setHat(h)
    saveHat(h)
  }

  const create = (name: string) => {
    saveName(name)
    trackPlay()
    const room = new HostRoom(name, bird, undefined, hat)
    setDebug({ host: room, guest: null })
    setSession({ kind: 'host', room })
  }
  const resume = (s: SavedHost, name: string) => {
    saveName(name)
    const room = new HostRoom(name, bird, s)
    setDebug({ host: room, guest: null })
    setSaved(null)
    setSession({ kind: 'host', room })
  }
  const join = (code: string, name: string) => {
    saveName(name)
    trackPlay()
    const room = new GuestRoom(code, name, bird, hat)
    setDebug({ host: null, guest: room })
    setSession({ kind: 'guest', room })
  }
  const solo = () => {
    trackPlay()
    setSession({ kind: 'solo' })
  }
  const practice = () => {
    trackPlay()
    setSession({ kind: 'practice' })
  }
  const leave = () => {
    if (session?.kind === 'guest') session.room.leave()
    else if (session?.kind === 'host') session.room.destroy()
    clearSavedRun()
    setDebug({ host: null, guest: null })
    setSession(null)
    setSaved(null)
    setLastRoom(GuestRoom.loadLast())
    try {
      history.replaceState(null, '', location.pathname)
    } catch {
      /* ignore */
    }
  }

  /** Back to the home screen without giving the seat up. */
  const close = () => {
    if (session?.kind === 'guest') session.room.destroy()
    setDebug({ host: null, guest: null })
    setSession(null)
    setLastRoom(GuestRoom.loadLast())
  }

  return (
    <>
      <canvas ref={canvasRef} className="stage" aria-hidden="true" />
      <div className="app">
        {!stage ? null : session === null ? (
          <Home
            initialName={initialName}
            initialCode={initialCode}
            bird={bird}
            onBird={pickBird}
            hat={hat}
            onHat={pickHat}
            saved={saved}
            lastRoom={saved ? null : lastRoom}
            onForgetLast={() => {
              GuestRoom.clearLast()
              setLastRoom(null)
            }}
            onCreate={create}
            onJoin={join}
            onSolo={solo}
            onPractice={practice}
            onResume={resume}
            onDiscardSaved={() => {
              HostRoom.clearSaved()
              setSaved(null)
            }}
          />
        ) : session.kind === 'solo' ? (
          <SoloRun stage={stage} bird={bird} onExit={() => setSession(null)} />
        ) : session.kind === 'practice' ? (
          <Practice stage={stage} bird={bird} hat={hat} onHat={pickHat} onExit={() => setSession(null)} />
        ) : session.kind === 'host' ? (
          <HostSession
            room={session.room}
            stage={stage}
            onHat={(h) => {
              pickHat(h)
              session.room.setHat(h)
            }}
            onLeave={leave}
          />
        ) : (
          <GuestSession
            room={session.room}
            stage={stage}
            onHat={(h) => {
              pickHat(h)
              session.room.setHat(h)
            }}
            onLeave={leave}
            onClose={close}
          />
        )}
      </div>
    </>
  )
}
