import { useEffect, useRef, useState } from 'react'
import type { Action, Card as CardData, PlayerView, Suit } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { SUIT_COLOR, SUIT_LABEL } from '../suits.ts'
import { isMuted, setMuted, sfx, unlockAudio } from '../sound.ts'
import Card, { CardBack } from './Card.tsx'
import SuitIcon from './SuitIcon.tsx'
import HowTo from './HowTo.tsx'
import { IconBot, IconFlow, IconHelp, IconLeave, IconLift, IconSmile, IconSound } from './Icons.tsx'
import { getHideLift, setHideLift } from '../prefs.ts'
import { useWakeLock } from '../useWakeLock.ts'
import { REACTIONS } from '../net/reactions.ts'
import type { Reaction } from '../net/reactions.ts'
import './Table.css'

interface Props {
  view: PlayerView
  reactions: Reaction[]
  onReact: (emoji: string) => void
  onAction: (a: Action) => void
  onLeave: () => void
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

export default function Table({ view, reactions, onReact, onAction, onLeave }: Props) {
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [reacting, setReacting] = useState(false)
  const [help, setHelp] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  // With the hint off you can tap a card that does not fit; this remembers that you just did.
  const [missed, setMissed] = useState(false)
  // The room decides whether the lift is allowed; each player can still switch it off for themselves.
  const [hideLift, setHideLiftState] = useState(getHideLift)
  const hints = view.rules.hints && !hideLift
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
  const [seen, setSeen] = useState({ topId, round: view.round, turnId: view.turnPlayerId })
  if (seen.topId !== topId || seen.round !== view.round || seen.turnId !== view.turnPlayerId) {
    if (seen.round !== view.round) {
      setPile(top ? [{ card: top, mine: false }] : [])
    } else if (seen.topId !== topId && top) {
      const mine = seen.turnId === view.youId
      setPile((p) => [...p.filter((x) => x.card.id !== top.id), { card: top, mine }].slice(-3))
    }
    setSeen({ topId, round: view.round, turnId: view.turnPlayerId })
    setMissed(false)
  }

  // Sounds and a short buzz when it becomes your turn.
  const catchable = view.catchId !== null || (view.canCall && view.hand.length === 1)
  const last = useRef({ topId, myTurn, hand: view.hand.length, phase: view.phase, catchable })
  useEffect(() => {
    const p = last.current
    if (view.phase === 'roundOver' && p.phase !== 'roundOver') sfx(view.winnerId === view.youId ? 'win' : 'lose')
    else if (catchable && !p.catchable) sfx('alert')
    else if (topId !== p.topId && topId) sfx('place')
    else if (view.hand.length > p.hand) sfx('draw')
    if (myTurn && !p.myTurn) {
      sfx('turn')
      try {
        if (!isMuted()) navigator.vibrate?.(40)
      } catch {
        /* not supported */
      }
    }
    last.current = { topId, myTurn, hand: view.hand.length, phase: view.phase, catchable }
  }, [topId, myTurn, catchable, view.hand.length, view.phase, view.winnerId, view.youId])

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

  const lastLog = view.log.length ? view.log[view.log.length - 1] : ''
  // Nudging the draw pile is a hint too, so it follows the same house rule.
  const mustDraw = hints && myTurn && view.canDraw && !view.hand.some((c) => c.playable)

  const playCard = (id: string, suited: boolean) => {
    setMissed(false)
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
  const toggleSound = () => {
    unlockAudio()
    setMuted(!muted)
    setMutedState(!muted)
  }

  const count = view.hand.length
  const spread = Math.min(3, 18 / Math.max(count, 1))
  const half = (count - 1) / 2
  const glow = view.activeSuit ? SUIT_COLOR[view.activeSuit] : 'transparent'

  return (
    <div className="table" style={{ '--glow': glow } as React.CSSProperties}>
      <header className="table__bar">
        <p className="table__room">
          <span className="table__roomword">Room</span> <strong>{view.roomCode}</strong>
          <span className="table__round">Round {view.round}</span>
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
            className={`seat${p.id === view.turnPlayerId ? ' is-turn' : ''}${p.connected ? '' : ' is-off'}`}
            aria-current={p.id === view.turnPlayerId ? 'true' : undefined}
          >
            <span className="avatar seat__avatar" aria-hidden="true">
              {p.isBot ? <IconBot size={18} /> : (Array.from(p.name)[0] ?? '').toUpperCase()}
            </span>
            <span className="seat__name">{p.name}</span>
            <span className={`seat__count${p.cardCount === 1 ? ' is-last' : ''}`}>
              <span className="seat__back" aria-hidden="true" />
              <span aria-label={`${p.cardCount} card${p.cardCount === 1 ? '' : 's'}`}>{p.cardCount}</span>
            </span>
            <span className="seat__meta">
              {!p.connected ? 'Offline' : p.cardCount === 1 ? 'Last card' : `${p.wins} won`}
            </span>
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
        <p className="flow">
          <IconFlow reverse={view.direction !== 1} />
          <span>{view.direction === 1 ? 'Play moves right' : 'Play moves left'}</span>
        </p>
      )}

      <main className="table__mid">
        <div className="piles">
          <button
            type="button"
            className={`deck${mustDraw ? ' is-nudge' : ''}`}
            onClick={() => onAction({ type: 'draw' })}
            disabled={!view.canDraw}
            aria-label={`Draw pile, ${view.deckCount} cards${view.canDraw ? '. Tap to draw' : ''}`}
          >
            <CardBack />
            <span className="deck__count">{view.deckCount}</span>
          </button>
          <div className="discard" aria-live="off">
            {pile.map((pc, i) => (
              <Card
                key={pc.card.id}
                card={pc.card}
                size="pile"
                style={
                  {
                    '--tilt': `${i === pile.length - 1 ? tilt(pc.card.id) / 2 : tilt(pc.card.id)}deg`,
                    '--from': pc.mine ? '150px' : '-150px',
                  } as React.CSSProperties
                }
              />
            ))}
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
        </div>
        <div
          className="hand"
          role="group"
          aria-label="Your hand"
          style={{ '--gaps': Math.max(count - 1, 1), '--n': count } as React.CSSProperties}
        >
          {view.hand.map((c, i) => (
            <Card
              key={c.id}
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
      <HowTo open={help} onClose={() => setHelp(false)} rules={view.rules} />
    </div>
  )
}
