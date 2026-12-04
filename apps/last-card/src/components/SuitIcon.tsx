import type { Suit } from '../game/types.ts'

/**
 * Suit shape on a 24x24 grid, drawn in currentColor. Each suit has its own shape so colour is never
 * the only signal. The shapes are solid and heavy so they still read at corner size on a phone.
 */
export function SuitGlyph({ suit }: { suit: Suit }) {
  switch (suit) {
    case 'sun':
      // A solid disc ringed by eight stubby rays, with clear gaps so it never closes up into a cog.
      return (
        <>
          <circle cx="12" cy="12" r="4.700" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="3.200" strokeLinecap="round">
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d="M12 2.600v1.500" transform={`rotate(${i * 45} 12 12)`} />
            ))}
          </g>
        </>
      )
    case 'moon':
      // A fat crescent: nearly a full disc with a shallow bite.
      return <path d="M21.600 14.600A10.500 10.500 0 0 1 9.400 2.400A9.800 9.800 0 1 0 21.600 14.600z" fill="currentColor" />
    case 'star':
      // A four-point star with a thick waist and rounded tips.
      return (
        <path
          d="M12 2Q14.800 9.200 22 12Q14.800 14.800 12 22Q9.200 14.800 2 12Q9.200 9.200 12 2z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.800"
          strokeLinejoin="round"
        />
      )
    case 'wave':
      // Two heavy rollers.
      return (
        <path
          d="M3 8q2.250-5 4.500 0t4.500 0t4.500 0t4.500 0M3 16.500q2.250-5 4.500 0t4.500 0t4.500 0t4.500 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.200"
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
