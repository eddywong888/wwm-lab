import type { Action, PlayerView } from '../game/types.ts'
import type { Reaction } from '../net/reactions.ts'
import Lobby from './Lobby.tsx'
import type { HostControls } from './Lobby.tsx'
import Table from './Table.tsx'
import RoundOver from './RoundOver.tsx'

export interface RoomHostControls extends HostControls {
  nextRound: () => void
}

interface Props {
  view: PlayerView
  host: RoomHostControls | null
  reactions: Reaction[]
  turnEndsAt: number | null
  onReact: (emoji: string) => void
  onAction: (a: Action) => void
  onLeave: () => void
}

export default function Room({ view, host, reactions, turnEndsAt, onReact, onAction, onLeave }: Props) {
  if (view.phase === 'lobby') return <Lobby view={view} host={host} onLeave={onLeave} />
  return (
    <>
      <Table view={view} reactions={reactions} turnEndsAt={turnEndsAt} onReact={onReact} onAction={onAction} onLeave={onLeave} />
      {view.phase === 'roundOver' && (
        <RoundOver view={view} isHost={host !== null} onNext={() => host?.nextRound()} onLeave={onLeave} />
      )}
    </>
  )
}
