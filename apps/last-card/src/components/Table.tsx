import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Action, Card as CardData, PlayerView, Rank, Suit, ViewCard } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { buildDeck } from '../game/deck.ts'
import { SUIT_COLOR, SUIT_LABEL } from '../suits.ts'
import { isMuted, setMuted, sfx, unlockAudio } from '../sound.ts'
import type { Sfx } from '../sound.ts'
import { hush, speak } from '../voice.ts'
import type { Say } from '../voice.ts'
import Card, { CardBack } from './Card.tsx'
import SuitIcon from './SuitIcon.tsx'
import HowTo from './HowTo.tsx'
import Flights from './Flights.tsx'
import Avatar from './Avatar.tsx'
import { FlightStore, TILT_X, centre, motionOk } from '../flights.ts'
import type { NewFlight, Pose } from '../flights.ts'
import { IconFlow, IconHelp, IconLeave, IconLift, IconSmile, IconSound } from './Icons.tsx'
import { HAND_SORTS, getHandSort, getHideLift, setHandSort, setHideLift } from '../prefs.ts'
import type { HandSort } from '../prefs.ts'
import { recordRound } from '../stats.ts'
import { useWakeLock } from '../useWakeLock.ts'
import { REACTIONS } from '../net/reactions.ts'
import type { Reaction } from '../net/reactions.ts'
import './Table.css'

interface Props {
  view: PlayerView
  reactions: Reaction[]
  /** When the turn timer runs out on this device's clock, or null when no timer is running. */
  turnEndsAt: number | null
  onReact: (emoji: string) => void
  onAction: (a: Action) => void
  onLeave: () => void
}

/** A short stamp over the piles when an action card lands. */
interface Fx {
  kind: 'skip' | 'turn' | 'plus2' | 'storm' | 'wild'
  key: string
  text: string
  /** The player who loses their turn to it, if any. */
  skippedId: string | null
}

/**
 * The lines added to the log since `prev`. The view carries only the last few lines, so the old ones may
 * have scrolled off: the new lines are whatever follows the longest stretch the two still share.
 */
function newLines(prev: string[], cur: string[]): string[] {
  for (let n = Math.max(0, cur.length - prev.length); n <= cur.length; n++) {
    const kept = cur.length - n
    if (cur.slice(0, kept).every((l, i) => l === prev[prev.length - kept + i])) return cur.slice(kept)
  }
  return cur
}

const CARD_SOUND: Partial<Record<Rank, Sfx>> = { skip: 'skip', turn: 'reverse', plus2: 'plus', storm: 'storm', wild: 'wild' }

/** The current time, refreshed a few times a second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [active])
  return now
}

const RANK_ORDER: Record<string, number> = { skip: 9, turn: 10, plus2: 11, wild: 12, storm: 13 }
const rankOrder = (c: CardData): number => (typeof c.rank === 'number' ? c.rank : RANK_ORDER[c.rank])
/** Suitless cards go last. */
const suitOrder = (c: CardData): number => (c.suit === null ? SUITS.length : SUITS.indexOf(c.suit))

/** The hand in the order this player likes to hold it. Never changes what the host sees. */
function sortHand(hand: ViewCard[], sort: HandSort, drawnId: string | null): ViewCard[] {
  if (sort === 'off') return hand
  // The card you just drew stays at the end until your turn is over, so you can find it.
  const by = (c: ViewCard) =>
    (c.id === drawnId ? 1e6 : 0) + (sort === 'suit' ? suitOrder(c) * 100 + rankOrder(c) : rankOrder(c) * 100 + suitOrder(c))
  return [...hand].sort((a, b) => by(a) - by(b))
}

/** "id:count,id:count" back into a lookup. */
function parseCounts(key: string): Record<string, number> {
  const by: Record<string, number> = {}
  for (const part of key.split(',')) {
    const i = part.lastIndexOf(':')
    if (i > 0) by[part.slice(0, i)] = Number(part.slice(i + 1))
  }
  return by
}

/** Every card in the game. What is not in the draw pile or a hand is on the discard pile. */
const DECK_SIZE = buildDeck().length
/** How thick one slab of a pile is, in px. The stylesheet uses the same number. */
const SLAB = 1.6

/** The most card backs shown in an opponent's fan; bigger hands look the same. */
const FAN_MAX = 9

const SORT_LABEL: Record<HandSort, string> = { off: 'off', suit: 'suit', number: 'number' }

/** A bold notice over the piles when someone is down to one card. */
interface LastFx {
  key: number
  name: string
  text: string
  /** An action card's stamp lands at the same moment, so this one sits lower. */
  low: boolean
}

interface PileCard {
  card: CardData
  /** Whether you played it (it flies up from your hand) or someone else did (it drops from the seats). */
  mine: boolean
}

