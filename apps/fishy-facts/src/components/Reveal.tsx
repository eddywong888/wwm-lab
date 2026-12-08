import type { CSSProperties } from 'react'
import type { OptionView, PlayerView } from '../game/types.ts'
import { POINTS_FOOLED, POINTS_KNEW, POINTS_TRUTH } from '../game/types.ts'
import Fish from './Fish.tsx'
import { Scoreboard } from './parts.tsx'
import { joinNames, nameOf } from './names.ts'

/** Seconds between one answer turning over and the next. */
const STEP = 1.5

function VoterChips({ view, ids }: { view: PlayerView; ids: string[] }) {
  if (ids.length === 0) return <p className="answer__none">Nobody picked this.</p>
  return (
    <ul className="answer__voters" aria-label="Picked by">
      {ids.map((id) => {
        const p = view.players.find((x) => x.id === id)
        return (
          <li key={id}>
            <Fish fish={p?.fish ?? 0} size={26} />
            {nameOf(view, id)}
          </li>
        )
      })}
    </ul>
  )
}

function Answer({ view, o, delay }: { view: PlayerView; o: OptionView; delay: number }) {
  const authors = o.authors.map((id) => nameOf(view, id, true))
  const onlyYou = o.authors.length === 1 && o.yours
  const earned = o.voters.length * POINTS_FOOLED
  return (
    <li className={`answer${o.truth ? ' answer--fact' : ''}`} style={{ '--delay': `${delay}s` } as CSSProperties}>
      <p className="answer__tag">{o.truth ? 'The real answer' : o.house ? 'A fib from the game' : onlyYou ? 'Your fib' : `A fib by ${joinNames(authors)}`}</p>
      <p className="answer__text">{o.text}</p>
      <VoterChips view={view} ids={o.voters} />
      {o.truth && o.voters.length > 0 && <p className="answer__points">+{POINTS_TRUTH} each</p>}
      {!o.truth && !o.house && earned > 0 && (
        <p className="answer__points">
          +{earned} for {joinNames(authors)}
          {authors.length > 1 ? ' each' : ''}
        </p>
      )}
    </li>
  )
}

/** One line that tells this player how their own round went. */
function yourLine(view: PlayerView): string {
  const g = view.gains[view.youId]
  const parts: string[] = []
  if (view.youKnew) parts.push(`You wrote the real answer: +${POINTS_KNEW}.`)
  const picked = view.options.find((o) => o.id === view.yourVote)
  if (picked?.truth) parts.push(`You found the fact: +${POINTS_TRUTH}.`)
  else if (picked) {
    parts.push(picked.house ? 'You fell for a fib from the game.' : `You fell for a fib by ${joinNames(picked.authors.map((id) => nameOf(view, id, true)))}.`)
  } else if (!view.youKnew) parts.push('You did not pick an answer.')
  const mine = view.options.find((o) => o.yours)
  if (mine) {
    const n = mine.voters.length
    parts.push(n === 0 ? 'Nobody took your bait.' : `Your fib hooked ${n} ${n === 1 ? 'player' : 'players'}: +${g?.fooled ?? n * POINTS_FOOLED}.`)
  }
  return parts.join(' ')
}

interface Props {
  view: PlayerView
  isHost: boolean
  onNext: () => void
}

export default function Reveal({ view, isHost, onNext }: Props) {
  // Fibs first, the least believed first; the real answer is turned over last.
  const fibs = view.options.filter((o) => !o.truth).sort((a, b) => a.voters.length - b.voters.length)
  const fact = view.options.find((o) => o.truth)
  const order = fact ? [...fibs, fact] : fibs
  const after = order.length * STEP
  const gains: Record<string, number> = {}
  for (const [id, g] of Object.entries(view.gains)) gains[id] = g.truth + g.fooled + g.knew
  const last = view.round >= view.settings.rounds
  const hostName = view.players.find((p) => p.id === view.hostId)?.name ?? 'the host'
  const knew = view.knew.filter((id) => id !== view.youId).map((id) => nameOf(view, id))

  return (
    <>
      <div className="card question question--small">
        <p className="question__kicker">The answers</p>
        <h1 className="question__text">{view.question?.text}</h1>
      </div>

      <ol className="answers">
        {order.map((o, i) => (
          <Answer key={o.id} view={view} o={o} delay={i * STEP} />
        ))}
      </ol>

      <div className="after" style={{ '--delay': `${after}s` } as CSSProperties}>
        {view.fact && (
          <div className="card fact">
            <p className="label">Did you know?</p>
            <p>{view.fact}</p>
            {knew.length > 0 && (
              <p className="fact__knew">
                {joinNames(knew)} wrote the real answer: +{POINTS_KNEW}
                {knew.length > 1 ? ' each' : ''}.
              </p>
            )}
          </div>
        )}
        <p className="yours" role="status">
          {yourLine(view)}
        </p>
        <div className="card">
          <h2 className="h2">Scores</h2>
          <Scoreboard view={view} gains={gains} />
        </div>
        {isHost ? (
          <button type="button" className="btn btn--primary btn--wide" onClick={onNext}>
            {last ? 'See the final scores' : 'Next question'}
          </button>
        ) : (
          <p className="waiting waiting--onsea">Waiting for {hostName} to go on</p>
        )}
      </div>
    </>
  )
}
