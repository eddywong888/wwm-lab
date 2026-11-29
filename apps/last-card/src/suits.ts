import type { Card, Rank, Suit } from './game/types.ts'

export const SUIT_LABEL: Record<Suit, string> = {
  sun: 'Sun',
  moon: 'Moon',
  star: 'Star',
  wave: 'Wave',
}

/** Card field colour per suit, plus a deeper tone of the same hue for the artwork. */
export const SUIT_COLOR: Record<Suit, string> = {
  sun: '#f6b73c',
  moon: '#98a3ff',
  star: '#f47fb3',
  wave: '#3dd0bb',
}

export const SUIT_DEEP: Record<Suit, string> = {
  sun: '#dc8f17',
  moon: '#6c77e6',
  star: '#da4f90',
  wave: '#17a392',
}

export const PAPER = '#fbf3e0'
export const INK = '#15143a'
export const NIGHT = '#1b1a4a'

const RANK_LABEL: Partial<Record<Rank, string>> = { skip: 'Skip', turn: 'Turn', plus2: 'Plus 2' }

export function cardLabel(c: { suit: Card['suit']; rank: Rank }): string {
  if (c.suit === null) return c.rank === 'wild' ? 'Wild' : 'Storm'
  return `${SUIT_LABEL[c.suit]} ${RANK_LABEL[c.rank] ?? c.rank}`
}
