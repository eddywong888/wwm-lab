import type { PlayerView } from '../game/types.ts'
import { IconCrown } from './Icons.tsx'

interface Props {
  view: PlayerView
  isHost: boolean
  onNext: () => void
  onLeave: () => void
}

const SPARKS = Array.from({ length: 14 }, (_, i) => i)

export default function RoundOver({ view, isHost, onNext, onLeave }: Props) {
  const winner = view.players.find((p) => p.id === view.winnerId)
  const youWon = winner?.id === view.youId
  const ranked = [...view.players].sort((a, b) => b.wins - a.wins)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className="sheet over">
        {youWon && (
          <div className="over__burst" aria-hidden="true">
            {SPARKS.map((i) => (
              <i key={i} style={{ '--a': `${(i * 360) / SPARKS.length}deg`, '--d': `${34 + (i % 3) * 12}px` } as React.CSSProperties} />
            ))}
          </div>
        )}
        <p className="over__round">Round {view.round}</p>
        <h2 id="over-title">{winner ? (youWon ? 'You win the round' : `${winner.name} wins the round`) : 'Round over'}</h2>
        <ul className="tally" aria-label="Rounds won">
          {ranked.map((p) => (
            <li key={p.id} className={p.id === view.winnerId ? 'is-winner' : ''}>
              <span className="tally__name">
                {p.id === view.winnerId && <IconCrown size={18} />}
                {p.name}
                {p.id === view.youId ? ' (you)' : ''}
              </span>
              <span className="tally__wins">{p.wins}</span>
            </li>
          ))}
        </ul>
        <div className="over__btns">
          {isHost ? (
            <button type="button" className="btn btn--primary" onClick={onNext} autoFocus>
              Next round
            </button>
          ) : (
            <p className="over__wait">Waiting for the host to start the next round</p>
          )}
          <button type="button" className="btn btn--ghost" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>
    </div>
  )
}
