import type { Action, PlayerView } from '../game/types.ts'
import { POINTS_KNEW } from '../game/types.ts'
import { Shoal } from './parts.tsx'

interface Props {
  view: PlayerView
  onAction: (a: Action) => void
}

export default function Vote({ view, onAction }: Props) {
  return (
    <>
      <div className="card question">
        <p className="question__kicker">{view.youKnew ? 'You knew it' : 'Find the fact'}</p>
        <h1 className="question__text">{view.question?.text}</h1>
      </div>

      {view.youKnew ? (
        <div className="card knew" role="status">
          <p className="knew__big">You wrote the real answer!</p>
          <p>
            That is <b>+{POINTS_KNEW}</b> points. Sit back while the others try to find it. Do not give it away.
          </p>
        </div>
      ) : (
        <>
          <p className="vote__ask">One of these is real. Which one?</p>
          <ul className="options">
            {view.options.map((o) => {
              const picked = view.yourVote === o.id
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    className={`option${picked ? ' is-picked' : ''}`}
                    disabled={o.yours}
                    aria-pressed={picked}
                    onClick={() => onAction({ type: 'vote', optionId: o.id })}
                  >
                    <span className="option__text">{o.text}</span>
                    {o.yours && <span className="option__tag">your fib</span>}
                    {picked && <span className="option__tag option__tag--pick">your pick</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          {view.yourVote && <p className="hint hint--onsea">You can change your pick until everyone has chosen.</p>}
        </>
      )}

      <Shoal view={view} doneWord="picked" />
    </>
  )
}
