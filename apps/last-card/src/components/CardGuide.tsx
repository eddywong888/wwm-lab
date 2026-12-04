import { useEffect, useRef, useState } from 'react'
import type { NumberRank, Rank, Suit } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { SUIT_COLOR, SUIT_LABEL } from '../suits.ts'
import { SPECIALS } from '../specials.ts'
import Card, { CardBack } from './Card.tsx'
import SuitIcon from './SuitIcon.tsx'
import './CardGuide.css'

// ---------- A turn, shown: five beats on a tiny table ----------

type Spot = 'hand' | 'pile' | 'deck'
interface Pose {
  spot: Spot
  /** Position in the hand, and how many cards the hand holds, so the hand stays centred. */
  slot?: number
  of?: number
  lift?: boolean
  dim?: boolean
  hidden?: boolean
  z?: number
}

const STAGE_W = 280
const CARD_W = 58
const GAP = 8
const DECK_X = 62
const PILE_X = 160
const TOP_Y = 8
const HAND_Y = 132

function place(p: Pose): { x: number; y: number } {
  if (p.spot === 'deck') return { x: DECK_X, y: TOP_Y }
  if (p.spot === 'pile') return { x: PILE_X, y: TOP_Y }
  const n = p.of ?? 1
  const start = (STAGE_W - (n * CARD_W + (n - 1) * GAP)) / 2
  return { x: start + (p.slot ?? 0) * (CARD_W + GAP), y: HAND_Y - (p.lift ? 14 : 0) }
}

const DEMO_CARDS: Array<{ id: string; suit: Suit; rank: Rank }> = [
  { id: 'sun5', suit: 'sun', rank: 5 },
  { id: 'sun2', suit: 'sun', rank: 2 },
  { id: 'wave5', suit: 'wave', rank: 5 },
  { id: 'moon7', suit: 'moon', rank: 7 },
  { id: 'star2', suit: 'star', rank: 2 },
]

interface Beat {
  text: string
  /** Where the finger taps before the cards move, if anywhere. */
  tap?: Pose
  poses: Record<string, Pose>
}

