import type { Rank, Suit } from './game/types.ts'

/** The five cards that do something, with the one-line rule shown in the guide and the card list. */
export const SPECIALS: Array<{ suit: Suit | null; rank: Rank; name: string; text: string }> = [
  { suit: 'moon', rank: 'skip', name: 'Skip', text: 'The next player misses their turn.' },
  { suit: 'wave', rank: 'turn', name: 'Turn', text: 'Play order reverses. With two players, you go again.' },
  {
    suit: 'star',
    rank: 'plus2',
    name: 'Plus 2',
    text: 'The next player draws 2, unless they answer with their own Plus 2. Then the player after them faces 4, and so on.',
  },
  { suit: null, rank: 'wild', name: 'Wild', text: 'Play it on anything, then choose the suit.' },
  { suit: null, rank: 'storm', name: 'Storm', text: 'Play it on anything. Every other player draws 1, and you choose the suit.' },
]
