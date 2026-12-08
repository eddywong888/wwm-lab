import { useState } from 'react'
import type { Action, PlayerView } from '../game/types.ts'
import { FIB_MAX } from '../game/types.ts'
import { cleanFib, fibProblem } from '../game/text.ts'
import { Shoal } from './parts.tsx'

interface Props {
  view: PlayerView
  onAction: (a: Action) => void
}

export default function Write({ view, onAction }: Props) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  const sent = view.yourFib !== null && !editing
  const submit = () => {
    const clean = cleanFib(text)
    const problem = fibProblem(clean)
    if (problem === 'empty') return setError('Write an answer first.')
    if (problem === 'rude') return setError('Keep it friendly. Try another answer.')
    setError(null)
    setEditing(false)
    onAction({ type: 'fib', text: clean })
  }

  return (
    <>
      <div className="card question">
        <p className="question__kicker">Write a fib</p>
        <h1 className="question__text">{view.question?.text}</h1>
      </div>

      {sent ? (
        <div className="card sent">
          <p className="label">Your fib is in</p>
          <p className="sent__text">{view.yourFib}</p>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => {
              setText(view.yourFib ?? '')
              setEditing(true)
            }}
          >
            Change it
          </button>
        </div>
      ) : (
        <form
          className="card write"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <label className="label" htmlFor="ff-fib">
            Make up an answer that sounds real
          </label>
          <input
            id="ff-fib"
            className="input input--fib"
            value={text}
            maxLength={FIB_MAX}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            aria-describedby="ff-fib-help"
            aria-invalid={error !== null}
            onChange={(e) => {
              setText(e.target.value)
              setError(null)
            }}
          />
          <p id="ff-fib-help" className={`hint${error ? ' hint--bad' : ''}`} role={error ? 'alert' : undefined}>
            {error ?? `Nobody will see who wrote it. Know the real answer? Write it for a bonus. ${Array.from(text).length}/${FIB_MAX}`}
          </p>
          <button type="submit" className="btn btn--primary btn--wide">
            {editing ? 'Send the new fib' : 'Send my fib'}
          </button>
        </form>
      )}

      <Shoal view={view} doneWord="done" />
    </>
  )
}
