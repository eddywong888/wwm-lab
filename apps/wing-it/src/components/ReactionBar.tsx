import type { PlayerInfo } from '../game/types.ts'
import { REACTIONS } from '../net/reactions.ts'
import type { Reaction } from '../net/reactions.ts'

/** Buttons to send a quick reaction to everyone in the room. */
export function ReactionBar({ onReact }: { onReact: (emoji: string) => void }) {
  return (
    <div className="react" role="group" aria-label="Send a reaction" data-noflap>
      {REACTIONS.map((e) => (
        <button key={e} type="button" onClick={() => onReact(e)} aria-label={`React ${e}`}>
          {e}
        </button>
      ))}
    </div>
  )
}

/** Reactions other players sent in the last few seconds. */
export function ReactionFeedList({ reactions, players }: { reactions: Reaction[]; players: PlayerInfo[] }) {
  return (
    <ul className="feed" aria-live="polite">
      {reactions.map((r) => (
        <li key={r.id}>
          <span>{players.find((p) => p.id === r.playerId)?.name ?? 'Someone'}</span> {r.emoji}
        </li>
      ))}
    </ul>
  )
}
