import { useEffect, useRef } from 'react'
import { POINTS_FOOLED, POINTS_KNEW, POINTS_TRUTH } from '../game/types.ts'

interface Props {
  open: boolean
  onClose: () => void
}

export default function HowTo({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="howto" onClose={onClose} aria-labelledby="howto-h">
      <h2 id="howto-h">How to play</h2>
      <ol className="howto__steps">
        <li>
          <strong>Read the question.</strong> It is an odd one, and you probably do not know the answer. That is the idea.
        </li>
        <li>
          <strong>Write a fib.</strong> Make up an answer that sounds real. Nobody sees who wrote what.
        </li>
        <li>
          <strong>Find the fact.</strong> Every fib is shown mixed up with the real answer. Pick the one you think is real.
        </li>
        <li>
          <strong>See who got hooked.</strong> The real answer is shown, with who wrote each fib and who fell for it.
        </li>
      </ol>
      <h3>Points</h3>
      <ul className="howto__points">
        <li>
          <b>+{POINTS_TRUTH}</b> for picking the real answer
        </li>
        <li>
          <b>+{POINTS_FOOLED}</b> for every player who picks your fib
        </li>
        <li>
          <b>+{POINTS_KNEW}</b> if you write the real answer yourself, because you knew it
        </li>
      </ul>
      <p className="howto__note">
        If two players write the same fib they share it. With only a few players the game adds fibs of its own, so there is
        always a choice.
      </p>
      <button type="button" className="btn btn--primary" onClick={onClose}>
        Got it
      </button>
    </dialog>
  )
}
