import type { Suit } from '../game/types.ts'

interface Props {
  suit: Suit
  size?: number
}

/** Decorative inline icons; each suit has a distinct shape so colour is never the only signal. */
export default function SuitIcon({ suit, size = 20 }: Props) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false } as const
  switch (suit) {
    case 'sun':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="5" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1" />
          </g>
        </svg>
      )
    case 'moon':
      return (
        <svg {...common}>
          <path d="M20.5 14.8A8.8 8.8 0 0 1 9.2 3.5a8.8 8.8 0 1 0 11.3 11.3z" fill="currentColor" />
        </svg>
      )
    case 'star':
      return (
        <svg {...common}>
          <polygon
            points="12,2.2 14.9,8.7 21.8,9.4 16.6,14.1 18.1,21 12,17.4 5.9,21 7.4,14.1 2.2,9.4 9.1,8.7"
            fill="currentColor"
          />
        </svg>
      )
    case 'wave':
      return (
        <svg {...common}>
          <g fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
            <path d="M2.5 8q2.4-4 4.8 0t4.8 0t4.8 0t4.8 0" />
            <path d="M2.5 16q2.4-4 4.8 0t4.8 0t4.8 0t4.8 0" />
          </g>
        </svg>
      )
  }
}
