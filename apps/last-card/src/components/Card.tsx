import type { Card as CardData, Rank, Suit } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { INK, NIGHT, PAPER, SUIT_COLOR, SUIT_DEEP, cardLabel } from '../suits.ts'
import { SuitGlyph } from './SuitIcon.tsx'
import './Card.css'

/* Every card is one SVG drawn on a 100 x 144 grid, so it scales cleanly to any size. */

const DISPLAY = { fontFamily: 'var(--display)' } as const

/** Large tonal illustration of the suit, sitting behind the rank. */
function Motif({ suit }: { suit: Suit }) {
  const fill = SUIT_DEEP[suit]
  switch (suit) {
    case 'sun':
      return (
        <g fill={fill}>
          <circle cx="50" cy="74" r="19" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M50 40l4.500 11h-9z" transform={`rotate(${i * 30} 50 74)`} />
          ))}
        </g>
      )
    case 'moon':
      return (
        <g fill={fill}>
          <path d="M51.100 48.200A26 26 0 1 0 72.200 83.400A21 21 0 1 1 51.100 48.200Z" />
          <circle cx="74" cy="50" r="2.200" />
          <circle cx="82" cy="66" r="1.500" />
          <circle cx="22" cy="104" r="1.800" />
        </g>
      )
    case 'star':
      return (
        <g fill={fill}>
          <path d="M50 42C52 63 61 72 82 74C61 76 52 85 50 106C48 85 39 76 18 74C39 72 48 63 50 42Z" />
          <path d="M23 40c.6 5 2.400 6.800 7.400 7.400-5 .6-6.800 2.400-7.400 7.400-.6-5-2.400-6.800-7.400-7.400 5-.6 6.800-2.400 7.400-7.400z" />
          <path d="M79 96c.5 4 2 5.500 6 6-4 .5-5.500 2-6 6-.5-4-2-5.500-6-6 4-.5 5.500-2 6-6z" />
        </g>
      )
    case 'wave':
      return (
        <g fill="none" stroke={fill} strokeWidth="7" strokeLinecap="round">
          <path d="M14 60q9-12 18 0t18 0t18 0t18 0" />
          <path d="M14 76q9-12 18 0t18 0t18 0t18 0" />
          <path d="M14 92q9-12 18 0t18 0t18 0t18 0" />
        </g>
      )
  }
}

const SKIP = 'M35.900 88.100L64.100 59.900'
const TURN = 'M26 62h44M60 50l12 12-12 12M74 88H30M40 76L28 88l12 12'

/** Rank in the middle of a suited card: ink with a paper outline so it reads on any artwork. */
function Center({ rank }: { rank: Rank }) {
  if (rank === 'skip') {
    return (
      <g fill="none" strokeLinecap="round">
        <g stroke={PAPER} strokeWidth="14">
          <circle cx="50" cy="74" r="20" />
          <path d={SKIP} />
        </g>
        <g stroke={INK} strokeWidth="7.500">
          <circle cx="50" cy="74" r="20" />
          <path d={SKIP} />
        </g>
      </g>
    )
  }
  if (rank === 'turn') {
    return (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={TURN} stroke={PAPER} strokeWidth="14" />
        <path d={TURN} stroke={INK} strokeWidth="7.500" />
      </g>
    )
  }
  const text = rank === 'plus2' ? '+2' : String(rank)
  return (
    <text
      x="50"
      y={rank === 'plus2' ? 92 : 97}
      textAnchor="middle"
      fontSize={rank === 'plus2' ? 50 : 66}
      fontWeight="800"
      fill={INK}
      stroke={PAPER}
      strokeWidth="6"
      strokeLinejoin="round"
      paintOrder="stroke"
      style={DISPLAY}
    >
      {text}
    </text>
  )
}

/** Small index in the corner: rank above suit shape. Drawn twice (second copy rotated) like a real playing card. */
function Corner({ suit, rank }: { suit: Suit; rank: Rank }) {
  return (
    <g fill={INK} color={INK}>
      {rank === 'skip' ? (
        <g fill="none" stroke={INK} strokeWidth="2.400" strokeLinecap="round">
          <circle cx="16" cy="18" r="5.500" />
          <path d="M12.100 21.900l7.800-7.800" />
        </g>
      ) : rank === 'turn' ? (
        <path
          d="M10 15.500h11M18 12.500l3 3-3 3M22 21.500H11M14 18.500l-3 3 3 3"
          fill="none"
          stroke={INK}
          strokeWidth="2.200"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <text x="16" y="25" textAnchor="middle" fontSize={rank === 'plus2' ? 15 : 19} fontWeight="800" style={DISPLAY}>
          {rank === 'plus2' ? '+2' : rank}
        </text>
      )}
      <g transform="translate(7.600 28.500) scale(0.700)">
        <SuitGlyph suit={suit} />
      </g>
    </g>
  )
}

