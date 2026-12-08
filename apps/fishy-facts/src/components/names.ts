import type { PlayerInfo, PlayerView } from '../game/types.ts'

/** "Mei", "Mei and Dad", "Mei, Dad and Zara". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** A player's name, or "You" for the person looking. `mid` is for the middle of a sentence: "you". */
export function nameOf(view: PlayerView, id: string, mid = false): string {
  if (id === view.youId) return mid ? 'you' : 'You'
  return view.players.find((p) => p.id === id)?.name ?? 'Someone'
}

export function byScore(players: PlayerInfo[]): PlayerInfo[] {
  return [...players].sort((a, b) => b.score - a.score || b.fooled - a.fooled || a.name.localeCompare(b.name))
}

/** Places with ties: players on the same score share a place. */
export function places(sorted: PlayerInfo[]): number[] {
  const out: number[] = []
  sorted.forEach((p, i) => out.push(i > 0 && sorted[i - 1].score === p.score ? out[i - 1] : i + 1))
  return out
}