const BEATS: Beat[] = [
  {
    text: 'The top card is Sun 5. Sun 2 fits by suit and Wave 5 fits by number, so they lift.',
    poses: {
      sun5: { spot: 'pile', z: 0 },
      sun2: { spot: 'hand', slot: 0, of: 3, lift: true },
      wave5: { spot: 'hand', slot: 1, of: 3, lift: true },
      moon7: { spot: 'hand', slot: 2, of: 3, dim: true },
      star2: { spot: 'deck', hidden: true },
    },
  },
  {
    text: 'Tap a lifted card to play it. Sun 2 is now the top card.',
    tap: { spot: 'hand', slot: 0, of: 3, lift: true },
    poses: {
      sun5: { spot: 'pile', z: 0 },
      sun2: { spot: 'pile', z: 1 },
      wave5: { spot: 'hand', slot: 0, of: 2 },
      moon7: { spot: 'hand', slot: 1, of: 2 },
      star2: { spot: 'deck', hidden: true },
    },
  },
  {
    text: 'Next turn nothing fits: you hold no Sun and no 2.',
    poses: {
      sun5: { spot: 'pile', z: 0 },
      sun2: { spot: 'pile', z: 1 },
      wave5: { spot: 'hand', slot: 0, of: 2, dim: true },
      moon7: { spot: 'hand', slot: 1, of: 2, dim: true },
      star2: { spot: 'deck', hidden: true },
    },
  },
  {
    text: 'So tap the draw pile to take a card. You draw Star 2.',
    tap: { spot: 'deck' },
    poses: {
      sun5: { spot: 'pile', z: 0 },
      sun2: { spot: 'pile', z: 1 },
      wave5: { spot: 'hand', slot: 0, of: 3, dim: true },
      moon7: { spot: 'hand', slot: 1, of: 3, dim: true },
      star2: { spot: 'hand', slot: 2, of: 3, lift: true },
    },
  },
  {
    text: 'Star 2 fits by number, so you may play it straight away. Otherwise you pass.',
    tap: { spot: 'hand', slot: 2, of: 3, lift: true },
    poses: {
      sun5: { spot: 'pile', z: 0 },
      sun2: { spot: 'pile', z: 1 },
      wave5: { spot: 'hand', slot: 0, of: 2 },
      moon7: { spot: 'hand', slot: 1, of: 2 },
      star2: { spot: 'pile', z: 2 },
    },
  },
]
const BEAT_MS = 3200

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function TurnDemo() {
  const [step, setStep] = useState(0)
  // People who ask for less motion get a still picture and step through it themselves.
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [inView, setInView] = useState(false)
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = stage.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!playing || !inView) return
    const t = setInterval(() => setStep((s) => (s + 1) % BEATS.length), BEAT_MS)
    return () => clearInterval(t)
  }, [playing, inView])

  const beat = BEATS[step]
  const tap = beat.tap ? place(beat.tap) : null

  return (
    <figure className="demo">
      <div className="demo__stage" ref={stage} data-step={step} aria-hidden="true">
        <div className={`demo__deck${step === 2 ? ' is-nudge' : ''}`} style={{ left: DECK_X, top: TOP_Y }}>
          <CardBack />
        </div>
        {DEMO_CARDS.map((c) => {
          const pose = beat.poses[c.id]
          const { x, y } = place(pose)
          return (
            <div
              key={c.id}
              className={`demo__card${pose.dim ? ' is-dim' : ''}${pose.hidden ? ' is-hidden' : ''}`}
              style={{ translate: `${x}px ${y}px`, zIndex: pose.spot === 'pile' ? (pose.z ?? 0) : 5 }}
            >
              <Card card={c} size="mini" />
            </div>
          )
        })}
        {tap && <span key={step} className="demo__tap" style={{ left: tap.x + CARD_W / 2, top: tap.y + 42 }} />}
        <span className="demo__label" style={{ left: DECK_X }}>
          Draw pile
        </span>
        <span className="demo__label" style={{ left: PILE_X }}>
          Top card
        </span>
        <span className="demo__label demo__label--hand">Your hand</span>
      </div>
      <figcaption className="demo__text">{beat.text}</figcaption>
      <div className="demo__ctl">
        <button type="button" className="btn demo__btn" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <div className="demo__dots" role="group" aria-label="Steps">
          {BEATS.map((_, i) => (
            <button
              key={i}
              type="button"
              className={i === step ? 'is-on' : ''}
              aria-label={`Step ${i + 1} of ${BEATS.length}`}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => {
                setPlaying(false)
                setStep(i)
              }}
            />
          ))}
        </div>
      </div>
    </figure>
  )
}

// ---------- Every card in the deck ----------

const NUMBERS: NumberRank[] = [1, 2, 3, 4, 5, 6, 7, 8]
const ACTIONS: Rank[] = ['skip', 'turn', 'plus2']

export default function CardGuide() {
  return (
    <section className="guide" aria-labelledby="guide-title">
      <h2 id="guide-title">Learn the cards</h2>
      <p className="guide__lead">
        Match the top card by suit or by number. Watch one turn, then look through the deck.
      </p>

      <TurnDemo />

      <h3>The four suits</h3>
      <p className="guide__note">
        Each suit has its own colour and symbol, numbers 1 to 8, and three action cards. The deck holds two of every
        card below.
      </p>
      {SUITS.map((suit) => (
        <div key={suit} className="guide__suit">
          <p className="guide__suitname" style={{ color: SUIT_COLOR[suit] }}>
            <SuitIcon suit={suit} size={20} />
            {SUIT_LABEL[suit]}
          </p>
          <div className="guide__row">
            {[...NUMBERS, ...ACTIONS].map((rank) => (
              <Card key={rank} card={{ suit, rank }} size="mini" />
            ))}
          </div>
        </div>
      ))}

      <h3>Cards with no suit</h3>
      <p className="guide__note">These fit on anything. There are 4 Wild and 2 Storm in the deck.</p>
      <div className="guide__row">
        <Card card={{ suit: null, rank: 'wild' }} size="mini" />
        <Card card={{ suit: null, rank: 'storm' }} size="mini" />
      </div>

      <h3>What the action cards do</h3>
      <ul className="guide__actions">
        {SPECIALS.map((s) => (
          <li key={s.name}>
            <Card card={{ suit: s.suit, rank: s.rank }} size="mini" />
            <p>
              <strong>{s.name}</strong>
              {s.text}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
