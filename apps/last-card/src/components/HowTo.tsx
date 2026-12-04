import { useEffect, useRef } from 'react'
import type { HouseRules } from '../game/types.ts'
import { DEFAULT_RULES } from '../game/types.ts'
import { SPECIALS } from '../specials.ts'
import Card from './Card.tsx'
import { IconClose } from './Icons.tsx'
import './HowTo.css'

interface Props {
  open: boolean
  onClose: () => void
  /** The room's house rules, so the guide describes the game being played. Defaults outside a room. */
  rules?: HouseRules
}

const PLUS2_NO_STACK = 'The next player draws 2 and misses their turn. In this room a Plus 2 cannot be answered with another.'

export default function HowTo({ open, onClose, rules = DEFAULT_RULES }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="howto"
      aria-labelledby="howto-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="howto__inner">
        <header className="howto__head">
          <h2 id="howto-title">How to play</h2>
          <button type="button" className="iconbtn" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </header>

        <p className="howto__goal">Be the first to play every card in your hand.</p>

        <h3>Get everyone in</h3>
        <ol className="howto__steps">
          <li>One person taps Create room and gets a 4-letter room code.</li>
          <li>Everyone else opens this page on their own phone or computer, scans the QR code on the host's screen, or types the code and taps Join room. The host can also send an invite link.</li>
          <li>When 2 to 6 players are in, the host taps Start game. The host can add bots to fill seats.</li>
        </ol>

        <h3>On your turn</h3>
        <div className="howto__match">
          <div className="howto__pair" aria-hidden="true">
            <Card card={{ suit: 'sun', rank: 5 }} size="mini" />
            <Card card={{ suit: 'sun', rank: 2 }} size="mini" />
            <Card card={{ suit: 'wave', rank: 5 }} size="mini" />
          </div>
          <p>
            Play one card that matches the top card by suit or by rank. On a Sun 5 you can play any Sun card or any 5.{' '}
            {rules.hints
              ? 'Cards you can play lift out of your hand; tap one to play it. If you would rather work it out yourself, tap Lift beside your hand to switch it off on your own screen.'
              : 'In this room the cards you can play are not marked; tap the one you want to play.'}
          </p>
        </div>
        <ul className="howto__list">
          <li>
            {rules.drawToMatch
              ? 'Nothing fits? Tap the draw pile. In this room you keep drawing until a card fits. You may play that card straight away, or pass.'
              : 'Nothing fits? Tap the draw pile to take 1 card. You may play that card straight away if it fits, or pass.'}
          </li>
          <li>After a Wild or Storm, the suit shown beside the pile is the one to match.</li>
        </ul>

        <h3>Say Last card</h3>
        <p>
          When you are about to play your second-to-last card, tap Last card first. If you forget, you can still tap it
          afterwards, but any other player can tap Catch before you do, and then you draw 2. The chance to catch ends
          when the next player makes their move. Bots catch you after a couple of seconds, and sometimes forget
          themselves.
        </p>

        <h3>Special cards</h3>
        <ul className="howto__specials">
          {SPECIALS.map((s) => (
            <li key={s.name}>
              <Card card={{ suit: s.suit, rank: s.rank }} size="mini" />
              <p>
                <strong>{s.name}</strong>
                {s.rank === 'plus2' && !rules.stacking ? PLUS2_NO_STACK : s.text}
              </p>
            </li>
          ))}
        </ul>

        <h3>Winning and points</h3>
        <p>
          The first player with no cards wins the round and scores the cards left in everyone else's hands: number
          cards are worth their number, Skip, Turn and Plus 2 are worth 10, and Wild and Storm are worth 20.{' '}
          {rules.target > 0
            ? `In this room the first player to reach ${rules.target} points wins the game.`
            : 'In this room there is no points target, so you can play as many rounds as you like.'}{' '}
          The host starts each new round.
        </p>

        {rules.turnSeconds > 0 && (
          <>
            <h3>Turn timer</h3>
            <p>
              You have {rules.turnSeconds} seconds for each turn, shown as a bar that runs down. If it runs out you
              draw a card and miss the turn. If a Plus 2 was waiting for you, you draw those cards instead.
            </p>
          </>
        )}

        <h3>If you lose your connection</h3>
        <p>
          Your seat is kept. The game reconnects on its own when your phone is back; if you closed the page, open it
          again and tap Rejoin game. While you are away a bot plays your turns so the others are not kept waiting.
        </p>

        <h3>House rules</h3>
        <p>
          Before the first round the host can change the house rules in the room: whether a Plus 2 can be answered
          with another Plus 2, whether you draw one card or keep drawing until a card fits, whether the cards you can
          play lift out of your hand, how many cards everyone starts with, how many points win the game, and whether
          turns are timed. Everyone sees the choices in the room before the game starts.
        </p>

        <p>Tap the smiley at the top of the table to send everyone a quick reaction.</p>

        <button type="button" className="btn btn--primary howto__done" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  )
}
