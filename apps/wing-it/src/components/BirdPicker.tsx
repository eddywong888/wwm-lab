import { FLIGHT_TYPES, flightType, lift } from '../game/physics.ts'
import { BIRD_FACTS } from '../birdFacts.ts'
import { BIRDS } from '../render/birds.ts'
import BirdIcon from './BirdIcon.tsx'

interface Props {
  value: number
  /** Birds other players in the room are flying, by bird number, with who has each. */
  taken?: Map<number, string>
  onChange: (bird: number) => void
  /** The host has set every bird to fly the same way, so there are no traits to show. */
  same?: boolean
}

/** Where a bird sits between the lowest and highest of all the birds, as a share of a bar. */
function share(pick: (kind: number) => number, kind: number): number {
  const all = FLIGHT_TYPES.map((_, i) => pick(i))
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  return 0.14 + 0.86 * ((pick(kind) - lo) / (hi - lo || 1))
}

const TRAITS: { label: string; low: string; high: string; pick: (kind: number) => number }[] = [
  { label: 'Weight', low: 'light', high: 'heavy', pick: (k) => flightType(k).gravity },
  { label: 'Flap', low: 'gentle', high: 'strong', pick: (k) => lift(flightType(k)) },
  { label: 'Size', low: 'small', high: 'big', pick: (k) => flightType(k).r },
]

export default function BirdPicker({ value, taken, onChange, same }: Props) {
  const type = flightType(value)
  const fact = BIRD_FACTS[value % BIRD_FACTS.length]
  return (
    <>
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
    {same ? (
      <p className="hint">Same for all is on: every bird flies the same way in this room.</p>
    ) : (
    <div className="trait" aria-live="polite">
      <p>
        <strong>
          {BIRDS[value % BIRDS.length].name}: {type.style.toLowerCase()}.
        </strong>{' '}
        {type.blurb}
      </p>
      <p>
        <strong>Special:</strong> {type.specialText}
      </p>
      <dl>
        {TRAITS.map((t) => {
          const s = share(t.pick, value)
          return (
            <div key={t.label}>
              <dt>{t.label}</dt>
              <dd>
                <span className="trait__bar" role="img" aria-label={s < 0.4 ? t.low : s > 0.7 ? t.high : 'medium'}>
                  <span style={{ width: `${Math.round(s * 100)}%` }} />
                </span>
              </dd>
            </div>
          )
        })}
        <div>
          <dt>Crash costs</dt>
          <dd>{type.penalty} s</dd>
        </div>
      </dl>
    </div>
    )}
    <div className="fact" aria-live="polite">
      <p>
        <strong>The real bird: {fact.name}</strong> <i lang="la">({fact.latin})</i>
      </p>
      <dl>
        <div>
          <dt>Size</dt>
          <dd>{fact.size}</dd>
        </div>
        <div>
          <dt>Eats</dt>
          <dd>{fact.eats}</dd>
        </div>
        <div>
          <dt>Lives</dt>
          <dd>{fact.lives}</dd>
        </div>
      </dl>
      <p>{fact.know}</p>
    </div>
    </>
  )
}
