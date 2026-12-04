import type { Standing } from './types.ts'

export interface Entry {
  id: string
  gates: number
  x: number
  crashes: number
  timeMs: number | null
}

/** Finishers first, fastest first; then everyone else by how far they got. */
export function rank(entries: Entry[]): Standing[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.timeMs !== null && b.timeMs !== null) return a.timeMs - b.timeMs
    if (a.timeMs !== null) return -1
    if (b.timeMs !== null) return 1
    return b.gates - a.gates || b.x - a.x
  })
  return sorted.map((e, i) => ({ id: e.id, place: i + 1, gates: e.gates, crashes: e.crashes, timeMs: e.timeMs }))
}

export function formatTime(ms: number): string {
  const s = ms / 1000
  const m = Math.floor(s / 60)
  const rest = (s - m * 60).toFixed(1).padStart(4, '0')
  return m > 0 ? `${m}:${rest}` : `${(s).toFixed(1)} s`
}
