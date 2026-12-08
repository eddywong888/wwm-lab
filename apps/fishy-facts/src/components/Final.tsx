import type { PlayerInfo, PlayerView } from '../game/types.ts'
import Fish from './Fish.tsx'
import { Scoreboard } from './parts.tsx'
import { byScore, joinNames } from './names.ts'

/** The players with the most of something, or none when nobody scored any. */
function best(players: PlayerInfo[], of: (p: PlayerInfo) => number): PlayerInfo[] {
  const top = Math.max(0, ...players.map(of))
  return top === 0 ? [] : players.filter((p) => of(p) === top)
}

interface Props {
  view: PlayerView
  isHost: boolean
  onAgain: () => void
  onLeave: () => void
}

export default function Final({ view, isHost, onAgain, onLeave }: Props) {
  const sorted = byScore(view.players)
  const winners = sorted.filter((p) => p.score === sorted[0]?.score)
  const fibbers = best(view.players, (p) => p.fooled)
  const finders = best(view.players, (p) => p.truths)
  const hostName = view.players.find((p) => p.id === view.hostId)?.name ?? 'the host'
  const youWon = winners.some((p) => p.id === view.youId)
  return (
    <div className="screen final">
      <div className="final__top">
        <div className="final__fish" aria-hidden="true">
          {winners.map((p) => (
            <Fish key={p.id} fish={p.fish} size={96} />
          ))}
        </div>
        <p className="question__kicker">{winners.length > 1 ? 'A tie' : 'The winner'}</p>
        <h1 className="final__title">{joinNames(winners.map((p) => p.name))}</h1>
        <p className="final__sub">
          {youWon ? 'That is you. Well fibbed!' : `${winners[0]?.score ?? 0} points`}
        </p>
      </div>

      <div className="card">
        <h2 className="h2">Final scores</h2>
        <Scoreboard view={view} />
      </div>

      {(fibbers.length > 0 || finders.length > 0) && (
        <div className="awards">
          {fibbers.length > 0 && (
            <div className="card award">
              <p className="label">Best fibber</p>
              <p className="award__name">{joinNames(fibbers.map((p) => p.name))}</p>
              <p className="hint">
                hooked other players {fibbers[0].fooled} {fibbers[0].fooled === 1 ? 'time' : 'times'}
              </p>
            </div>
          )}
          {finders.length > 0 && (
            <div className="card award">
              <p className="label">Fact finder</p>
              <p className="award__name">{joinNames(finders.map((p) => p.name))}</p>
              <p className="hint">
                got the real answer {finders[0].truths} {finders[0].truths === 1 ? 'time' : 'times'}
              </p>
            </div>
          )}
        </div>
      )}

      {isHost ? (
        <button type="button" className="btn btn--primary btn--wide" onClick={onAgain}>
          Play again
        </button>
      ) : (
        <p className="waiting waiting--onsea">{hostName} can start another game</p>
      )}
      <button type="button" className="btn btn--ghost btn--onsea" onClick={onLeave}>
        Leave room
      </button>
    </div>
  )
}
