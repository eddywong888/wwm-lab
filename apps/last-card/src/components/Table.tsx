import { useState } from 'react'
import type { Action, PlayerView, Suit } from '../game/types.ts'
import { SUITS } from '../game/types.ts'
import { SUIT_COLOR, SUIT_LABEL } from '../suits.ts'
import Card from './Card.tsx'
import SuitIcon from './SuitIcon.tsx'
import { useWakeLock } from '../useWakeLock.ts'
import './Table.css'

interface Props {
  view: PlayerView
  onAction: (a: Action) => void
  onLeave: () => void
}

export default function Table({ view, onAction, onLeave }: Props) {
  const [pickFor, setPickFor] = useState<string | null>(null)
  useWakeLock(view.phase === 'playing')

  const meIdx = view.players.findIndex((p) => p.id === view.youId)
  const n = view.players.length
  const others = Array.from({ length: Math.max(0, n - 1) }, (_, i) => view.players[(meIdx + 1 + i) % n])
  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId)
  const myTurn = view.turnPlayerId === view.youId && view.phase === 'playing'

  let status: string
  if (view.phase === 'roundOver') status = 'Round over'
  else if (myTurn && view.pendingDraw > 0) status = `Play a +2 or draw ${view.pendingDraw}`
  else if (myTurn && view.canPass) status = 'Play the card you drew, or pass'
  else if (myTurn) status = 'Your turn'
  else status = `${turnPlayer?.name ?? ''}'s turn…`

  const lastLog = view.log.length ? view.log[view.log.length - 1] : ''

  const playCard = (id: string, suited: boolean) => {
    if (suited) onAction({ type: 'play', cardId: id })
    else setPickFor(id)
  }
  const pick = (suit: Suit) => {
    if (pickFor) onAction({ type: 'play', cardId: pickFor, suit })
    setPickFor(null)
  }

  return (
    <div className="table">
      <header className="table__top">
        <ul className="opps" aria-label="Opponents">
          {others.map((p) => (
            <li
              key={p.id}
              className={`opp${p.id === view.turnPlayerId ? ' is-turn' : ''}${p.connected ? '' : ' is-off'}`}
              aria-current={p.id === view.turnPlayerId ? 'true' : undefined}
            >
              <span className="opp__name">{p.name}</span>
              <span className="opp__count" aria-label={`${p.cardCount} cards`}>
                <span className="opp__fan" aria-hidden="true">
                  {Array.from({ length: Math.min(p.cardCount, 4) }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
                {p.cardCount}
              </span>
              <span className="opp__meta">{p.connected ? `${p.wins} win${p.wins === 1 ? '' : 's'}` : 'offline'}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="table__leave" onClick={onLeave} aria-label="Leave game">
          Leave
        </button>
      </header>

      <main className="table__mid">
        <div className="piles">
          <button
            type="button"
            className="deck"
            onClick={() => onAction({ type: 'draw' })}
            disabled={!view.canDraw}
            aria-label={`Draw pile, ${view.deckCount} cards${view.canDraw ? '. Tap to draw' : ''}`}
          >
            <span className="deck__stack" aria-hidden="true" />
            <span className="deck__count">{view.deckCount}</span>
          </button>
          {view.topDiscard && <Card card={view.topDiscard} size="pile" />}
          <div className="suitbadge" style={{ color: view.activeSuit ? SUIT_COLOR[view.activeSuit] : undefined }}>
            {view.activeSuit && <SuitIcon suit={view.activeSuit} size={40} />}
            <span className="suitbadge__label">{view.activeSuit ? SUIT_LABEL[view.activeSuit] : ''}</span>
            <span className="sr-only">Active suit</span>
          </div>
        </div>
        <div className="flags">
          <span className="dir" aria-label={view.direction === 1 ? 'Play order to the left' : 'Play order to the right'}>
            {view.direction === 1 ? '→ order' : '← order'}
          </span>
          {view.pendingDraw > 0 && <span className="pending">+{view.pendingDraw} waiting</span>}
        </div>
      </main>

      <section className="table__bottom">
        <p className={`status${myTurn ? ' status--me' : ''}`} aria-live="polite">
          {status}
        </p>
        <p className="events" aria-live="polite">
          {lastLog}
        </p>
        <div className="acts">
          {view.canDraw && (
            <button type="button" className="btn btn--primary" onClick={() => onAction({ type: 'draw' })}>
              {view.pendingDraw > 0 ? `Draw ${view.pendingDraw}` : 'Draw'}
            </button>
          )}
          {view.canPass && (
            <button type="button" className="btn" onClick={() => onAction({ type: 'pass' })}>
              Pass
            </button>
          )}
        </div>
        <div className="hand" role="group" aria-label="Your hand">
          {view.hand.map((c) => (
            <Card
              key={c.id}
              card={c}
              raised={c.playable}
              dim={myTurn && !c.playable}
              disabled={!c.playable}
              onClick={() => playCard(c.id, c.suit !== null)}
            />
          ))}
          {view.hand.length === 0 && <p className="hand__empty">No cards</p>}
        </div>
      </section>

      {pickFor && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Choose a suit">
          <div className="sheet">
            <h2>Choose the next suit</h2>
            <div className="suits">
              {SUITS.map((s, i) => (
                <button
                  key={s}
                  type="button"
                  className={`suitbtn suitbtn--${s}`}
                  onClick={() => pick(s)}
                  autoFocus={i === 0}
                >
                  <SuitIcon suit={s} size={36} />
                  {SUIT_LABEL[s]}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--ghost" onClick={() => setPickFor(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
