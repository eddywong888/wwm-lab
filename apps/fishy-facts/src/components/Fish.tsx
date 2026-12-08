import { FISH } from './fishKinds.ts'
const INK = '#14323b'

interface Props {
  fish: number
  size?: number
  /** Drawn pale, for a player who is away. */
  faded?: boolean
  className?: string
}

/** One player's fish, drawn in code. Decorative: the player's name is always shown next to it. */
export default function Fish({ fish, size = 40, faded = false, className }: Props) {
  const f = FISH[((fish % FISH.length) + FISH.length) % FISH.length]
  const clip = `fishclip-${fish}`
  return (
    <svg
      className={className}
      width={size}
      height={size * 0.75}
      viewBox="0 0 64 48"
      aria-hidden="true"
      style={faded ? { opacity: 0.45 } : undefined}
    >
      <defs>
        <clipPath id={clip}>
          <ellipse cx="37" cy="24" rx="21" ry="14.5" />
        </clipPath>
      </defs>
      <path d="M17 24 3 11q5 13 0 26z" fill={f.mark} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M29 11q8-10 16 0z" fill={f.mark} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="37" cy="24" rx="21" ry="14.5" fill={f.fill} />
      <g clipPath={`url(#${clip})`} fill={f.mark} stroke="none">
        {f.pattern === 'stripes' && (
          <>
            <path d="M24 6q5 18 0 36h5q5-18 0-36z" />
            <path d="M34 6q5 18 0 36h5q5-18 0-36z" />
          </>
        )}
        {f.pattern === 'spots' && (
          <>
            <circle cx="24" cy="20" r="3.4" />
            <circle cx="31" cy="30" r="3" />
            <circle cx="36" cy="17" r="2.6" />
          </>
        )}
        {f.pattern === 'band' && <path d="M16 27h44v14H16z" />}
      </g>
      <ellipse cx="37" cy="24" rx="21" ry="14.5" fill="none" stroke={INK} strokeWidth="2.5" />
      <circle cx="47" cy="20" r="4.6" fill="#fff" stroke={INK} strokeWidth="2" />
      <circle cx="48.2" cy="20.4" r="1.9" fill={INK} />
      <path d="M52 29q-3 3-7 1" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
