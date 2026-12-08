import { useEffect, useState } from 'react'
import type { PlayerView } from '../game/types.ts'
import { TOPIC_NAMES } from '../game/types.ts'
import Fish from './Fish.tsx'
import { byScore, joinNames, places } from './names.ts'


/** Seconds left on the phase clock, updated a few times a second. Null when there is no clock. */
function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (endsAt === null) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [endsAt])
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000))
}

/** The top of every round screen: which question this is, its topic, and the clock. */
export function RoundHead({ view, endsAt, onLeave }: { view: PlayerView; endsAt: number | null; onLeave: () => void }) {
  const left = useSecondsLeft(endsAt)
  const total = view.timer ? view.timer.total / 1000 : 0
  const share = left !== null && total > 0 ? Math.min(1, left / total) : 0
  return (
    <header className="head">
      <div className="head__row">
        <p className="head__round">
          Question {view.round} <span>of {view.settings.rounds}</span>
        </p>
        {view.question && <p className="head__topic">{TOPIC_NAMES[view.question.topic]}</p>}
        <button
          type="button"
          className="head__leave"
          onClick={() => {
            if (window.confirm('Leave this game?')) onLeave()
          }}
        >
          Leave
        </button>
      </div>
      {left !== null && (
        <div className={`clock${left <= 10 ? ' clock--low' : ''}`} role="timer" aria-label={`${left} seconds left`}>
          <div className="clock__bar">
            <div className="clock__fill" style={{ width: `${share * 100}%` }} />
          </div>
          <span className="clock__num" aria-hidden="true">
            {left}
          </span>
        </div>
      )}
    </header>
  )
}

/** The row of fish that shows who has answered and who is still thinking. */
export function Shoal({ view, doneWord }: { view: PlayerView; doneWord: string }) {
  const waiting = view.players.filter((p) => !p.done && (p.connected || p.isBot))
  return (
    <div className="shoal">
      <ul className="shoal__list">
        {view.players.map((p) => (
          <li key={p.id} className={`shoal__fish${p.done ? ' is-done' : ''}`}>
            <Fish fish={p.fish} size={38} faded={!p.connected && !p.isBot} />
            <span className="shoal__name">{p.id === view.youId ? 'You' : p.name}</span>
            <span className="shoal__state">{p.done ? doneWord : !p.connected && !p.isBot ? 'away' : '…'}</span>
          </li>
        ))}
      </ul>
      <p className="shoal__note" role="status">
        {waiting.length === 0 ? 'Everyone is ready' : `Waiting for ${joinNames(waiting.map((p) => (p.id === view.youId ? 'you' : p.name)))}`}
      </p>
    </div>
  )
}


export function Scoreboard({ view, gains }: { view: PlayerView; gains?: Record<string, number> }) {
  const sorted = byScore(view.players)
  const place = places(sorted)
  return (
    <ol className="scores">
      {sorted.map((p, i) => (
        <li key={p.id} className={`scores__row${p.id === view.youId ? ' is-you' : ''}`}>
          <span className="scores__place">{place[i]}</span>
          <Fish fish={p.fish} size={34} faded={!p.connected && !p.isBot} />
          <span className="scores__name">
            {p.name}
            {p.id === view.youId && <small> (you)</small>}
          </span>
          {gains && (gains[p.id] ?? 0) > 0 && <span className="scores__gain">+{gains[p.id]}</span>}
          <span className="scores__score">{p.score}</span>
        </li>
      ))}
    </ol>
  )
}
