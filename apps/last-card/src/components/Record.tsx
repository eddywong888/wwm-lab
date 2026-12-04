import { useState } from 'react'
import { clearStats, getStats } from '../stats.ts'

/** This player's results so far, kept on this device. */
export default function Record() {
  const [stats, setStats] = useState(getStats)
  const [asking, setAsking] = useState(false)
  const rate = stats.rounds > 0 ? Math.round((stats.wins / stats.rounds) * 100) : 0

  const items: [label: string, value: string][] = [
    ['Rounds played', String(stats.rounds)],
    ['Rounds won', stats.rounds > 0 ? `${stats.wins} (${rate}%)` : '0'],
    ['Points won', String(stats.points)],
    ['Best round', `${stats.best} pts`],
    ['Best winning run', String(stats.bestStreak)],
    ['Games won', stats.games > 0 ? `${stats.gameWins} of ${stats.games}` : '0'],
  ]

  return (
    <section className="record" aria-labelledby="record-title">
      <h2 id="record-title">Your stats</h2>
      {stats.rounds === 0 ? (
        <p className="record__note">Finish a round and your results show up here. They are kept on this device only.</p>
      ) : (
        <>
          <dl className="record__grid">
            {items.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="record__note">Kept on this device only. Games are counted when a points target is set.</p>
          {asking ? (
            <div className="home__row">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  clearStats()
                  setStats(getStats())
                  setAsking(false)
                }}
              >
                Reset stats
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setAsking(false)}>
                Keep them
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setAsking(true)}>
              Reset stats
            </button>
          )}
        </>
      )}
    </section>
  )
}
