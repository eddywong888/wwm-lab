import { useRef, useState } from 'react'
import type { SavedHost } from '../net/host.ts'
import type { LastRoom } from '../net/guest.ts'
import { isValidCode, normalizeCode } from '../net/protocol.ts'
import Card from './Card.tsx'
import CardGuide from './CardGuide.tsx'
import HowTo from './HowTo.tsx'
import Record from './Record.tsx'
import { IconHelp } from './Icons.tsx'
import './Home.css'
import { AvatarPicker } from './Avatar.tsx'
import { getAvatar, setAvatar } from '../prefs.ts'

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
  const [face, setFace] = useState(getAvatar)
  const nameRef = useRef<HTMLInputElement>(null)
  const trimmed = name.trim()
  const codeOk = isValidCode(code)

  return (
    <div className="home">
      {/* The same hand as the cover picture; it stays in view beside the page on wide screens */}
      <div className="home__fan" aria-hidden="true">
        <Card card={{ suit: 'moon', rank: 'skip' }} />
        <Card card={{ suit: 'sun', rank: 5 }} />
        <Card card={{ suit: null, rank: 'storm' }} />
        <Card card={{ suit: 'star', rank: 'plus2' }} />
        <Card card={{ suit: 'wave', rank: 'turn' }} />
      </div>

      <div className="home__main">
      <div className="home__hero">
        <h1 className="home__title">
          Last <br />
          Card
        </h1>
        <p className="home__tag">A card game for 2 to 6 players. Everyone plays on their own phone or computer.</p>
      </div>

      {saved && (
        <div className="home__resume">
          <p>
            Room <strong>{saved.code}</strong> was open in this tab.
          </p>
          <div className="home__row">
            <button type="button" className="btn btn--primary" onClick={() => onResume(saved, trimmed || 'Host')}>
              Resume room
            </button>
            <button type="button" className="btn btn--ghost" onClick={onDiscardSaved}>
              Discard
            </button>
          </div>
        </div>
      )}

      {lastRoom && (
        <div className="home__resume">
          <p>
            You were playing in room <strong>{lastRoom.code}</strong> as {lastRoom.name}. Your seat is kept while the
            game is still open.
          </p>
          <div className="home__row">
            <button type="button" className="btn btn--primary" onClick={() => onJoin(lastRoom.code, lastRoom.name)}>
              Rejoin game
            </button>
            <button type="button" className="btn btn--ghost" onClick={onForgetLast}>
              Forget
            </button>
          </div>
        </div>
      )}

      <label className="home__label" htmlFor="lc-name">
        Your name
      </label>
      <input
        id="lc-name"
        ref={nameRef}
        className="home__input"
        aria-describedby={askName && !trimmed ? 'lc-name-hint' : undefined}
        value={name}
        maxLength={16}
        autoComplete="nickname"
        onChange={(e) => setName(e.target.value)}
        placeholder="Mei"
      />

      <p className="home__label" id="lc-faces">
        Your picture
      </p>
      <AvatarPicker
        value={face}
        onChange={(id) => {
          setAvatar(id)
          setFace(id)
        }}
      />

      {askName && !trimmed && (
        <p id="lc-name-hint" className="home__hint" role="alert">
          Enter your name to create a room.
        </p>
      )}

      <button
        type="button"
        className="btn btn--primary home__wide"
        onClick={() => {
          if (trimmed) return onCreate(trimmed)
          setAskName(true)
          nameRef.current?.focus()
        }}
      >
        Create room
      </button>

      <p className="home__or">or join a friend's room</p>

      <form
        className="home__join"
        onSubmit={(e) => {
          e.preventDefault()
          if (trimmed && codeOk) onJoin(code, trimmed)
        }}
      >
        <label className="home__label" htmlFor="lc-code">
          Room code
        </label>
        <div className="home__row">
          <input
            id="lc-code"
            className="home__input home__code"
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            maxLength={4}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            autoFocus={initialCode.length > 0}
            placeholder="ABCD"
            inputMode="text"
          />
          <button type="submit" className="btn" disabled={!trimmed || !codeOk}>
            Join room
          </button>
        </div>
        {!trimmed && <p className="home__hint">Enter your name first.</p>}
      </form>

      <button type="button" className="btn btn--ghost home__wide home__howbtn" onClick={() => setHelp(true)}>
        <IconHelp />
        How to play
      </button>
      <Record />
      <CardGuide />
      <HowTo open={help} onClose={() => setHelp(false)} />
      </div>
    </div>
  )
}