/** Stable small tilt per card so the discard pile looks hand-stacked. */
function tilt(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return (Math.abs(h) % 17) - 8
}

export default function Table({ view, reactions, turnEndsAt, onReact, onAction, onLeave }: Props) {
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [reacting, setReacting] = useState(false)
  const [help, setHelp] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  // With the hint off you can tap a card that does not fit; this remembers that you just did.
  const [missed, setMissed] = useState(false)
  // The room decides whether the lift is allowed; each player can still switch it off for themselves.
  const [hideLift, setHideLiftState] = useState(getHideLift)
  const hints = view.rules.hints && !hideLift
  const [sort, setSortState] = useState(getHandSort)
  const hand = sortHand(view.hand, sort, view.drawnCardId)
  useWakeLock(view.phase === 'playing')

  const meIdx = view.players.findIndex((p) => p.id === view.youId)
  const n = view.players.length
  const others = Array.from({ length: Math.max(0, n - 1) }, (_, i) => view.players[(meIdx + 1 + i) % n])
  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId)
  const myTurn = view.turnPlayerId === view.youId && view.phase === 'playing'
  const top = view.topDiscard
  const topId = top?.id ?? null

  // Remember the last few discards so the pile shows what was played, and who played the top card.
  const [pile, setPile] = useState<PileCard[]>(top ? [{ card: top, mine: false }] : [])
  const [seen, setSeen] = useState({ topId, round: view.round, turnId: view.turnPlayerId, phase: view.phase })
  const [fx, setFx] = useState<Fx | null>(null)
  if (seen.topId !== topId || seen.round !== view.round || seen.turnId !== view.turnPlayerId || seen.phase !== view.phase) {
    // A new game starts at round 1 again, so leaving the round-over screen marks a new round too.
    if (seen.round !== view.round || (seen.phase === 'roundOver' && view.phase === 'playing')) {
      setPile(top ? [{ card: top, mine: false }] : [])
    } else if (seen.topId !== topId && top) {
      const mine = seen.turnId === view.youId
      setPile((p) => [...p.filter((x) => x.card.id !== top.id), { card: top, mine }].slice(-3))
      // An action card just landed: stamp it over the piles.
      const turnIdx = view.players.findIndex((p) => p.id === view.turnPlayerId)
      const before = turnIdx < 0 ? null : (view.players[(((turnIdx - view.direction) % n) + n) % n]?.id ?? null)
      if (top.rank === 'skip') setFx({ kind: 'skip', key: top.id, text: 'Skip!', skippedId: before })
      else if (top.rank === 'turn') setFx({ kind: 'turn', key: top.id, text: 'Reverse!', skippedId: n === 2 ? before : null })
      else if (top.rank === 'plus2') setFx({ kind: 'plus2', key: top.id, text: `+${Math.max(2, view.pendingDraw)}`, skippedId: null })
      else if (top.rank === 'storm') setFx({ kind: 'storm', key: top.id, text: 'Storm!', skippedId: null })
      else if (top.rank === 'wild') setFx({ kind: 'wild', key: top.id, text: 'Wild!', skippedId: null })
      else setFx(null)
    }
    setSeen({ topId, round: view.round, turnId: view.turnPlayerId, phase: view.phase })
    setMissed(false)
  }

  // When someone's hand grows, show by how much over their seat.
  const handKey = view.players.map((p) => `${p.id}:${p.cardCount}`).join(',')
  const countKey = `${view.round}|${view.phase}|${handKey}`
  const [counts, setCounts] = useState(() => ({ key: countKey, round: view.round, phase: view.phase, by: parseCounts(handKey) }))
  const [gains, setGains] = useState({ key: 0, by: {} as Record<string, number> })
  const [lastFx, setLastFx] = useState<LastFx | null>(null)
  if (counts.key !== countKey) {
    const by: Record<string, number> = {}
    for (const p of view.players) by[p.id] = p.cardCount
    if (counts.round === view.round && counts.phase === 'playing' && view.phase === 'playing') {
      const up: Record<string, number> = {}
      for (const p of view.players) {
        const d = p.cardCount - (counts.by[p.id] ?? p.cardCount)
        if (d > 0 && p.id !== view.youId) up[p.id] = d
      }
      if (Object.keys(up).length > 0) setGains({ key: gains.key + 1, by: up })
      // Someone just went down to one card: say so over the piles.
      const one = view.players.find((p) => p.cardCount === 1 && (counts.by[p.id] ?? 1) > 1)
      if (one) {
        const me = one.id === view.youId
        const called = me ? !view.canCall : view.catchId !== one.id
        // If you forgot to call, the status line already tells you; no need to announce it to yourself.
        const low = top !== null && typeof top.rank !== 'number'
        if (called) setLastFx({ key: (lastFx?.key ?? 0) + 1, name: me ? 'You' : one.name, text: 'Last card!', low })
        else if (!me) setLastFx({ key: (lastFx?.key ?? 0) + 1, name: one.name, text: '1 card left!', low })
      }
    } else if (lastFx) {
      setLastFx(null)
    }
    setCounts({ key: countKey, round: view.round, phase: view.phase, by })
  }
  useEffect(() => {
    if (!fx) return
    const id = setTimeout(() => setFx((f) => (f === fx ? null : f)), 1100)
    return () => clearTimeout(id)
  }, [fx])
  useEffect(() => {
    if (!lastFx) return
    const id = setTimeout(() => setLastFx((f) => (f === lastFx ? null : f)), 2200)
    return () => clearTimeout(id)
  }, [lastFx])
  useEffect(() => {
    if (Object.keys(gains.by).length === 0) return
    const id = setTimeout(() => setGains((g) => (g.key === gains.key ? { key: g.key, by: {} } : g)), 1400)
    return () => clearTimeout(id)
  }, [gains])

  // The turn timer. The host decides when time is up; this only shows it running down.
  const timed = view.phase === 'playing' && view.turnTimer !== null && turnEndsAt !== null
  const now = useNow(timed)
  const timerTotal = view.turnTimer?.total ?? 1
  const timerLeft = timed ? Math.max(0, Math.min(timerTotal, (turnEndsAt ?? 0) - now)) : 0
  const timerFrac = timerLeft / timerTotal
  const timerSecs = Math.ceil(timerLeft / 1000)
  const timerUrgent = timed && timerSecs <= 5
  useEffect(() => {
    if (timed && myTurn && timerSecs > 0 && timerSecs <= 5) sfx('tick')
  }, [timed, myTurn, timerSecs])

  const lastLog = view.log.length ? view.log[view.log.length - 1] : ''

  // The draw pile is a real stack: it gets lower as it runs down.
  const deckLayers = Math.max(1, Math.min(10, Math.ceil(view.deckCount / 6)))
  // The discard pile grows the same way. Its top three cards are drawn as cards; the rest is the stack under them.
  const discardCount = Math.max(0, DECK_SIZE - view.deckCount - view.players.reduce((sum, p) => sum + p.cardCount, 0))
  const discardLayers = Math.max(0, Math.min(10, Math.ceil((discardCount - 3) / 6)))

  // Cards in the air: dealt out, drawn, and played onto the pile. The real cards wait hidden until theirs lands.
  const rootRef = useRef<HTMLDivElement>(null)
  const deckRef = useRef<HTMLButtonElement>(null)
  const discardRef = useRef<HTMLDivElement>(null)
  const [flightStore] = useState(() => new FlightStore())
  /** Where the card you just tapped was sitting, so it can fly from there. */
  const playFrom = useRef<{ id: string; pose: Pose } | null>(null)
  const flown = useRef<{ round: number; phase: string; topId: string | null; hand: string; counts: string; turnId: string | null; deck: number } | null>(null)
  const handIds = view.hand.map((c) => c.id).join(',')
  const freshRound = /^Round \d+ begins/.test(lastLog)
  useLayoutEffect(() => {
    const prev = flown.current
    if (prev && prev.deck === view.deckCount && prev.round === view.round && prev.phase === view.phase && prev.topId === topId && prev.hand === handIds && prev.counts === handKey && prev.turnId === view.turnPlayerId) return
    flown.current = { round: view.round, phase: view.phase, deck: view.deckCount, topId, hand: handIds, counts: handKey, turnId: view.turnPlayerId }
    const root = rootRef.current
    const deck = deckRef.current
    const discard = discardRef.current
    if (!root || !deck || !discard || !motionOk()) return
    const w = discard.offsetWidth
    if (w === 0) return

    const at = (el: Element, rx: number, back: boolean, scale?: number): Pose => {
      const c = centre(el, root)
      return { x: c.x, y: c.y, scale: scale ?? c.w / w, rx, rz: 0, back, alpha: 1 }
    }
    // The piles lie on the leaning felt, so their outline on screen is not their real size. The felt turns
    // about its own middle, where the piles sit, so their true centre is where it would be on a flat felt.
    const stage = root.querySelector('.stage')
    const felt = root.querySelector<HTMLElement>('.felt')
    if (!stage || !felt) return
    const onFelt = (el: HTMLElement, back: boolean, height: number): Pose => {
      const c = centre(stage, root)
      const up = height * Math.sin((TILT_X * Math.PI) / 180)
      // offsetLeft is measured from the nearest positioned or 3D parent, which need not be the felt.
      let left = 0
      for (let e: HTMLElement | null = el; e && e !== felt; e = e.offsetParent as HTMLElement | null) left += e.offsetLeft
      return { x: c.x + left + el.offsetWidth / 2 - felt.offsetWidth / 2, y: c.y - up, scale: 1, rx: TILT_X, rz: 0, back, alpha: 1 }
    }
    const deckPose = onFelt(deck, true, deckLayers * SLAB)
    const pilePose = (id: string): Pose => ({ ...onFelt(discard, false, discardLayers * SLAB + 4), rz: tilt(id) / 2 })
    const seatPose = (id: string): Pose | null => {
      const el = root.querySelector(`[data-seat="${CSS.escape(id)}"] .seat__avatar`)
      return el ? { ...at(el, 0, true, 0.4), alpha: 0 } : null
    }
    const handCard = (id: string) => root.querySelector<HTMLElement>(`.hand [data-cid="${CSS.escape(id)}"]`)
    const handPose = (el: HTMLElement): Pose => ({ ...at(el, 0, false, el.offsetWidth / w), rz: parseFloat(el.style.getPropertyValue('--rot')) || 0 })
    const pileTop = discard.lastElementChild as HTMLElement | null
    const out: NewFlight[] = []

    if (!prev || prev.round !== view.round || (prev.phase === 'roundOver' && view.phase === 'playing')) {
      // A new round: deal round the table, then turn the first card over.
      if (view.phase !== 'playing' || !freshRound) return
      // The whole deal is over before the first player can move, however many cards there are.
      const dealt = hand.length + others.length * Math.min(3, hand.length)
      const step = Math.min(55, 600 / Math.max(dealt, 1))
      let t = 0
      for (let pass = 0; pass < hand.length; pass++) {
        for (const p of others) {
          const to = pass < 3 ? seatPose(p.id) : null
          if (!to) continue
          out.push({ card: null, from: deckPose, to, w, delay: t, duration: 340, lift: 24, hide: null })
          t += step
        }
        const el = handCard(hand[pass].id)
        if (!el) continue
        out.push({ card: hand[pass], from: deckPose, to: handPose(el), w, delay: t, duration: 380, lift: 30, hide: el })
        t += step
      }
      if (top && pileTop) out.push({ card: top, from: deckPose, to: pilePose(top.id), w, delay: t + 40, duration: 340, lift: 40, hide: pileTop })
    } else {
      // The draw pile ran out and the discard pile was shuffled back into it: the cards slide across, face down.
      // Those flights start first, so the cards drawn next come off a pile that is already there.
      const refilled = view.deckCount > prev.deck && view.phase === 'playing'
      const wait = refilled ? 420 : 0
      if (refilled) {
        const from = { ...onFelt(discard, true, 2), rz: 0 }
        for (let k = 0; k < 7; k++) out.push({ card: null, from, to: deckPose, w, delay: k * 45, duration: 300, lift: 14, hide: null })
      }
      if (prev.topId !== topId && top && pileTop) {
        // Someone played: from your hand, or across the table from their seat, turning face up on the way.
        const mine = prev.turnId === view.youId
        let from: Pose | null
        if (!mine) {
          const seat = prev.turnId ? seatPose(prev.turnId) : null
          from = seat && { ...seat, alpha: 0.4 }
        } else if (playFrom.current?.id === top.id) {
          from = playFrom.current.pose
        } else {
          const el = root.querySelector('.hand')
          from = el && at(el, 0, false, 0.8)
        }
        if (from) out.push({ card: top, from, to: pilePose(top.id), w, delay: 0, duration: mine ? 360 : 480, lift: mine ? 26 : 44, hide: pileTop })
      }
      // You picked up: each new card comes off the deck and turns over into your hand.
      const had = new Set(prev.hand.split(','))
      let i = 0
      for (const c of hand) {
        if (had.has(c.id)) continue
        const el = handCard(c.id)
        if (el && i < 8) out.push({ card: c, from: deckPose, to: handPose(el), w, delay: wait + i * 90, duration: 420, lift: 30, hide: el })
        i++
      }
      // Someone else picked up: face down, to their seat.
      const was = parseCounts(prev.counts)
      for (const p of others) {
        const d = p.cardCount - (was[p.id] ?? p.cardCount)
        const to = d > 0 ? seatPose(p.id) : null
        if (!to) continue
        for (let k = 0; k < Math.min(d, 6); k++) out.push({ card: null, from: deckPose, to, w, delay: wait + k * 90, duration: 400, lift: 26, hide: null })
      }
    }
    flightStore.add(out)
  })

  // Sounds and a short buzz when it becomes your turn.
  const catchable = view.catchId !== null || (view.canCall && view.hand.length === 1)
  const topRank = top?.rank ?? null
  const logKey = view.log.join('\n')
  const speakersKey = view.players.map((x) => `${x.id}\t${x.avatar}\t${x.name}`).join('\n')
  // round -1: the table has just opened, so a round that has only now begun still gets its shuffle
  const last = useRef({ topId, myTurn, hand: view.hand.length, phase: view.phase, catchable, logKey, handKey, deck: view.deckCount, round: -1, turnId: view.turnPlayerId })
  useEffect(() => {
    const p = last.current
    // Several lines can arrive in one update; look at all of them, not only the last.
    const lines = logKey ? logKey.split('\n') : []
    const fresh = newLines(p.logKey ? p.logKey.split('\n') : [], lines)
    // Someone played down to one card. A seat that changed hands mid-round has no earlier count and is left out.
    const was = parseCounts(p.handKey)
    const downToOne = Object.entries(parseCounts(handKey)).some(([id, c]) => c === 1 && (was[id] ?? 1) > 1)
    if (view.phase === 'roundOver' && p.phase !== 'roundOver') {
      if (view.matchWinnerId) sfx(view.matchWinnerId === view.youId ? 'fanfare' : 'lose')
      else sfx(view.winnerId === view.youId ? 'win' : 'lose')
    } else if (fresh.some((l) => l.includes(' caught '))) sfx('caught')
    else if (fresh.some((l) => l.endsWith('ran out of time'))) sfx('timeout')
    else if (catchable && !p.catchable) sfx('alert')
    else if (p.phase === 'playing' && view.phase === 'playing' && downToOne) sfx('lastcard')
    else if (topId !== p.topId && topId) sfx((topRank && CARD_SOUND[topRank]) || 'place')
    else if (view.hand.length > p.hand) sfx('draw')
    // A new round is dealt, or the discard pile goes back under the draw pile: the cards are shuffled.
    const dealt = view.phase === 'playing' && (view.round !== p.round || p.phase === 'roundOver') && /^Round \d+ begins/.test(lastLog)
    if (dealt || (view.phase === 'playing' && p.phase === 'playing' && view.round === p.round && view.deckCount > p.deck)) sfx('shuffle')
    // The character who did it says so. One line per update: the most important thing that happened.
    const speakers = speakersKey.split('\n').map((x) => {
      const [id, avatar, ...name] = x.split('\t')
      return { id, avatar, name: name.join('\t') }
    })
    const lastPlayed = fresh.findLast((l) => / played /.test(l))
    let said: { avatar: string; say: Say; rank: number } | null = null
    for (const l of fresh) {
      const named = speakers.filter((x) => l.startsWith(x.name + ' ')).sort((a, b) => b.name.length - a.name.length)
      if (named.length === 0) continue
      const did = l.slice(named[0].name.length + 1)
      // Two players can share a name: then it is the one whose turn it was, or the one who won.
      const same = named.filter((x) => x.name === named[0].name)
      const who = same.find((x) => x.id === (did.startsWith('wins ') ? view.winnerId : p.turnId)) ?? same[0]
      // The card on top belongs to the last "played" line; earlier ones in the same update were other cards.
      const special = l === lastPlayed && topId !== p.topId && topRank ? CARD_SOUND[topRank] : undefined
      const hit: [Say, number] | null = did.startsWith('wins ')
        ? ['win', 5]
        : did.startsWith('caught ')
          ? ['caught', 4]
          : did === 'says Last card!'
            ? ['lastcard', 3]
            : special
              ? [special as Say, 2]
              : did === 'passes'
                ? ['pass', 1]
                : /^draws (a card|\d+( cards)?)$/.test(did)
                  ? ['draw', 0]
                  : null
      if (hit && (!said || hit[1] > said.rank)) said = { avatar: who.avatar, say: hit[0], rank: hit[1] }
    }
    if (said) speak(said.avatar, said.say)
    if (myTurn && !p.myTurn) {
      sfx('turn')
      try {
        if (!isMuted()) navigator.vibrate?.(40)
      } catch {
        /* not supported */
      }
    }
    last.current = { topId, myTurn, hand: view.hand.length, phase: view.phase, catchable, logKey, handKey, deck: view.deckCount, round: view.round, turnId: view.turnPlayerId }
  }, [topId, topRank, myTurn, catchable, lastLog, logKey, handKey, speakersKey, view.deckCount, view.round, view.turnPlayerId, view.hand.length, view.phase, view.winnerId, view.matchWinnerId, view.youId])

  // Keep this player's record on this device. The key stops a reload from counting a round twice,
  // and lets a round that ended while this device was reconnecting still be counted.
  const overKey =
    view.phase === 'roundOver'
      ? `${view.roomCode}|${view.round}|${view.winnerId ?? ''}|${view.roundPoints}|${view.players.map((p) => p.score).join('.')}`
      : ''
  useEffect(() => {
    if (!overKey) return
    const won = view.winnerId === view.youId
    recordRound({
      key: overKey,
      won,
      points: won ? view.roundPoints : 0,
      gameOver: view.matchWinnerId !== null,
      gameWon: view.matchWinnerId === view.youId,
    })
  }, [overKey, view.winnerId, view.youId, view.roundPoints, view.matchWinnerId])

  const slow = view.players.find((p) => p.id === view.catchId)
  const callLate = view.canCall && view.hand.length === 1

  let status: string
  if (view.phase === 'roundOver') status = 'Round over'
  else if (callLate) status = 'Say Last card before someone catches you'
  else if (myTurn && view.pendingDraw > 0) {
    status = view.rules.stacking ? `Answer with a +2, or draw ${view.pendingDraw}` : `Draw ${view.pendingDraw}`
  }
  else if (myTurn && missed) status = 'That card does not fit. Try another, or draw'
  else if (myTurn && view.canPass) status = 'Play the card you drew, or pass'
  else if (myTurn && hints && !view.hand.some((c) => c.playable)) status = view.rules.drawToMatch ? 'Nothing fits. Draw until a card fits' : 'Nothing fits. Draw a card'
  else if (myTurn) status = 'Your turn'
  else status = `${turnPlayer?.name ?? 'Someone'} is playing`

  // Nudging the draw pile is a hint too, so it follows the same house rule.
  const mustDraw = hints && myTurn && view.canDraw && !view.hand.some((c) => c.playable)

  const playCard = (id: string, suited: boolean) => {
    setMissed(false)
    const root = rootRef.current
    const el = root?.querySelector<HTMLElement>(`.hand [data-cid="${CSS.escape(id)}"]`)
    const w = discardRef.current?.offsetWidth ?? 0
    if (root && el && w > 0) {
      const c = centre(el, root)
      playFrom.current = {
        id,
        pose: { x: c.x, y: c.y, scale: el.offsetWidth / w, rx: 0, rz: parseFloat(el.style.getPropertyValue('--rot')) || 0, back: false, alpha: 1 },
      }
    }
    if (suited) onAction({ type: 'play', cardId: id })
    else setPickFor(id)
  }
  const pick = (suit: Suit) => {
    if (pickFor) onAction({ type: 'play', cardId: pickFor, suit })
    setPickFor(null)
  }
  const toggleLift = () => {
    setHideLift(!hideLift)
    setHideLiftState(!hideLift)
    setMissed(false)
  }
  const cycleSort = () => {
    const next = HAND_SORTS[(HAND_SORTS.indexOf(sort) + 1) % HAND_SORTS.length]
    setHandSort(next)
    setSortState(next)
  }
  const toggleSound = () => {
    unlockAudio()
    if (!muted) hush()
    setMuted(!muted)
    setMutedState(!muted)
  }

  const myScore = view.players[meIdx]?.score ?? 0
  const count = view.hand.length
  const spread = Math.min(3, 18 / Math.max(count, 1))
  const half = (count - 1) / 2
  const glow = view.activeSuit ? SUIT_COLOR[view.activeSuit] : 'transparent'

  return (
    <div ref={rootRef} className="table" style={{ '--glow': glow, '--tilt-x': `${TILT_X}deg` } as React.CSSProperties}>
      <header className="table__bar">
        <p className="table__room">
          <span className="table__roomword">Room</span> <strong>{view.roomCode}</strong>
          <span className="table__round">Round {view.round}</span>
          <span className="table__score" aria-label={`You have ${myScore} points`}>
            {myScore} pts
          </span>
        </p>
        <button
          type="button"
          className="iconbtn"
          onClick={() => setReacting(!reacting)}
          aria-label="Send a reaction"
          aria-expanded={reacting}
          aria-controls="react-row"
        >
          <IconSmile />
        </button>
        <button type="button" className="iconbtn" onClick={() => setHelp(true)} aria-label="How to play">
          <IconHelp />
        </button>
        <button type="button" className="iconbtn" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}>
          <IconSound off={muted} />
        </button>
        <button type="button" className="iconbtn" onClick={onLeave} aria-label="Leave game">
          <IconLeave />
        </button>
      </header>
      {reacting && (
        <div className="reacts" id="react-row" role="group" aria-label="Reactions">
          {REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                onReact(e)
                setReacting(false)
              }}
            >
              {e}
            </button>
          ))}
        </div>
      )}

      <ul className="seats" aria-label="Other players">
        {others.map((p) => (
          <li
            key={p.id}
            data-seat={p.id}
            className={`seat${p.id === view.turnPlayerId ? ' is-turn' : ''}${p.connected ? '' : ' is-off'}${fx?.skippedId === p.id ? ' is-skipped' : ''}`}
            aria-current={p.id === view.turnPlayerId ? 'true' : undefined}
          >
            <Avatar player={p} className="seat__avatar" />
            <span className="seat__name">{p.name}</span>
            <span className={`seat__count${p.cardCount === 1 ? ' is-last' : ''}`}>
              <span className="seat__back" aria-hidden="true" />
              <span aria-label={`${p.cardCount} card${p.cardCount === 1 ? '' : 's'} left`}>
                {p.cardCount}
                <small aria-hidden="true">
                  {' '}
                  card{p.cardCount === 1 ? '' : 's'}
                  <i> left</i>
                </small>
              </span>
            </span>
            <span className="seat__meta">
              {!p.connected ? 'Offline' : p.cardCount === 1 ? 'Last card' : `${p.score} pts`}
            </span>
            <span className="seat__fan" aria-hidden="true" style={{ '--n': Math.min(p.cardCount, FAN_MAX) } as React.CSSProperties}>
              {Array.from({ length: Math.min(p.cardCount, FAN_MAX) }, (_, j) => (
                <i key={j} style={{ '--j': j } as React.CSSProperties} />
              ))}
            </span>
            {gains.by[p.id] !== undefined && (
              <span key={gains.key} className="gain" aria-hidden="true">
                +{gains.by[p.id]}
              </span>
            )}
            {timed && p.id === view.turnPlayerId && (
              <span className={`seat__timer${timerUrgent ? ' is-urgent' : ''}`} aria-hidden="true">
                <i style={{ transform: `scaleX(${timerFrac})` }} />
              </span>
            )}
            {reactions
              .filter((r) => r.playerId === p.id)
              .map((r) => (
                <span key={r.id} className="bubble" role="img" aria-label={`${p.name} reacts ${r.emoji}`}>
                  {r.emoji}
                </span>
              ))}
          </li>
        ))}
      </ul>
      {n > 2 && (
        <p className={`flow${fx?.kind === 'turn' ? ' is-flip' : ''}`}>
          <IconFlow reverse={view.direction !== 1} />
          <span>{view.direction === 1 ? 'Play moves right' : 'Play moves left'}</span>
        </p>
      )}

      <main className="table__mid">
        {fx && (
          <div key={fx.key} className={`fx fx--${fx.kind}`} aria-hidden="true">
            <span>{fx.text}</span>
          </div>
        )}
        {lastFx && (
          <div key={`last-${lastFx.key}`} className={`lastfx${lastFx.low ? ' is-low' : ''}`} role="status">
            <p>
              <small>{lastFx.name}</small>
              <strong>{lastFx.text}</strong>
            </p>
          </div>
        )}
        <div className="stage">
          <div className={`felt${fx?.kind === 'storm' ? ' is-storm' : ''}`}>
            {n > 2 && (
              <svg className={`felt__ring${view.direction === 1 ? '' : ' is-rev'}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <ellipse cx="50" cy="50" rx="47" ry="45" pathLength="100" />
              </svg>
            )}
        <div className="piles">
          <button
            ref={deckRef}
            type="button"
            style={{ '--k': deckLayers } as React.CSSProperties}
            className={`deck${mustDraw ? ' is-nudge' : ''}`}
            onClick={() => onAction({ type: 'draw' })}
            disabled={!view.canDraw}
            aria-label={`Draw pile, ${view.deckCount} cards${view.canDraw ? '. Tap to draw' : ''}`}
          >
            {Array.from({ length: deckLayers }, (_, i) => (
              <i key={i} className="deck__layer" style={{ '--i': i } as React.CSSProperties} />
            ))}
            <CardBack />
            <span className="deck__count">{view.deckCount}</span>
          </button>
          <div ref={discardRef} className="discard" aria-live="off" style={{ '--k': discardLayers } as React.CSSProperties}>
            {Array.from({ length: discardLayers }, (_, i) => (
              <i key={`slab-${i}`} className="deck__layer" style={{ '--i': i } as React.CSSProperties} />
            ))}
            {pile.map((pc, i) => (
              <Card
                key={pc.card.id}
                card={pc.card}
                size="pile"
                style={
                  {
                    '--tilt': `${i === pile.length - 1 ? tilt(pc.card.id) / 2 : tilt(pc.card.id)}deg`,
                    '--i': i,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        </div>
          </div>
        </div>
        <div className="chips">
          {view.activeSuit && (
            <span className="suitchip" key={view.activeSuit} style={{ background: SUIT_COLOR[view.activeSuit] }}>
              <SuitIcon suit={view.activeSuit} size={20} />
              Match {SUIT_LABEL[view.activeSuit]}
            </span>
          )}
          {view.pendingDraw > 0 && <span className="pending">+{view.pendingDraw} waiting</span>}
        </div>
        {/* Own row, away from Draw and Pass: these come and go with the network, and nothing tappable slides into their place. */}
        <div className="calls">
          {view.canCall && (
            <button type="button" className={`btn btn--call${callLate ? ' is-urgent' : ''}`} onClick={() => onAction({ type: 'call' })}>
              Last card!
            </button>
          )}
          {slow && (
            <button type="button" className="btn btn--call is-urgent" onClick={() => onAction({ type: 'catch' })}>
              Catch {slow.name}
            </button>
          )}
        </div>
      </main>

      <section className={`table__bottom${myTurn ? ' is-mine' : ''}`}>
        {reactions
          .filter((r) => r.playerId === view.youId)
          .map((r) => (
            <span key={r.id} className="bubble bubble--me" role="img" aria-label={`You react ${r.emoji}`}>
              {r.emoji}
            </span>
          ))}
        <p className={`status${myTurn ? ' status--me' : ''}`} aria-live="polite">
          {status}
          {timed && myTurn && (
            <span className={`timer${timerUrgent ? ' is-urgent' : ''}`} aria-hidden="true">
              <span className="timer__bar">
                <i style={{ transform: `scaleX(${timerFrac})` }} />
              </span>
              <span className="timer__num">{timerSecs}s</span>
            </span>
          )}
        </p>
        <p className="events" aria-live="polite">
          <span key={lastLog}>{lastLog}</span>
        </p>
        <div className="acts">
          {view.canDraw && (
            <button type="button" className={mustDraw || view.pendingDraw > 0 ? 'btn btn--primary' : 'btn'} onClick={() => onAction({ type: 'draw' })}>
              {view.pendingDraw > 0 ? `Draw ${view.pendingDraw}` : view.rules.drawToMatch ? 'Draw until a card fits' : 'Draw a card'}
            </button>
          )}
          {view.canPass && (
            <button type="button" className="btn" onClick={() => onAction({ type: 'pass' })}>
              Pass
            </button>
          )}
          {view.rules.hints && (
            <button
              type="button"
              className="btn btn--ghost liftbtn"
              onClick={toggleLift}
              aria-label={`Lift the cards I can play: ${hideLift ? 'off' : 'on'}`}
              title={hideLift ? 'Tap to lift the cards you can play' : 'Tap to play without the lift'}
            >
              <IconLift off={hideLift} size={18} />
              Lift: {hideLift ? 'off' : 'on'}
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost liftbtn"
            onClick={cycleSort}
            aria-label={`Sort my hand: ${SORT_LABEL[sort]}`}
            title="Tap to change how your hand is sorted"
          >
            Sort: {SORT_LABEL[sort]}
          </button>
        </div>
        <div
          className="hand"
          role="group"
          aria-label="Your hand"
          style={{ '--gaps': Math.max(count - 1, 1), '--n': count } as React.CSSProperties}
        >
          {hand.map((c, i) => (
            <Card
              key={c.id}
              cid={c.id}
              card={c}
              raised={hints && c.playable}
              dim={hints && myTurn && !c.playable}
              disabled={hints ? !c.playable : !myTurn}
              onClick={() => (c.playable ? playCard(c.id, c.suit !== null) : setMissed(true))}
              style={
                {
                  '--rot': `${(i - half) * spread}deg`,
                  '--dy': `${Math.round(Math.abs(i - half) ** 2 * (half > 0 ? 8 / half ** 2 : 0))}px`,
                  '--delay': `${Math.min(i, 8) * 35}ms`,
                } as React.CSSProperties
              }
            />
          ))}
          {count === 0 && <p className="hand__empty">No cards left</p>}
        </div>
      </section>

      {pickFor && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="pick-title">
          <div className="sheet">
            <h2 id="pick-title">Choose the next suit</h2>
            <div className="suits">
              {SUITS.map((s, i) => (
                <button key={s} type="button" className="suitbtn" style={{ background: SUIT_COLOR[s] }} onClick={() => pick(s)} autoFocus={i === 0}>
                  <SuitIcon suit={s} size={40} />
                  {SUIT_LABEL[s]}
                  <small>{view.hand.filter((c) => c.suit === s).length} in hand</small>
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--ghost" onClick={() => setPickFor(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <Flights store={flightStore} />
      <HowTo open={help} onClose={() => setHelp(false)} rules={view.rules} />
    </div>
  )
}
