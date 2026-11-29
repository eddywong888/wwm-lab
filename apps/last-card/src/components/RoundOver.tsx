import type { PlayerView } from '../game/types.ts'

interface Props {
  view: PlayerView
  isHost: boolean
  onNext: () => void
  onLeave: () => void
}

export default function RoundOver({ view, isHost, onNext, onLeave }: Props) {
  const winner = view.players.find((p) => p.id === view.winnerId)
  const ranked = [...view.players].sort((a, b) => b.wins - a.wins)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Round over">
      <div className="sheet over">
        <p className="over__trophy">Round {view.round}</p>
        <h2>{winner ? (winner.id === view.youId ? 'You win the round!' : `${winner.name} wins the round!`) : 'Round over'}</h2>
        <ul className="tally" aria-label="Win tally">
          {ranked.map((p) => (
            <li key={p.id} className={p.id === view.winnerId ? 'is-winner' : ''}>
              <span>{p.name}</span>
              <span>{p.wins}</span>
            </li>
          ))}
        </ul>
        <div className="over__btns">
          {isHost ? (
            <button type="button" className="btn btn--primary" onClick={onNext} autoFocus>
              Next round
            </button>
          ) : (
            <p className="over__wait">Waiting for the host…</p>
          )}
          <button type="button" className="btn btn--ghost" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>
    </div>
  )
}
