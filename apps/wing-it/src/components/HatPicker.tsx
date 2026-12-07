import { hatNeed, HATS } from '../game/hats.ts'
import { hatOpen, streak, streakLine } from '../play/streak.ts'
import BirdIcon from './BirdIcon.tsx'

interface Props {
  bird: number
  value: number
  onChange: (hat: number) => void
}

/** The hats, on the player's own bird. One not yet earned says what it takes. */
export default function HatPicker({ bird, value, onChange }: Props) {
  const best = streak().best
  return (
    <>
      <div className="birds" role="group" aria-label="Your hat">
        {HATS.map((h, i) => {
          const open = hatOpen(i, best)
          return (
            <button key={h.name} type="button" className="birds__one" aria-pressed={i === value} disabled={!open} onClick={() => onChange(i)}>
              <BirdIcon kind={bird} size={52} hat={i} />
              <span>{h.name}</span>
              {!open && <small>{hatNeed(i)}</small>}
            </button>
          )
        })}
      </div>
      <p className="hint">Hats are earned in Practise, and only change how your bird looks. {streakLine()}</p>
    </>
  )
}
