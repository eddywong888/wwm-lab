import { useState } from 'react'
import type { PlayerView } from '../game/types.ts'
import { MAX_PLAYERS, MIN_PLAYERS } from '../game/types.ts'
import './Lobby.css'

export interface HostControls {
  addBot: () => void
  removePlayer: (id: string) => void
  start: () => void
}

interface Props {
  view: PlayerView
  host: HostControls | null
  onLeave: () => void
}

export default function Lobby({ view, host, onLeave }: Props) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${view.roomCode}`
  const canShare = typeof navigator.share === 'function'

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
      <p className="lobby__label">Room code</p>
      <p className="lobby__code" aria-label={`Room code ${view.roomCode.split('').join(' ')}`}>
        {view.roomCode}
      </p>
      <div className="lobby__invite">
        <button type="button" className="btn" onClick={copy}>
          {copied ? 'Copied!' : 'Copy invite link'}
        </button>
        {canShare && (
          <button type="button" className="btn" onClick={share}>
            Share
          </button>
        )}
      </div>

      <h2 className="lobby__h">
        Players ({view.players.length}/{MAX_PLAYERS})
      </h2>
      <ul className="lobby__list">
        {view.players.map((p) => (
          <li key={p.id} className="lobby__player">
            <span className={`dot ${p.connected ? 'dot--on' : 'dot--off'}`} role="img" aria-label={p.connected ? 'connected' : 'offline'} />
            <span className="lobby__name">
              {p.name}
              {p.id === view.youId && ' (you)'}
              {p.isBot && <span className="lobby__badge">bot</span>}
            </span>
            {host && p.id !== view.youId && (
              <button type="button" className="btn btn--ghost btn--danger lobby__rm" onClick={() => host.removePlayer(p.id)} aria-label={`Remove ${p.name}`}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      {host ? (
        <div className="lobby__actions">
          <button type="button" className="btn" onClick={host.addBot} disabled={view.players.length >= MAX_PLAYERS}>
            Add bot
          </button>
          <button type="button" className="btn btn--primary" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
            Start game
          </button>
          {view.players.length < MIN_PLAYERS && <p className="lobby__hint">Need at least 2 players. Add a bot or share the code.</p>}
        </div>
      ) : (
        <p className="lobby__wait">Waiting for the host to start…</p>
      )}
      <button type="button" className="btn btn--ghost lobby__leave" onClick={onLeave}>
        Leave room
      </button>
    </div>
  )
}
