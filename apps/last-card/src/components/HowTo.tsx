import { useEffect, useRef } from 'react'
import type { HouseRules, Rank, Suit } from '../game/types.ts'
import { DEFAULT_RULES } from '../game/types.ts'
import Card from './Card.tsx'
import { IconClose } from './Icons.tsx'
import './HowTo.css'

const SPECIALS: Array<{ suit: Suit | null; rank: Rank; name: string; text: string }> = [
  { suit: 'moon', rank: 'skip', name: 'Skip', text: 'The next player misses their turn.' },
  { suit: 'wave', rank: 'turn', name: 'Turn', text: 'Play order reverses. With two players, you go again.' },
  {
    suit: 'star',
    rank: 'plus2',
    name: 'Plus 2',
    text: 'The next player draws 2, unless they answer with their own Plus 2. Then the player after them faces 4, and so on.',
  },
  { suit: null, rank: 'wild', name: 'Wild', text: 'Play it on anything, then choose the suit.' },
  { suit: null, rank: 'storm', name: 'Storm', text: 'Play it on anything. Every other player draws 1, and you choose the suit.' },
]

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
            Play one card that matches the top card by suit or by rank. On a Sun 5 you can play any Sun card or any 5.
            Cards you can play lift out of your hand; tap one to play it.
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

        <h3>House rules</h3>
        <p>
          Before the first round the host can change three things in the room: whether a Plus 2 can be answered with
          another Plus 2, whether you draw one card or keep drawing until a card fits, and whether everyone starts
          with 5, 7 or 10 cards. Everyone sees the choices in the room before the game starts.
        </p>

        <h3>Winning</h3>
        <p>
          The first player with no cards wins the round. Wins are counted across rounds, and the host starts the next
          one. Tap the smiley at the top of the table to send everyone a quick reaction.
        </p>

        <button type="button" className="btn btn--primary howto__done" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  )
}
