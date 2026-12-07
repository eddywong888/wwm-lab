import type { RoomLink, RoomView } from '../game/types.ts'
import type { Reaction } from '../net/reactions.ts'
import type { Stage } from '../render/stage.ts'
import Lobby from './Lobby.tsx'
import type { HostControls } from './Lobby.tsx'
import RaceScreen from './RaceScreen.tsx'
import Results from './Results.tsx'

interface Props {
  view: RoomView
  startAt: number | null
  link: RoomLink
  stage: Stage
  host: HostControls | null
  reactions: Reaction[]
  onReact: (emoji: string) => void
  onBird: (bird: number) => void
  onHat: (hat: number) => void
  onLeave: () => void
}

export default function Room({ view, startAt, link, stage, host, reactions, onReact, onBird, onHat, onLeave }: Props) {
  if (view.phase === 'race' && view.race && startAt !== null) {
    return <RaceScreen key={view.race.id} view={view} startAt={startAt} link={link} stage={stage} reactions={reactions} onReact={onReact} onLeave={onLeave} />
  }
  if (view.phase === 'results') {
    return <Results view={view} host={host} reactions={reactions} onReact={onReact} onBird={onBird} onLeave={onLeave} />
  }
  return <Lobby view={view} host={host} onBird={onBird} onHat={onHat} onLeave={onLeave} />
}
