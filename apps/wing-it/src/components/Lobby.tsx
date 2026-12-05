import { useEffect, useRef, useState } from 'react'
import { BOT_SKILL_NAMES } from '../game/bot.ts'
import { GATE_CHOICES, MAX_PLAYERS, MIN_PLAYERS } from '../game/types.ts'
import type { RoomView } from '../game/types.ts'
import { BIRDS } from '../render/birds.ts'
import { sfx } from '../sound.ts'
import BirdIcon from './BirdIcon.tsx'
import BirdPicker from './BirdPicker.tsx'
import HowTo from './HowTo.tsx'
import QrCode from './QrCode.tsx'

export interface HostControls {
  addBot: () => void
  cycleBotSkill: (id: string) => void
  removePlayer: (id: string) => void
  setGates: (gates: number) => void
  setSame: (same: boolean) => void
  start: () => void
  backToLobby: () => void
}

interface Props {
  view: RoomView
  host: HostControls | null
  onBird: (bird: number) => void
  onLeave: () => void
}

export default function Lobby({ view, host, onBird, onLeave }: Props) {
  const [copied, setCopied] = useState(false)
  const [help, setHelp] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${view.roomCode}`
  const canShare = typeof navigator.share === 'function'
  const openSeats = MAX_PLAYERS - view.players.length
  const me = view.players.find((p) => p.id === view.youId)
  const taken = new Map(view.players.filter((p) => p.id !== view.youId).map((p) => [p.bird, p.name]))

  // A soft chime when somebody new arrives.
  const count = useRef(view.players.length)
  useEffect(() => {
    if (view.players.length > count.current) sfx('join')
    count.current = view.players.length
  }, [view.players.length])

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
      await navigator.share({ title: 'Wing It', text: `Join my Wing It room ${view.roomCode}`, url: link })
    } catch {
      /* cancelled */
    }
  }

  return (
    <main className="sheet sheet--tall lobby">
      <div className="lobby__invite">
        <div>
          <h1 className="h h--big">{host ? 'Invite your friends' : 'You are in'}</h1>
          <p className="code" role="img" aria-label={`Room code ${view.roomCode.split('').join(' ')}`}>
            {view.roomCode}
          </p>
          <p className="hint">Friends scan the square with their phone camera, or open this page and enter the code.</p>
          <div className="row row--tight">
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
        <QrCode text={link} size={132} label={`QR code to join room ${view.roomCode}`} />
      </div>

      <h2 className="h">
        Players <span className="h__note">{view.players.length} of {MAX_PLAYERS}</span>
      </h2>
      <ul className="players">
        {view.players.map((p) => (
          <li key={p.id} className={`players__one${p.connected ? '' : ' is-off'}`}>
            <BirdIcon kind={p.bird} size={46} />
            <span className="players__name">
              {p.name}
              <small>
                {BIRDS[p.bird % BIRDS.length].name}
                {p.id === view.youId ? ', you' : p.isBot ? ', bot' : p.connected ? '' : ', away'}
                {p.id === view.hostId ? ', host' : ''}
                {p.wins > 0 ? `, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : ''}
              </small>
            </span>
            {p.isBot &&
              (host ? (
                <button type="button" className="chip" onClick={() => host.cycleBotSkill(p.id)} aria-label={`${p.name} flies at ${BOT_SKILL_NAMES[p.skill]} level. Change level`}>
                  {BOT_SKILL_NAMES[p.skill]}
                </button>
              ) : (
                <span className="chip chip--still">{BOT_SKILL_NAMES[p.skill]}</span>
              ))}
            {host && p.id !== view.youId && (
              <button type="button" className="btn btn--text btn--danger" onClick={() => host.removePlayer(p.id)} aria-label={`Remove ${p.name}`}>
                Remove
              </button>
            )}
          </li>
        ))}
        {host && openSeats > 0 && (
          <li>
            <button type="button" className="players__add" onClick={host.addBot}>
              Add a bot
            </button>
          </li>
        )}
      </ul>

      <h2 className="h">Your bird</h2>
      <BirdPicker value={me?.bird ?? 0} taken={taken} onChange={onBird} same={view.same} />

      <h2 className="h" id="len-h">
        Race length {!host && <span className="h__note">set by the host</span>}
      </h2>
      {host ? (
        <div className="seg" role="group" aria-labelledby="len-h">
          {GATE_CHOICES.map((n) => (
            <button key={n} type="button" aria-pressed={view.gates === n} onClick={() => host.setGates(n)}>
              {n} gates
            </button>
          ))}
        </div>
      ) : (
        <p className="hint">{view.gates} gates.</p>
      )}

      <h2 className="h" id="fly-h">
        How the birds fly {!host && <span className="h__note">set by the host</span>}
      </h2>
      {host ? (
        <div className="seg" role="group" aria-labelledby="fly-h">
          <button type="button" aria-pressed={!view.same} onClick={() => host.setSame(false)}>
            Each its own way
          </button>
          <button type="button" aria-pressed={view.same} onClick={() => host.setSame(true)}>
            Same for all
          </button>
        </div>
      ) : (
        <p className="hint">{view.same ? 'Same for all: every bird flies the same way.' : 'Each bird flies its own way.'}</p>
      )}

      {host ? (
        <>
          <button type="button" className="btn btn--primary btn--wide" onClick={host.start} disabled={view.players.length < MIN_PLAYERS}>
            Start race
          </button>
          {view.players.length < MIN_PLAYERS && <p className="hint">A race needs at least 2 birds. Share the code or add a bot.</p>}
        </>
      ) : (
        <p className="wait" role="status">
          {view.phase === 'race' ? 'A race is starting…' : 'Waiting for the host to start the race.'}
        </p>
      )}

      <div className="foot">
        <button type="button" className="btn btn--text" onClick={() => setHelp(true)}>
          How to play
        </button>
        <button type="button" className="btn btn--text" onClick={onLeave}>
          Leave room
        </button>
      </div>
      <HowTo open={help} onClose={() => setHelp(false)} />
    </main>
  )
}
