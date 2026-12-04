import { BIRDS } from '../render/birds.ts'
import BirdIcon from './BirdIcon.tsx'

interface Props {
  value: number
  /** Birds other players in the room are flying, by bird number, with who has each. */
  taken?: Map<number, string>
  onChange: (bird: number) => void
}

export default function BirdPicker({ value, taken, onChange }: Props) {
  return (
    <div className="birds" role="group" aria-label="Your bird">
      {BIRDS.map((b, i) => {
        const owner = i === value ? undefined : taken?.get(i)
        return (
          <button
            key={b.name}
            type="button"
            className="birds__one"
            aria-pressed={i === value}
            disabled={owner !== undefined}
            title={owner !== undefined ? `${owner} is flying the ${b.name}` : undefined}
            onClick={() => onChange(i)}
          >
            <BirdIcon kind={i} size={52} flapping={i === value} />
            <span>{owner !== undefined ? owner : b.name}</span>
          </button>
        )
      })}
    </div>
  )
}
