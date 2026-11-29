import type { Suit } from '../game/types.ts'

/** Suit shape on a 24x24 grid, drawn in currentColor. Each suit has its own shape so colour is never the only signal. */
export function SuitGlyph({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'sun':
      return (
        <>
          <circle cx="12" cy="12" r="5" fill="currentColor" />
          <path
            d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )
    case 'moon':
      return <path d="M20.5 14.8A8.8 8.8 0 0 1 9.2 3.5a8.8 8.8 0 1 0 11.3 11.3z" fill="currentColor" />
    case 'star':
      return (
        <path
          d="M12 1.5c.7 6 4.5 9.800 10.500 10.500-6 .7-9.800 4.500-10.500 10.500-.7-6-4.500-9.800-10.500-10.500 6-.7 9.800-4.500 10.500-10.500z"
          fill="currentColor"
        />
      )
    case 'wave':
      return (
        <path
          d="M2.500 8q2.400-4 4.800 0t4.800 0t4.800 0t4.800 0M2.500 16q2.400-4 4.800 0t4.800 0t4.800 0t4.800 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )
  }
}

interface Props {
  suit: Suit
  size?: number
}

export default function SuitIcon({ suit, size = 20 }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <SuitGlyph suit={suit} />
    </svg>
  )
}
