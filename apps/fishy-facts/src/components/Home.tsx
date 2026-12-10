import { useRef, useState } from 'react'
import type { SavedHost } from '../net/host.ts'
import type { LastRoom } from '../net/guest.ts'
import { isValidCode, normalizeCode } from '../net/protocol.ts'
import Fish from './Fish.tsx'
import HowTo from './HowTo.tsx'

interface Props {
  initialName: string
  initialCode: string
  saved: SavedHost | null
  /** A room this device was a guest in a moment ago. */
  lastRoom: LastRoom | null
  onForgetLast: () => void
  onCreate: (name: string) => void
  onJoin: (code: string, name: string) => void
  onResume: (saved: SavedHost, name: string) => void
  onDiscardSaved: () => void
}

export default function Home({ initialName, initialCode, saved, lastRoom, onForgetLast, onCreate, onJoin, onResume, onDiscardSaved }: Props) {
  const [name, setName] = useState(initialName)
  const [code, setCode] = useState(initialCode)
  const [help, setHelp] = useState(false)
  const [askName, setAskName] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const trimmed = name.trim()
  const codeOk = isValidCode(code)
  // An invite link with a whole code gets a one-tap join. Anything else gets the code box.
  const [invited, setInvited] = useState(() => isValidCode(initialCode))

  return (
    <div className="home">
      <div className="home__hero">
        <div className="home__shoal" aria-hidden="true">
          <Fish fish={0} size={74} className="swim swim--a" />
          <Fish fish={3} size={52} className="swim swim--b" />
          <Fish fish={1} size={44} className="swim swim--c" />
        </div>
        <h1 className="home__title">
          Fishy <span>Facts</span>
        </h1>
        <p className="home__tag">
          Write a fake answer. Fool your family. Spot the real fact. For 2 to 8 players, each on their own phone or computer.
        </p>
      </div>

      <div className="card home__card">
        {saved && (
          <div className="home__resume">
            <p>
              Room <strong>{saved.code}</strong> was open in this tab.
            </p>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => onResume(saved, trimmed || 'Host')}>
                Go back to it
              </button>
              <button type="button" className="btn btn--ghost" onClick={onDiscardSaved}>
                Close the room
              </button>
            </div>
          </div>
        )}

        {lastRoom && (
          <div className="home__resume">
            <p>
              You were playing in room <strong>{lastRoom.code}</strong> as {lastRoom.name}. Your seat and points are kept while
              the game is still on.
            </p>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => onJoin(lastRoom.code, lastRoom.name)}>
                Rejoin game
              </button>
              <button type="button" className="btn btn--ghost" onClick={onForgetLast}>
                Forget it
              </button>
            </div>
          </div>
        )}

        <label className="label" htmlFor="ff-name">
          Your name
        </label>
        <input
          id="ff-name"
          ref={nameRef}
          className="input"
          aria-describedby={askName && !trimmed ? 'ff-name-hint' : undefined}
          value={name}
          maxLength={16}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
          placeholder="Mei"
        />
        {askName && !trimmed && (
          <p id="ff-name-hint" className="hint hint--bad" role="alert">
            Enter your name first.
          </p>
        )}

        {invited ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (trimmed && codeOk) return onJoin(code, trimmed)
              setAskName(true)
              nameRef.current?.focus()
            }}
          >
            <button type="submit" className="btn btn--primary btn--wide" disabled={!codeOk}>
              Join room {code}
            </button>
            <p className="home__or">or</p>
            <button
              type="button"
              className="btn btn--wide"
              onClick={() => {
                if (trimmed) return onCreate(trimmed)
                setAskName(true)
                nameRef.current?.focus()
              }}
            >
              Create a new room
            </button>
            <button type="button" className="btn btn--ghost btn--wide" onClick={() => setInvited(false)}>
              Type a different code
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              className="btn btn--primary btn--wide"
              onClick={() => {
                if (trimmed) return onCreate(trimmed)
                setAskName(true)
                nameRef.current?.focus()
              }}
            >
              Create a room
            </button>
            <p className="home__or">or join a room someone else made</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (trimmed && codeOk) return onJoin(code, trimmed)
                if (!trimmed) {
                  setAskName(true)
                  nameRef.current?.focus()
                }
              }}
            >
              <label className="label" htmlFor="ff-code">
                Room code
              </label>
              <div className="row">
                <input
                  id="ff-code"
                  className="input input--code"
                  value={code}
                  onChange={(e) => setCode(normalizeCode(e.target.value))}
                  maxLength={4}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="ABCD"
                  inputMode="text"
                />
                <button type="submit" className="btn" disabled={!codeOk}>
                  Join
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      <button type="button" className="btn btn--ghost btn--onsea" onClick={() => setHelp(true)}>
        How to play
      </button>
      <HowTo open={help} onClose={() => setHelp(false)} />
    </div>
  )
}
