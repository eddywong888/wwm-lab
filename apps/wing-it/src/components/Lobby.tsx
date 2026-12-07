import { useEffect, useRef, useState } from 'react'
import { BOT_SKILL_NAMES } from '../game/bot.ts'
import { GATE_CHOICES, MAX_PLAYERS, MIN_PLAYERS, SERIES_CHOICES } from '../game/types.ts'
import { SURPRISE, THEMES } from '../game/course.ts'
import { blurbOf, levelOf, LEVELS, nameOf, subjectOf, SUBJECTS, TOPIC_NAMES, topicOf, topicsOf, withLevel } from '../game/quiz.ts'
import { WEATHER } from '../render/weather.ts'
import type { RoomView } from '../game/types.ts'
import { BIRDS } from '../render/birds.ts'
import { sfx } from '../sound.ts'
import BirdIcon from './BirdIcon.tsx'
import BirdPicker from './BirdPicker.tsx'
import HatPicker from './HatPicker.tsx'
import HowTo from './HowTo.tsx'
import QrCode from './QrCode.tsx'

/** Where each course is flown and under what sky, in a few words. */
const SKY = {
  clear: 'Rainforest, on a clear morning.',
  rain: 'Mangrove river, in rain that turns heavy.',
  dusk: 'Kampung by the sea, as the sun goes down.',
  snow: 'Highland tea estate, in snow that settles.',
}

export interface HostControls {
  addBot: () => void
  cycleBotSkill: (id: string) => void
  removePlayer: (id: string) => void
  setGates: (gates: number) => void
  setSame: (same: boolean) => void
  setSeries: (series: number) => void
  setTheme: (theme: number) => void
  setItems: (items: boolean) => void
  setWind: (wind: boolean) => void
  setQuiz: (quiz: number) => void
  start: () => void
  backToLobby: () => void
}

interface Props {
  view: RoomView
  host: HostControls | null
  onBird: (bird: number) => void
  onHat: (hat: number) => void
  onLeave: () => void
}

/** One setting: a label and a row of choices, one of them pressed. */
function Choice({ label, value, options, onPick, note }: { label: string; value: number; options: [number, string][]; onPick: (v: number) => void; note?: string }) {
  return (
    <div className="opt" role="group" aria-label={label}>
      <span className="opt__label">{label}</span>
      <div className="opt__row">
        {options.map(([v, text]) => (
          <button key={v} type="button" className="chip" aria-pressed={value === v} onClick={() => onPick(v)}>
            {text}
          </button>
        ))}
      </div>
      {note && <p className="hint">{note}</p>}
    </div>
  )
}

