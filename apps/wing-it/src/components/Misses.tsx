import type { Miss } from '../play/misses.ts'

/** The questions a player got wrong, each with its right answer, to go over after the race. */
export default function Misses({ list, reached }: { list: Miss[]; reached: boolean }) {
  if (list.length === 0) return reached ? <p className="hint">You got every question you reached right.</p> : null
  return (
    <section className="misses" aria-label="Questions you missed">
      <h2 className="misses__h">
        {list.length === 1 ? 'One to go over' : `${list.length} to go over`}
      </h2>
      <ul className="misses__list">
        {list.map((m) => (
          <li key={m.phrase}>
            <strong>{m.phrase}</strong>
            <small>You chose “{m.chose}”.</small>
          </li>
        ))}
      </ul>
    </section>
  )
}
