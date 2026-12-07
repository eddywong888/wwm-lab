import { useEffect, useRef } from 'react'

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
    else if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="howto" onClose={onClose} aria-labelledby="howto-h">
      <h2 id="howto-h">How to play</h2>
      <ul>
        <li>Tap the screen, click, or press Space to flap. Stop flapping and your bird sinks.</li>
        <li>Fly through the gap in each gate. Touch a gate or the riverbank and you crash.</li>
        <li>Some gates are different: a gap that slides, a long tunnel, a low bough to duck under, and a spiky fruit swinging on a vine. Keep under the fruit.</li>
        <li>In a race a crash costs you about 2 seconds. You come back just before the gate you missed.</li>
        <li>Each bird handles differently and has one special of its own, shown when you pick it: one dives while you hold your finger down, one bounces off the riverbank, one earns short bursts of speed. Otherwise every bird flies forward at the same speed.</li>
        <li>Fly into a white feather and your next crash does not count. A golden seed halves the wait after your next crash.</li>
        <li>Everyone flies the same course at the same time. The first bird through the garland wins.</li>
        <li>Fall well behind in last place and a light tailwind helps you catch up, unless the host has turned it off.</li>
        <li>In a quiz race (English or maths) each question hangs its answers in lanes: fly through the right one, then through the gate after it. A wrong answer knocks you down for a moment, just like hitting a gate. The most right answers wins; if birds are level, the first one home. A question you get wrong comes round again a little later, and Practise on the home screen can go over your misses.</li>
        <li>Practise on days in a row to earn hats for your bird: a leaf for your first practice, up to a crown for ten days running. A hat you have earned is yours to keep.</li>
        <li>Flying solo, one crash ends the run, unless you are holding a feather. Count the gates and beat your best.</li>
      </ul>
      <button type="button" className="btn btn--primary" onClick={onClose}>
        Got it
      </button>
    </dialog>
  )
}