export default function Lobby({ view, host, onBird, onHat, onLeave }: Props) {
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
            <BirdIcon kind={p.bird} size={46} hat={p.hat ?? 0} />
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
      <BirdPicker value={me?.bird ?? 0} taken={taken} onChange={onBird} same={view.same || view.quiz >= 0} />

      <h2 className="h">Your hat</h2>
      <HatPicker bird={me?.bird ?? 0} value={me?.hat ?? 0} onChange={onHat} />

      <h2 className="h">
        Race settings {!host && <span className="h__note">set by the host</span>}
      </h2>
      {view.match && !view.match.over && (
        <p className="series" role="status">
          <strong>Best of {view.match.of} in progress:</strong>{' '}
          {view.players.map((p) => `${p.name} ${view.match?.wins[p.id] ?? 0}`).join(', ')}.{host ? ' Changing the series length starts it again.' : ''}
        </p>
      )}
      {host ? (
        <div className="opts">
          <Choice
            label="Race"
            value={view.quiz >= 0 ? 1 : 0}
            options={[[0, 'Gates'], [1, 'Quiz']]}
            onPick={(v) => {
              // Picking Quiz again keeps the topic already chosen.
              if (v !== 1) host.setQuiz(-1)
              else if (view.quiz < 0) host.setQuiz(0)
            }}
            note={view.quiz >= 0 ? 'A question, then a gate, all the way round. Fly through the right answer: a wrong one knocks you down. The most right answers wins; if birds are level, the first one home.' : undefined}
          />
          {view.quiz >= 0 && (
            <>
              <Choice
                label="Subject"
                value={subjectOf(view.quiz)}
                options={SUBJECTS.map((name, i): [number, string] => [i, name])}
                onPick={(v) => {
                  // Picking the subject again keeps the topic already chosen.
                  if (v !== subjectOf(view.quiz)) host.setQuiz(topicsOf(v)[0])
                }}
              />
              <Choice
                label="Topic"
                value={topicOf(view.quiz)}
                options={topicsOf(subjectOf(view.quiz)).map((i): [number, string] => [i, TOPIC_NAMES[i]])}
                onPick={(t) => host.setQuiz(withLevel(t, levelOf(view.quiz)))}
                note={subjectOf(view.quiz) === 1 ? undefined : blurbOf(view.quiz)}
              />
              {subjectOf(view.quiz) === 1 && (
                <Choice label="Level" value={levelOf(view.quiz)} options={LEVELS.map((name, i): [number, string] => [i, name])} onPick={(l) => host.setQuiz(withLevel(view.quiz, l))} note={blurbOf(view.quiz)} />
              )}
            </>
          )}
          <Choice label="Length" value={view.gates} options={GATE_CHOICES.map((n) => [n, view.quiz >= 0 ? `${n} questions` : `${n} gates`])} onPick={host.setGates} />
          <Choice label="Series" value={view.series} options={SERIES_CHOICES.map((n) => [n, n === 1 ? 'Single race' : `Best of ${n}`])} onPick={host.setSeries} />
          <Choice
            label="Course"
            value={view.theme}
            options={[...THEMES.map((t, i): [number, string] => [i, t.name]), [SURPRISE, 'Surprise']]}
            onPick={host.setTheme}
            note={view.theme === SURPRISE ? 'A different course and place each race.' : `${THEMES[view.theme]?.blurb} ${SKY[WEATHER[view.theme % WEATHER.length]]}`}
          />
          {view.quiz < 0 && (
            <>
          <Choice label="Birds fly" value={view.same ? 1 : 0} options={[[0, 'Each its own way'], [1, 'Same for all']]} onPick={(v) => host.setSame(v === 1)} />
          <Choice
            label="Feathers and seeds"
            value={view.items ? 1 : 0}
            options={[[1, 'On'], [0, 'Off']]}
            onPick={(v) => host.setItems(v === 1)}
            note={view.items ? 'A feather saves you from one crash. A seed halves the next one.' : undefined}
          />
          <Choice
            label="Catch-up wind"
            value={view.wind ? 1 : 0}
            options={[[1, 'On'], [0, 'Off']]}
            onPick={(v) => host.setWind(v === 1)}
            note={view.wind ? 'The bird in last place gets a light tailwind until it is back in touch.' : undefined}
          />
            </>
          )}
        </div>
      ) : (
        <ul className="hint opts-list">
          {view.quiz >= 0 && <li>Quiz race: {nameOf(view.quiz)}. Fly through the right answer, then the gate after it. The most right answers wins.</li>}
          <li>
            {view.gates} {view.quiz >= 0 ? 'questions' : 'gates'}, {view.series === 1 ? 'single race' : `best of ${view.series}`}.
          </li>
          <li>Course: {view.theme === SURPRISE ? 'a surprise each race' : THEMES[view.theme]?.name ?? THEMES[0].name}.</li>
          {view.quiz < 0 && (
            <>
              <li>{view.same ? 'Every bird flies the same way.' : 'Each bird flies its own way.'}</li>
              <li>Feathers and seeds are {view.items ? 'on' : 'off'}.</li>
              <li>Catch-up wind is {view.wind ? 'on' : 'off'}.</li>
            </>
          )}
        </ul>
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
