import { useRef, useState } from 'react'
import type { SavedHost } from '../net/host.ts'
import type { LastRoom } from '../net/guest.ts'
import { isValidCode, normalizeCode } from '../net/protocol.ts'
import { loadBest } from '../prefs.ts'
import BirdPicker from './BirdPicker.tsx'
import HatPicker from './HatPicker.tsx'
import HowTo from './HowTo.tsx'

interface Props {
  initialName: string
  initialCode: string
  bird: number
  onBird: (bird: number) => void
  hat: number
  onHat: (hat: number) => void
  saved: SavedHost | null
  /** A room this device was a guest in a moment ago. */
  lastRoom: LastRoom | null
  onForgetLast: () => void
  onCreate: (name: string) => void
  onJoin: (code: string, name: string) => void
  onSolo: () => void
  onPractice: () => void
  onResume: (saved: SavedHost, name: string) => void
  onDiscardSaved: () => void
}

export default function Home({ initialName, initialCode, bird, onBird, hat, onHat, saved, lastRoom, onForgetLast, onCreate, onJoin, onSolo, onPractice, onResume, onDiscardSaved }: Props) {
  const [name, setName] = useState(initialName)
  const [code, setCode] = useState(initialCode)
  const [help, setHelp] = useState(false)
  const [askName, setAskName] = useState(false)
  const [best] = useState(loadBest)
  const nameRef = useRef<HTMLInputElement>(null)
  const trimmed = name.trim()
  const codeOk = isValidCode(code)

  const needName = () => {
    setAskName(true)
    nameRef.current?.focus()
  }

  return (
    <div className="home">
      <header className="home__sky">
        <h1 className="title">Wing It</h1>
        <p className="home__tag">A bird race for 2 to 6 friends, each on their own phone.</p>
      </header>

      <main className="sheet">
        {saved && (
          <div className="resume">
            <p>
              Room <strong>{saved.code}</strong> was open in this tab.
            </p>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => onResume(saved, trimmed || 'Host')}>
                Reopen room
              </button>
              <button type="button" className="btn btn--text" onClick={onDiscardSaved}>
                Discard
              </button>
            </div>
          </div>
        )}

        {lastRoom && (
          <div className="resume">
            <p>
              You were in room <strong>{lastRoom.code}</strong> as {lastRoom.name}. Your place is kept while the room is still open.
            </p>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => onJoin(lastRoom.code, lastRoom.name)}>
                Rejoin room
              </button>
              <button type="button" className="btn btn--text" onClick={onForgetLast}>
                Forget
              </button>
            </div>
          </div>
        )}

        <h2 className="h">Choose your bird</h2>
        <BirdPicker value={bird} onChange={onBird} />

        <h2 className="h">Your hat</h2>
        <HatPicker bird={bird} value={hat} onChange={onHat} />

        <label className="label" htmlFor="wi-name">
          Your name
        </label>
        <input
          id="wi-name"
          ref={nameRef}
          className="input"
          aria-describedby={askName && !trimmed ? 'wi-name-hint' : undefined}
          value={name}
          maxLength={16}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
          placeholder="Mei"
        />
        {askName && !trimmed && (
          <p id="wi-name-hint" className="hint hint--bad" role="alert">
            Enter your name so your friends know which bird is yours.
          </p>
        )}

        <button type="button" className="btn btn--primary btn--wide" onClick={() => (trimmed ? onCreate(trimmed) : needName())}>
          Create room
        </button>

        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault()
            if (!codeOk) return
            if (trimmed) onJoin(code, trimmed)
            else needName()
          }}
        >
          <label className="label" htmlFor="wi-code">
            Or join a friend's room with their code
          </label>
          <div className="row row--tight">
            <input
              id="wi-code"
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
              Join room
            </button>
          </div>
        </form>

        <div className="solo">
          <button type="button" className="btn btn--wide" onClick={onSolo}>
            Fly solo
          </button>
          <p className="hint">{best > 0 ? `Your best solo run: ${best} ${best === 1 ? 'gate' : 'gates'}.` : 'No room needed. See how many gates you can clear.'}</p>
          <button type="button" className="btn btn--wide" onClick={onPractice}>
            Practise English and maths
          </button>
          <p className="hint">On your own: fly through the right answer to each question, then go over the ones you missed.</p>
        </div>

        <div className="foot">
          <button type="button" className="btn btn--text" onClick={() => setHelp(true)}>
            How to play
          </button>
          <a className="btn btn--text" href="/">
            Back to wwm-lab
          </a>
        </div>
        <HowTo open={help} onClose={() => setHelp(false)} />
      </main>
    </div>
  )
}
