import { useState } from 'react'
import type { PlayerView, Settings, Topic } from '../game/types.ts'
import { MAX_BOTS, MAX_PLAYERS, MIN_PLAYERS, PACE_CHOICES, PACE_NAMES, ROUND_CHOICES, TOPICS, TOPIC_NAMES } from '../game/types.ts'
import Fish from './Fish.tsx'
import HowTo from './HowTo.tsx'
import QrCode from './QrCode.tsx'

export interface LobbyControls {
  addBot: () => void
  removePlayer: (id: string) => void
  start: () => void
  setSettings: (settings: Settings) => void
}

interface Props {
  view: PlayerView
  host: LobbyControls | null
  onLeave: () => void
}

export default function Lobby({ view, host, onLeave }: Props) {
  const [copied, setCopied] = useState(false)
  const [help, setHelp] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${view.roomCode}`
  const canShare = typeof navigator.share === 'function'
  const bots = view.players.filter((p) => p.isBot).length
  const canAddBot = view.players.length < MAX_PLAYERS && bots < MAX_BOTS
  const s = view.settings
  const hostName = view.players.find((p) => p.id === view.hostId)?.name ?? 'the host'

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
      await navigator.share({ title: 'Fishy Facts', text: `Join my Fishy Facts room ${view.roomCode}`, url: link })
    } catch {
      /* cancelled */
    }
  }
  const toggleTopic = (t: Topic) => {
    if (!host) return
    const on = s.topics.includes(t)
    if (on && s.topics.length === 1) return // one topic must stay on
    host.setSettings({ ...s, topics: on ? s.topics.filter((x) => x !== t) : TOPICS.filter((x) => x === t || s.topics.includes(x)) })
  }

  return (
    <div className="screen lobby">
      <div className="card lobby__ticket">
        <h1 className="lobby__title">{host ? 'Invite your family' : 'You are in!'}</h1>
        <p className="label">Room code</p>
        <p className="lobby__code" role="img" aria-label={`Room code ${view.roomCode.split('').join(' ')}`}>
          {view.roomCode.split('').map((ch, i) => (
            <span key={i} aria-hidden="true">
              {ch}
            </span>
          ))}
        </p>
        <QrCode text={link} label={`QR code to join room ${view.roomCode}`} />
        <p className="hint">Scan this with a phone camera, or open this page on another device and type the code.</p>
        <div className="row row--center">
          <button type="button" className="btn" onClick={copy}>
            {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          {canShare && (
            <button type="button" className="btn" onClick={share}>
              Share
            </button>
          )}
        </div>
      </div>

      <div className="card lobby__main">
        <h2 className="h2">
          Players <span>{view.players.length} of {MAX_PLAYERS}</span>
        </h2>
        <ul className="lobby__list">
          {view.players.map((p) => (
            <li key={p.id} className="lobby__player">
              <Fish fish={p.fish} size={44} faded={!p.connected} />
              <span className="lobby__name">
                {p.name}
                <small>
                  {p.id === view.youId ? 'You' : p.isBot ? 'Bot' : p.connected ? 'Joined' : 'Away'}
                  {p.id === view.hostId ? ', host' : ''}
                </small>
              </span>
              {host && p.id !== view.youId && (
                <button type="button" className="btn btn--ghost btn--small" onClick={() => host.removePlayer(p.id)} aria-label={`Remove ${p.name}`}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        {host && canAddBot && (
          <button type="button" className="lobby__add" onClick={host.addBot}>
            + Add a bot player
          </button>
        )}

        <h2 className="h2" id="set-h">
          Game {!host && <span>chosen by {hostName}</span>}
        </h2>
        {host ? (
          <div className="settings" role="group" aria-labelledby="set-h">
            <div className="settings__row">
              <span id="set-rounds">Questions</span>
              <div className="seg" role="group" aria-labelledby="set-rounds">
                {ROUND_CHOICES.map((n) => (
                  <button key={n} type="button" aria-pressed={s.rounds === n} onClick={() => host.setSettings({ ...s, rounds: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="settings__row">
              <span id="set-pace">
                Time to write
                <small>Voting gets about half as long.</small>
              </span>
              <div className="seg" role="group" aria-labelledby="set-pace">
                {PACE_CHOICES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={s.writeSeconds === n}
                    aria-label={`${PACE_NAMES[n]}, ${n} seconds`}
                    onClick={() => host.setSettings({ ...s, writeSeconds: n })}
                  >
                    {PACE_NAMES[n]}
                  </button>
                ))}
              </div>
            </div>
            <div className="settings__topics">
              <span id="set-topics">Topics</span>
              <div className="chips" role="group" aria-labelledby="set-topics">
                {TOPICS.map((t) => (
                  <button key={t} type="button" className="chip" aria-pressed={s.topics.includes(t)} onClick={() => toggleTopic(t)}>
                    {TOPIC_NAMES[t]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <ul className="settings settings--read">
            <li>{s.rounds} questions</li>
            <li>
              {s.writeSeconds} seconds to write each fib ({PACE_NAMES[s.writeSeconds] ?? 'custom'})
            </li>
            <li>Topics: {s.topics.length === TOPICS.length ? 'all of them' : s.topics.map((t) => TOPIC_NAMES[t]).join(', ')}</li>
          </ul>
        )}

        {host ? (
          <>
            <button type="button" className="btn btn--primary btn--wide" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
              Start the game
            </button>
            {view.players.length < MIN_PLAYERS ? (
              <p className="hint">You need at least 2 players. Share the code, or add a bot.</p>
            ) : (
              view.players.length < 3 && <p className="hint">It is more fun with 3 or more. With 2, the game adds fibs of its own.</p>
            )}
          </>
        ) : (
          <p className="waiting">Waiting for {hostName} to start the game</p>
        )}
        <div className="row row--between">
          <button type="button" className="btn btn--ghost" onClick={() => setHelp(true)}>
            How to play
          </button>
          <button type="button" className="btn btn--ghost" onClick={onLeave}>
            Leave room
          </button>
        </div>
      </div>
      <HowTo open={help} onClose={() => setHelp(false)} />
    </div>
  )
}
