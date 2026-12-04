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
  const champion = view.players.find((p) => p.id === view.matchWinnerId)
  const youWon = (champion ?? winner)?.id === view.youId
  const ranked = [...view.players].sort((a, b) => b.score - a.score)
  const target = view.rules.target

  let title = 'Round over'
  if (champion) title = champion.id === view.youId ? 'You win the game' : `${champion.name} wins the game`
  else if (winner) title = winner.id === view.youId ? 'You win the round' : `${winner.name} wins the round`

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className={`sheet over${champion ? ' over--game' : ''}`}>
        {youWon && (
          <div className="over__burst" aria-hidden="true">
            {SPARKS.map((i) => (
              <i key={i} style={{ '--a': `${(i * 360) / SPARKS.length}deg`, '--d': `${34 + (i % 3) * 12}px` } as React.CSSProperties} />
            ))}
          </div>
        )}
        <p className="over__round">
          {champion ? `After ${view.round} ${view.round === 1 ? 'round' : 'rounds'}` : `Round ${view.round}`}
        </p>
        <h2 id="over-title">{title}</h2>
        {winner && (
          <p className="over__gain">
            {winner.id === view.youId ? 'You take' : `${winner.name} takes`} {view.roundPoints}{' '}
            {view.roundPoints === 1 ? 'point' : 'points'} from the cards left in the other hands.
          </p>
        )}
        <table className="tally">
          <caption className="sr-only">Points after this round</caption>
          <thead>
            <tr>
              <th scope="col">Player</th>
              <th scope="col">Left in hand</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((p) => (
              <tr key={p.id} className={p.id === (champion ?? winner)?.id ? 'is-winner' : ''}>
                <th scope="row">
                  <span className="tally__name">
                    {p.id === (champion ?? winner)?.id && <IconCrown size={18} />}
                    <span>
                      {p.name}
                      {p.id === view.youId ? ' (you)' : ''}
                    </span>
                  </span>
                </th>
                <td className="tally__left">{p.id === view.winnerId ? `+${view.roundPoints}` : p.left > 0 ? p.left : 0}</td>
                <td className="tally__wins">{p.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {target > 0 && !champion && <p className="over__target">First to {target} points wins the game.</p>}
        <div className="over__btns">
          {isHost ? (
            <button type="button" className="btn btn--primary" onClick={onNext} autoFocus>
              {champion ? 'New game' : 'Next round'}
            </button>
          ) : (
            <p className="over__wait">
              {champion ? 'Waiting for the host to start a new game' : 'Waiting for the host to start the next round'}
            </p>
          )}
          <button type="button" className="btn btn--ghost" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>
    </div>
  )
}
