import { useEffect, useState } from 'react'
import { formatTime } from '../game/race.ts'
import { MIN_PLAYERS } from '../game/types.ts'
import type { RoomView } from '../game/types.ts'
import type { Reaction } from '../net/reactions.ts'
import { sfx } from '../sound.ts'
import BirdIcon from './BirdIcon.tsx'
import type { HostControls } from './Lobby.tsx'
import { ReactionBar, ReactionFeedList } from './ReactionBar.tsx'

interface Props {
  view: RoomView
  host: HostControls | null
  reactions: Reaction[]
  onReact: (emoji: string) => void
  onLeave: () => void
}

export default function Results({ view, host, reactions, onReact, onLeave }: Props) {
  const results = view.results ?? []
  const total = view.race?.gates ?? view.gates
  const winner = results[0]?.timeMs != null ? view.players.find((p) => p.id === results[0].id) : undefined
  const [iWon] = useState(() => winner?.id === view.youId)
  useEffect(() => {
    sfx(iWon ? 'win' : 'finish')
  }, [iWon])

  return (
    <main className="sheet sheet--tall results">
      <h1 className="h h--big">{winner ? (winner.id === view.youId ? 'You won the race' : `${winner.name} won the race`) : 'Nobody reached the garland'}</h1>
      <ol className="places">
        {results.map((s) => {
          const p = view.players.find((x) => x.id === s.id)
          return (
            <li key={s.id} className={`places__one${s.id === view.youId ? ' is-you' : ''}`}>
              <span className="places__n">{s.place}</span>
              <BirdIcon kind={p?.bird ?? 0} size={46} />
              <span className="places__name">
                {p?.name ?? 'Left the room'}
                <small>
                  {s.crashes === 0 ? 'No crashes' : `${s.crashes} ${s.crashes === 1 ? 'crash' : 'crashes'}`}
                  {p && p.wins > 0 ? `, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'} so far` : ''}
                </small>
              </span>
              <span className="places__time">{s.timeMs !== null ? formatTime(s.timeMs) : `Gate ${s.gates} of ${total}`}</span>
            </li>
          )
        })}
      </ol>

      <ReactionBar onReact={onReact} />
      <ReactionFeedList reactions={reactions} players={view.players} />

      {host ? (
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
            Race again
          </button>
          <button type="button" className="btn" onClick={host.backToLobby}>
            Change settings
          </button>
        </div>
      ) : (
        <p className="wait" role="status">
          Waiting for the host to start the next race.
        </p>
      )}
      <div className="foot">
        <button type="button" className="btn btn--text" onClick={onLeave}>
          Leave room
        </button>
      </div>
    </main>
  )
}
