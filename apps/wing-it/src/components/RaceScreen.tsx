import { useEffect, useState } from 'react'
import { formatTime } from '../game/race.ts'
import type { RoomLink, RoomView } from '../game/types.ts'
import type { Reaction } from '../net/reactions.ts'
import { Flight } from '../play/flight.ts'
import { bindFlap } from '../play/input.ts'
import type { Stage } from '../render/stage.ts'
import { setDebug } from '../debug.ts'
import { useWakeLock } from '../useWakeLock.ts'
import FlightMenu from './FlightMenu.tsx'
import { ReactionBar, ReactionFeedList } from './ReactionBar.tsx'

interface Props {
  view: RoomView
  startAt: number
  link: RoomLink
  stage: Stage
  reactions: Reaction[]
  onReact: (emoji: string) => void
  onLeave: () => void
}

/** The race itself. The canvas does the drawing; this adds the few controls that sit on top of it. */
export default function RaceScreen({ view, startAt, link, stage, reactions, onReact, onLeave }: Props) {
  // The race is fixed for as long as this screen is shown (a new race mounts a new screen).
  const [setup] = useState(() => {
    const race = view.race as NonNullable<RoomView['race']>
    return {
      race,
      code: view.roomCode,
      meIndex: race.roster.indexOf(view.youId),
      roster: race.roster.map((id) => {
        const p = view.players.find((x) => x.id === id)
        return { id, name: p?.name ?? 'Bird', kind: p?.bird ?? 0, hat: p?.hat ?? 0 }
      }),
    }
  })
  const [finishMs, setFinishMs] = useState<number | null>(null)
  useWakeLock(true)

  useEffect(() => {
    const flight = new Flight({
      mode: 'race',
      seed: setup.race.seed,
      gates: setup.race.gates,
      startAt,
      raceId: setup.race.id,
      same: setup.race.same,
      theme: setup.race.theme,
      items: setup.race.items,
      quiz: setup.race.quiz,
      saveKey: `${setup.code}:${setup.race.id}`,
      roster: setup.roster,
      meIndex: setup.meIndex,
      link,
      fx: stage.fx,
      best: null,
      onFinish: (ms) => setFinishMs(ms),
    })
    stage.setDriver(flight)
    setDebug({ flight })
    const unbind = bindFlap(flight)
    return () => {
      unbind()
      flight.destroy()
      stage.setDriver(null)
      setDebug({ flight: null })
    }
  }, [setup, startAt, link, stage])

  return (
    <div className="race">
      <FlightMenu exitLabel="Leave room" onExit={onLeave} />
      <ReactionFeedList reactions={reactions} players={view.players} />
      {setup.meIndex < 0 && (
        <p className="race__note" role="status">
          This race is already under way. You fly in the next one.
        </p>
      )}
      {finishMs !== null && (
        <div className="race__note" role="status">
          <p>
            {setup.race.quiz >= 0 ? 'All answered.' : `Home in ${formatTime(finishMs)}.`} Waiting for the other birds.
          </p>
          <ReactionBar onReact={onReact} />
        </div>
      )}
    </div>
  )
}