function SuitedFace({ suit, rank }: { suit: Suit; rank: Rank }) {
  return (
    <>
      <rect x="5" y="5" width="90" height="134" rx="8" fill={SUIT_COLOR[suit]} />
      <Motif suit={suit} />
      <Center rank={rank} />
      <Corner suit={suit} rank={rank} />
      <g transform="rotate(180 50 72)">
        <Corner suit={suit} rank={rank} />
      </g>
    </>
  )
}

function WildFace() {
  return (
    <>
      <rect x="5" y="5" width="90" height="134" rx="8" fill={NIGHT} />
      <circle cx="50" cy="66" r="31" fill="none" stroke={PAPER} strokeWidth="1.500" strokeDasharray="1 5" strokeLinecap="round" />
      {SUITS.map((s, i) => (
        <path key={s} d="M50 66V41A25 25 0 0 1 75 66Z" fill={SUIT_COLOR[s]} transform={`rotate(${i * 90} 50 66)`} />
      ))}
      <circle cx="50" cy="66" r="6" fill={PAPER} />
      <text x="50" y="124" textAnchor="middle" fontSize="19" fontWeight="700" fontStyle="italic" fill={PAPER} style={DISPLAY}>
        Wild
      </text>
    </>
  )
}

function StormFace() {
  return (
    <>
      <rect x="5" y="5" width="90" height="134" rx="8" fill={NIGHT} />
      <g stroke={SUIT_COLOR.moon} strokeWidth="2.500" strokeLinecap="round">
        <path d="M27 84l-4 9M40 88l-4 9M70 86l-4 9" />
      </g>
      <path d="M29 76a13 13 0 0 1-1.700-25.900A18.500 18.500 0 0 1 63 45.500a15 15 0 0 1 8 30.500z" fill={PAPER} />
      <path d="M55 58L41 82h10l-4 20 17-27H54l5-17z" fill={SUIT_COLOR.sun} stroke={NIGHT} strokeWidth="2" strokeLinejoin="round" />
      <text x="50" y="126" textAnchor="middle" fontSize="19" fontWeight="700" fontStyle="italic" fill={PAPER} style={DISPLAY}>
        Storm
      </text>
    </>
  )
}

/** Card back: a small star chart. */
export function CardBack() {
  return (
    <svg className="card__art" viewBox="0 0 100 144" aria-hidden="true" focusable="false">
      <rect width="100" height="144" rx="11" fill={PAPER} />
      <rect x="5" y="5" width="90" height="134" rx="8" fill={NIGHT} />
      <rect x="10" y="10" width="80" height="124" rx="5" fill="none" stroke={PAPER} strokeOpacity=".35" strokeWidth="1" />
      <path d="M24 38L42 52 60 44 76 62M42 52L38 82 62 98 74 120M38 82L24 104" fill="none" stroke={PAPER} strokeOpacity=".45" strokeWidth="1" />
      <g fill={PAPER}>
        {[
          [24, 38, 2],
          [42, 52, 2.600],
          [60, 44, 1.800],
          [76, 62, 2.200],
          [38, 82, 2.200],
          [62, 98, 2.800],
          [74, 120, 1.800],
          [24, 104, 2],
        ].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <path d="M62 62c.9 7 3.600 9.700 10.600 10.600-7 .9-9.700 3.600-10.600 10.600-.9-7-3.600-9.700-10.600-10.600 7-.9 9.700-3.600 10.600-10.600z" fill={SUIT_COLOR.sun} />
    </svg>
  )
}

export function CardArt({ card }: { card: { suit: CardData['suit']; rank: Rank } }) {
  return (
    <svg className="card__art" viewBox="0 0 100 144" aria-hidden="true" focusable="false">
      <rect width="100" height="144" rx="11" fill={PAPER} />
      {card.suit ? <SuitedFace suit={card.suit} rank={card.rank} /> : card.rank === 'wild' ? <WildFace /> : <StormFace />}
    </svg>
  )
}

interface Props {
  card: { suit: CardData['suit']; rank: Rank }
  size?: 'hand' | 'pile' | 'mini'
  onClick?: () => void
  disabled?: boolean
  raised?: boolean
  dim?: boolean
  /** The card's id, so the table can find this element when a card flies to or from it. */
  cid?: string
  style?: React.CSSProperties
}

export default function Card({ card, size = 'hand', onClick, disabled, raised, dim, cid, style }: Props) {
  const label = cardLabel(card)
  const cls = ['card', `card--${size}`, raised ? 'is-raised' : '', dim ? 'is-dim' : ''].filter(Boolean).join(' ')
  if (onClick) {
    return (
      <button type="button" className={cls} aria-label={label} onClick={onClick} disabled={disabled} data-cid={cid} style={style}>
        <CardArt card={card} />
      </button>
    )
  }
  return (
    <div className={cls} role="img" aria-label={label} data-cid={cid} style={style}>
      <CardArt card={card} />
    </div>
  )
}
