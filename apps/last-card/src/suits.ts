import type { Card, Rank, Suit } from './game/types.ts'

export const SUIT_LABEL: Record<Suit, string> = {
  sun: 'Sun',
  moon: 'Moon',
  star: 'Star',
  wave: 'Wave',
}

export const SUIT_COLOR: Record<Suit, string> = {
  sun: '#fbbf24',
  moon: '#9aa8ff',
  star: '#f472b6',
  wave: '#2dd4bf',
}

export const NAVY = '#0b1026'

export function cardLabel(c: { suit: Card['suit']; rank: Rank }): string {
  if (c.suit === null) return c.rank === 'wild' ? 'Wild' : 'Storm'
  return `${SUIT_LABEL[c.suit]} ${c.rank}`
}
