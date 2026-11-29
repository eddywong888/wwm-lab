import type { Card as CardData, Rank } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { SUIT_COLOR, cardLabel } from '../suits.ts'
import SuitIcon from './SuitIcon.tsx'
import './Card.css'

function RankMark({ rank, small }: { rank: Rank; small?: boolean }) {
  const px = small ? 14 : 34
  if (rank === 'skip') {
    return (
      <svg width={px} height={px} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M6 18L18 6" />
        </g>
      </svg>
    )
  }
  if (rank === 'turn') {
    return (
      <svg width={px} height={px} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h14M14 4l4 4-4 4" />
          <path d="M20 16H6M10 12l-4 4 4 4" />
        </g>
      </svg>
    )
  }
  return <span>{rank === 'plus2' ? '+2' : rank}</span>
}

function Storm({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7 15.5a4 4 0 0 1-.6-7.95A5.6 5.6 0 0 1 17 6.6a4.5 4.5 0 0 1 .6 8.9z" fill="#c9d2ff" />
      <polygon points="12.8,9 8.6,16 11.6,16 10.4,22 15.6,14 12.6,14 14,9" fill="#fbbf24" />
    </svg>
  )
}

function WildGrid({ size }: { size: number }) {
  return (
    <span className="wildgrid" aria-hidden="true">
      {SUITS.map((s) => (
        <span key={s} style={{ color: SUIT_COLOR[s] }}>
          <SuitIcon suit={s} size={size} />
        </span>
      ))}
    </span>
  )
}

interface Props {
  card: { suit: CardData['suit']; rank: Rank }
  size?: 'hand' | 'pile'
  onClick?: () => void
  disabled?: boolean
  raised?: boolean
  dim?: boolean
}

export default function Card({ card, size = 'hand', onClick, disabled, raised, dim }: Props) {
  const label = cardLabel(card)
  const cls = [
    'card',
    `card--${size}`,
    card.suit ? `card--${card.suit}` : 'card--dark',
    raised ? 'is-raised' : '',
    dim ? 'is-dim' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const face =
    card.suit === null ? (
      <>
        <span className="card__center card__center--glyph">
          {card.rank === 'wild' ? <WildGrid size={size === 'pile' ? 30 : 22} /> : <Storm size={size === 'pile' ? 60 : 42} />}
        </span>
        <span className="card__tag">{card.rank}</span>
      </>
    ) : (
      <>
        <span className="card__corner">
          <span className="card__corner-rank">
            <RankMark rank={card.rank} small />
          </span>
          <SuitIcon suit={card.suit} size={size === 'pile' ? 18 : 14} />
        </span>
        <span className="card__center">
          <RankMark rank={card.rank} />
        </span>
      </>
    )
  if (onClick) {
    return (
      <button type="button" className={cls} aria-label={label} onClick={onClick} disabled={disabled}>
        {face}
      </button>
    )
  }
  return (
    <div className={cls} role="img" aria-label={label}>
      {face}
    </div>
  )
}
