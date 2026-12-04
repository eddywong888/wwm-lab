import { useState } from 'react'
import type { HouseRules, PlayerView } from '../game/types.ts'
import { HAND_SIZES, MAX_PLAYERS, MIN_PLAYERS, TARGETS, TURN_SECONDS } from '../game/types.ts'
import HowTo from './HowTo.tsx'
import QrCode from './QrCode.tsx'
import { IconBot, IconCheck, IconCopy, IconHelp, IconPlus, IconShare } from './Icons.tsx'
import './Lobby.css'

export interface HostControls {
  addBot: () => void
  removePlayer: (id: string) => void
  start: () => void
  setRules: (rules: HouseRules) => void
}

interface Props {
  view: PlayerView
  host: HostControls | null
  onLeave: () => void
}

export default function Lobby({ view, host, onLeave }: Props) {
  const [copied, setCopied] = useState(false)
  const [help, setHelp] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${view.roomCode}`
  const canShare = typeof navigator.share === 'function'
  const openSeats = MAX_PLAYERS - view.players.length

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this invite link', link)
    }
  }
  const share = async () => {
    try {
      await navigator.share({ title: 'Last Card', text: `Join my Last Card room ${view.roomCode}`, url: link })
    } catch {
      /* cancelled */
    }
  }

  return (
    <div className="screen lobby">
      <div className="lobby__side">
      <h1 className="lobby__title">{host ? 'Invite your friends' : 'You are in'}</h1>
      <div className="lobby__ticket">
        <p className="lobby__label">Room code</p>
        <p className="lobby__code" role="img" aria-label={`Room code ${view.roomCode.split('').join(' ')}`}>
          {view.roomCode.split('').map((ch, i) => (
            <span key={i} aria-hidden="true">
              {ch}
            </span>
          ))}
        </p>
        <p className="lobby__tip">Friends scan this with their phone camera, or open this page and enter the code.</p>
        <QrCode text={link} label={`QR code to join room ${view.roomCode}`} />
        <div className="lobby__invite">
          <button type="button" className="btn" onClick={copy}>
            {copied ? <IconCheck /> : <IconCopy />}
            {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          {canShare && (
            <button type="button" className="btn" onClick={share}>
              <IconShare />
              Share
            </button>
          )}
        </div>
      </div>
      </div>

      <div className="lobby__main">
      <h2 className="lobby__h">
        Players <span>{view.players.length} of {MAX_PLAYERS}</span>
      </h2>
      <ul className="lobby__list">
        {view.players.map((p) => (
          <li key={p.id} className={`lobby__player${p.connected ? '' : ' is-off'}`}>
            <span className="avatar" aria-hidden="true">
              {p.isBot ? <IconBot size={20} /> : (Array.from(p.name)[0] ?? '').toUpperCase()}
            </span>
            <span className="lobby__name">
              {p.name}
              <small>
                {p.id === view.youId ? 'You' : p.isBot ? 'Bot' : p.connected ? 'Joined' : 'Offline'}
                {p.id === view.players[0]?.id && !p.isBot ? ', host' : ''}
              </small>
            </span>
            {host && p.id !== view.youId && (
              <button type="button" className="btn btn--ghost btn--danger lobby__rm" onClick={() => host.removePlayer(p.id)} aria-label={`Remove ${p.name}`}>
                Remove
              </button>
            )}
          </li>
        ))}
        {host && openSeats > 0 && (
          <li>
            <button type="button" className="lobby__add" onClick={host.addBot}>
              <IconPlus size={20} />
              Add a bot
            </button>
          </li>
        )}
      </ul>

      <h2 className="lobby__h" id="rules-h">
        House rules {!host && <span>Set by the host</span>}
      </h2>
      {host ? (
        <div className="rules" role="group" aria-labelledby="rules-h">
          <label className="rules__row">
            <span>
              Stack +2 cards
              <small>Answer a +2 with your own and pass the total on.</small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={view.rules.stacking}
              onChange={(e) => host.setRules({ ...view.rules, stacking: e.target.checked })}
            />
          </label>
          <label className="rules__row">
            <span>
              Draw until a card fits
              <small>When nothing fits, keep drawing instead of taking just one.</small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={view.rules.drawToMatch}
              onChange={(e) => host.setRules({ ...view.rules, drawToMatch: e.target.checked })}
            />
          </label>
          <label className="rules__row">
            <span>
              Lift the cards you can play
              <small>Off: every card looks the same, and you work out what fits.</small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={view.rules.hints}
              onChange={(e) => host.setRules({ ...view.rules, hints: e.target.checked })}
            />
          </label>
          <div className="rules__row">
            <span id="rules-hand">Cards to start with</span>
            <div className="seg" role="group" aria-labelledby="rules-hand">
              {HAND_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={view.rules.handSize === n}
                  onClick={() => host.setRules({ ...view.rules, handSize: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="rules__row rules__row--stack">
            <span id="rules-target">
              Points to win the game
              <small>The round winner scores the cards left in the other hands. Off: play as many rounds as you like.</small>
            </span>
            <div className="seg" role="group" aria-labelledby="rules-target">
              {TARGETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={view.rules.target === n}
                  onClick={() => host.setRules({ ...view.rules, target: n })}
                >
                  {n === 0 ? 'Off' : n}
                </button>
              ))}
            </div>
          </div>
          <div className="rules__row rules__row--stack">
            <span id="rules-timer">
              Turn timer
              <small>Seconds for each turn. Run out and you draw a card and miss the turn.</small>
            </span>
            <div className="seg" role="group" aria-labelledby="rules-timer">
              {TURN_SECONDS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={view.rules.turnSeconds === n}
                  aria-label={n === 0 ? 'No turn timer' : `${n} seconds`}
                  onClick={() => host.setRules({ ...view.rules, turnSeconds: n })}
                >
                  {n === 0 ? 'Off' : n}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <ul className="rules rules--read">
          <li>{view.rules.stacking ? 'A +2 can be answered with another +2.' : 'A +2 cannot be answered. You draw 2.'}</li>
          <li>{view.rules.drawToMatch ? 'When nothing fits, you draw until a card fits.' : 'When nothing fits, you draw one card.'}</li>
          <li>Everyone starts with {view.rules.handSize} cards.</li>
          <li>{view.rules.hints ? 'Cards you can play lift out of your hand.' : 'Cards you can play are not marked.'}</li>
          <li>{view.rules.target > 0 ? `First to ${view.rules.target} points wins the game.` : 'No points target. Play as many rounds as you like.'}</li>
          <li>{view.rules.turnSeconds > 0 ? `You have ${view.rules.turnSeconds} seconds for each turn.` : 'No turn timer.'}</li>
        </ul>
      )}

      {host ? (
        <div className="lobby__actions">
          <button type="button" className="btn btn--primary" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
            Start game
          </button>
          {view.players.length < MIN_PLAYERS && <p className="lobby__hint">You need at least 2 players. Share the code or add a bot.</p>}
        </div>
      ) : (
        <p className="lobby__wait">Waiting for the host to start the game</p>
      )}
      <div className="lobby__foot">
        <button type="button" className="btn btn--ghost" onClick={() => setHelp(true)}>
          <IconHelp />
          How to play
        </button>
        <button type="button" className="btn btn--ghost" onClick={onLeave}>
          Leave room
        </button>
      </div>
      </div>
      <HowTo open={help} onClose={() => setHelp(false)} rules={view.rules} />
    </div>
  )
}
