import type { Card, NumberRank, Suit } from './types.ts'
import { SUITS } from './types.ts'

export function buildDeck(): Card[] {
  const cards: Card[] = []
  for (const suit of SUITS) {
    const add = (rank: Card['rank'], copy: number) => {
      cards.push({ id: `${suit}-${rank}-${copy}`, suit, rank })
    }
    for (let n = 1; n <= 8; n++) {
      add(n as NumberRank, 0)
      add(n as NumberRank, 1)
    }
    for (const r of ['skip', 'turn', 'plus2'] as const) {
      add(r, 0)
      add(r, 1)
    }
  }
  for (let i = 0; i < 4; i++) cards.push({ id: `wild-${i}`, suit: null, rank: 'wild' })
  for (let i = 0; i < 2; i++) cards.push({ id: `storm-${i}`, suit: null, rank: 'storm' })
  return cards
}

/** Fisher-Yates; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

export function isSuit(x: unknown): x is Suit {
  return typeof x === 'string' && (SUITS as readonly string[]).includes(x)
}

export function isNumberRank(r: Card['rank']): r is NumberRank {
  return typeof r === 'number'
}
