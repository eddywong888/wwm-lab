import { useEffect, useState } from 'react'
import { THEMES } from '../game/course.ts'
import { nameOf as quizName } from '../game/quiz.ts'
import { missesFor } from '../play/misses.ts'
import Misses from './Misses.tsx'
import { formatTime } from '../game/race.ts'
import { MIN_PLAYERS } from '../game/types.ts'
import type { RoomView } from '../game/types.ts'
import type { Reaction } from '../net/reactions.ts'
import { sfx } from '../sound.ts'
import BirdIcon from './BirdIcon.tsx'
import BirdPicker from './BirdPicker.tsx'
import type { HostControls } from './Lobby.tsx'
import { ReactionBar, ReactionFeedList } from './ReactionBar.tsx'

const ordinal = (n: number): string => ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] ?? String(n)

interface Props {
  view: RoomView
  host: HostControls | null
  reactions: Reaction[]
  onReact: (emoji: string) => void
  onBird: (bird: number) => void
  onLeave: () => void
}

export default function Results({ view, host, reactions, onReact, onBird, onLeave }: Props) {
  const results = view.results ?? []
  const total = view.race?.gates ?? view.gates
  const first = results[0]?.timeMs != null ? results[0] : undefined
  const nameOf = (id: string, kept?: string) => view.players.find((p) => p.id === id)?.name ?? kept ?? 'A bird that left'
  // A grammar race goes to the most right answers; among birds level on answers, to the first one home.
  const quiz = (view.race?.quiz ?? -1) >= 0
  const topScore = results[0]?.score ?? 0
  const tied = quiz ? results.filter((s) => (s.score ?? 0) === topScore) : []
  const lead = quiz ? (topScore > 0 ? results[0] : undefined) : first
  const homeFirst = tied.length > 1 && lead?.timeMs != null ? ', and home first' : ''
  const winner = lead ? { id: lead.id, name: nameOf(lead.id, lead.name) } : undefined
  const match = view.match
  const champId = match?.over ? Object.keys(match.wins).find((id) => match.wins[id] > match.of / 2) : undefined
  const champion = match && champId ? { id: champId, name: nameOf(champId, match.names[champId]) } : undefined
  // Everyone in the room, plus anyone who won a race and has since left.
  const scorers = match ? [...new Set([...view.players.map((p) => p.id), ...Object.keys(match.wins)])] : []
  const table = match ? scorers.map((id) => ({ id, name: nameOf(id, match.names[id]), won: match.wins[id] ?? 0 })).sort((a, b) => b.won - a.won) : []
  const me = view.players.find((p) => p.id === view.youId)
  const taken = new Map(view.players.filter((p) => p.id !== view.youId).map((p) => [p.bird, p.name]))
  // A close finish, and a line each for what stood out in the race.
  const second = results[1]
  const gap = !quiz && first && second?.timeMs != null && first.timeMs != null ? second.timeMs - first.timeMs : null
  const who = (s: { id: string; name?: string }, start = true) => (s.id === view.youId ? (start ? 'You' : 'you') : nameOf(s.id, s.name))
  const awards: string[] = []
  if (results.length >= 2 && !quiz) {
    const home = results.filter((s) => s.timeMs !== null)
    const least = Math.min(...home.map((s) => s.crashes))
    const most = Math.max(...results.map((s) => s.crashes))
    const cleanest = home.filter((s) => s.crashes === least)
    const clumsiest = results.filter((s) => s.crashes === most)
    if (cleanest.length === 1 && least < most) awards.push(`Cleanest flight: ${who(cleanest[0])}, ${least === 0 ? 'no crashes' : least === 1 ? '1 crash' : `${least} crashes`}.`)
    if (clumsiest.length === 1 && most > 0) awards.push(`Most crashes: ${who(clumsiest[0])}, ${most}.`)
    const climbs = results.map((s) => ({ s, up: s.timeMs !== null && s.worst ? s.worst - s.place : 0 })).sort((a, b) => b.up - a.up)
    if (climbs[0].up >= 2 && climbs[0].up > (climbs[1]?.up ?? 0)) {
      awards.push(`Biggest comeback: ${who(climbs[0].s)}, from ${ordinal(climbs[0].s.worst as number)} to ${ordinal(climbs[0].s.place)}.`)
    }
  }
  const [iWon] = useState(() => (match?.over ? champion?.id === view.youId : winner?.id === view.youId))
  useEffect(() => {
    sfx(iWon ? 'win' : 'finish')
  }, [iWon])

  return (
    <main className="sheet sheet--tall results">
      <h1 className="h h--big">
        {champion
          ? champion.id === view.youId
            ? `You won the best of ${match?.of}`
            : `${champion.name} won the best of ${match?.of}`
          : winner
            ? winner.id === view.youId
              ? quiz
                ? `You won with ${topScore} right${homeFirst}`
                : 'You won the race'
              : quiz
                ? `${winner.name} won with ${topScore} right${homeFirst}`
                : `${winner.name} won the race`
            : quiz
              ? 'Nobody got one right'
              : 'Nobody reached the garland'}
      </h1>
      {match && (
        <p className="series" role="status">
          <strong>{match.over ? 'Final score' : `Best of ${match.of}`}:</strong>{' '}
          {table.map((p) => `${p.name} ${p.won}`).join(', ')}.
          {!match.over && ` First to ${Math.floor(match.of / 2) + 1} wins.`}
        </p>
      )}
      <p className="hint">{quiz ? `Quiz: ${quizName(view.race?.quiz ?? 0)}.` : `Course: ${THEMES[view.race?.theme ?? 0]?.name ?? THEMES[0].name}.`}</p>
      {first && second && gap !== null && gap < 500 && (
        <p className="series" role="status">
          {gap < 5 ? (
            <>
              <strong>Photo finish:</strong> {who(first)} and {who(second, false)} were too close to tell apart. The win goes to {who(first, false)}.
            </>
          ) : (
            <>
              <strong>Photo finish:</strong> {who(first)} beat {who(second, false)} by {(Math.max(10, gap) / 1000).toFixed(2)} s.
            </>
          )}
        </p>
      )}
      <ol className="places">
        {results.map((s) => {
          const p = view.players.find((x) => x.id === s.id)
          return (
            <li key={s.id} className={`places__one${s.id === view.youId ? ' is-you' : ''}`}>
              <span className="places__n">{s.place}</span>
              <BirdIcon kind={s.bird ?? p?.bird ?? 0} size={46} hat={p?.hat ?? 0} />
              <span className="places__name">
                {p?.name ?? s.name ?? 'Left the room'}
                <small>
                  {quiz ? s.timeMs !== null ? `Home in ${formatTime(s.timeMs)}` : 'Did not get home' : s.crashes === 0 ? 'No crashes' : `${s.crashes} ${s.crashes === 1 ? 'crash' : 'crashes'}`}
                  {p && p.wins > 0 ? `, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'} so far` : ''}
                </small>
              </span>
              <span className="places__time">{quiz ? `${s.score ?? 0} of ${total}` : s.timeMs !== null ? formatTime(s.timeMs) : `Gate ${s.gates} of ${total}`}</span>
            </li>
          )
        })}
      </ol>
      {awards.length > 0 && (
        <ul className="hint awards">
          {awards.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      {quiz && results.some((s) => s.id === view.youId) && <Misses list={missesFor(`${view.roomCode}:${view.race?.id}`)} reached />}

      <ReactionBar onReact={onReact} />
      <ReactionFeedList reactions={reactions} players={view.players} />

      {me && (!match || !match.over) && (
        <details className="swap">
          <summary>Change your bird for the next race</summary>
          <BirdPicker value={me.bird} taken={taken} onChange={onBird} same={view.same || view.quiz >= 0} />
        </details>
      )}

      {host ? (
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
            {match ? (match.over ? 'New series' : 'Next race') : 'Race again'}
          </button>
          <button type="button" className="btn" onClick={host.backToLobby}>
            Change settings
          </button>
        </div>
      ) : (
        <p className="wait" role="status">
          {match?.over ? 'Waiting for the host.' : 'Waiting for the host to start the next race.'}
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
