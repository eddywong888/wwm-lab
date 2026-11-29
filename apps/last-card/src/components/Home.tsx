import { useState } from 'react'
import type { SavedHost } from '../net/host.ts'
import { isValidCode, normalizeCode } from '../net/protocol.ts'
import './Home.css'

interface Props {
  initialName: string
  initialCode: string
  saved: SavedHost | null
  onCreate: (name: string) => void
  onJoin: (code: string, name: string) => void
  onResume: (saved: SavedHost, name: string) => void
  onDiscardSaved: () => void
}

export default function Home({ initialName, initialCode, saved, onCreate, onJoin, onResume, onDiscardSaved }: Props) {
  const [name, setName] = useState(initialName)
  const [code, setCode] = useState(initialCode)
  const trimmed = name.trim()
  const codeOk = isValidCode(code)

  return (
    <div className="screen home">
      <h1 className="home__title">Last Card</h1>
      <p className="home__tag">A shedding card game for 2 to 6 players. Everyone plays on their own device.</p>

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

      <label className="home__label" htmlFor="lc-name">
        Your name
      </label>
      <input
        id="lc-name"
        className="home__input"
        value={name}
        maxLength={16}
        autoComplete="nickname"
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Mei"
      />

      <button type="button" className="btn btn--primary home__wide" disabled={!trimmed} onClick={() => onCreate(trimmed)}>
        Create room
      </button>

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
      </form>

      <details className="home__how">
        <summary>How to play</summary>
        <div className="home__how-body">
          <p>
            Be the first to empty your hand. Everyone starts with 7 cards. There are four suits (Sun, Moon, Star, Wave),
            numbers 1 to 8, and some special cards.
          </p>
          <ul>
            <li>On your turn, play one card that matches the active suit or the rank of the top card (same number, or same special card).</li>
            <li>Wild and Storm cards can be played any time. You then pick the new active suit.</li>
            <li>Skip: the next player loses their turn.</li>
            <li>Turn: play order reverses (with two players, you simply go again).</li>
            <li>+2: the next player must draw 2, unless they answer with another +2. Then it grows to 4, and so on. If you cannot answer, you draw the whole pile and your turn ends.</li>
            <li>Storm: every other player draws 1 card, and you choose the suit.</li>
            <li>Nothing to play? Draw 1 card. You may then play that card if it fits, or pass.</li>
            <li>When someone is down to one card, everyone is told. Empty your hand to win the round.</li>
          </ul>
        </div>
      </details>
    </div>
  )
}
