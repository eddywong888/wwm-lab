import { useEffect } from 'react'
import type { Action, PlayerView } from '../game/types.ts'
import { trackPlay } from '../track.ts'
import { useWakeLock } from '../useWakeLock.ts'
import Lobby from './Lobby.tsx'
import type { LobbyControls } from './Lobby.tsx'
import Write from './Write.tsx'
import Vote from './Vote.tsx'
import Reveal from './Reveal.tsx'
import Final from './Final.tsx'
import { RoundHead } from './parts.tsx'

export interface HostControls extends LobbyControls {
  next: () => void
  playAgain: () => void
}

interface Props {
  view: PlayerView
  host: HostControls | null
  timerEndsAt: number | null
  onAction: (a: Action) => void
  onLeave: () => void
}

export default function Room({ view, host, timerEndsAt, onAction, onLeave }: Props) {
  const playing = view.phase === 'write' || view.phase === 'vote' || view.phase === 'reveal'
  // On in the lobby too: a host whose phone falls asleep there closes the room to everyone joining.
  useWakeLock(true)
  useEffect(() => {
    if (playing) trackPlay()
  }, [playing])
  // Each new screen starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view.phase, view.round])

  if (view.phase === 'lobby') return <Lobby view={view} host={host} onLeave={onLeave} />
  if (view.phase === 'final') return <Final view={view} isHost={host !== null} onAgain={() => host?.playAgain()} onLeave={onLeave} />
  const waiting = view.players.filter((p) => !p.done && (p.connected || p.isBot)).length
  return (
    <div className="screen round">
      <RoundHead view={view} endsAt={view.phase === 'reveal' ? null : timerEndsAt} onLeave={onLeave} />
      {view.phase === 'write' && <Write key={view.round} view={view} onAction={onAction} />}
      {view.phase === 'vote' && <Vote view={view} onAction={onAction} />}
      {view.phase === 'reveal' && <Reveal key={view.round} view={view} isHost={host !== null} onNext={host?.next ?? (() => {})} />}
      {host && view.phase !== 'reveal' && waiting > 0 && (
        <button type="button" className="btn btn--ghost btn--onsea btn--small round__skip" onClick={host.next}>
          Stop waiting and go on
        </button>
      )}
    </div>
  )
}
