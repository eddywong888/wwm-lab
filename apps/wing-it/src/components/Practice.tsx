import { useEffect, useRef, useState } from 'react'
import { THEMES } from '../game/course.ts'
import { formatTime } from '../game/race.ts'
import { blurbOf, levelOf, LEVELS, nameOf, subjectOf, SUBJECTS, TOPIC_NAMES, topicOf, topicsOf, withLevel } from '../game/quiz.ts'
import { randomSeed } from '../game/rng.ts'
import { Flight } from '../play/flight.ts'
import { bindFlap } from '../play/input.ts'
import { HATS } from '../game/hats.ts'
import { missesFor, rememberedMisses } from '../play/misses.ts'
import { notePractice, streakLine } from '../play/streak.ts'
import type { Miss } from '../play/misses.ts'
import type { Stage } from '../render/stage.ts'
import { loadQuizBest, saveQuizBest } from '../prefs.ts'
import { setDebug } from '../debug.ts'
import { useWakeLock } from '../useWakeLock.ts'
import FlightMenu from './FlightMenu.tsx'
import BirdIcon from './BirdIcon.tsx'
import Misses from './Misses.tsx'

interface Props {
  stage: Stage
  bird: number
  hat: number
  onHat: (hat: number) => void
  onExit: () => void
}

const LENGTHS = [10, 20]
/** A practice this short (a few of your own misses) does not count towards the streak. */
const STREAK_FROM = 5
/** The choice that asks the questions this device has got wrong before, whatever their topic. */
const MISSED = -2
const COUNTDOWN_MS = 3200

interface Result {
  score: number
  of: number
  ms: number
  record: boolean
  misses: Miss[]
  /** Hats this practice has just earned. */
  earned: number[]
}

/** Practice alone: pick a topic (or your own past misses), fly a short quiz race with nobody else in it, then go over what was missed. */
export default function Practice({ stage, bird, hat, onHat, onExit }: Props) {
  // A run keeps the hat it took off in, so putting a new one on does not start the flight again.
  const hatRef = useRef(hat)
  useEffect(() => {
    hatRef.current = hat
  }, [hat])
  const [topic, setTopic] = useState(0)
  const [length, setLength] = useState(LENGTHS[0])
  /** Counts the runs; 0 while choosing a topic. */
  const [run, setRun] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const flightRef = useRef<Flight | null>(null)
  const flying = run > 0 && result === null
  useWakeLock(flying)

  useEffect(() => {
    if (run === 0) return
    const key = `practice:${run}:${Date.now()}`
    const own = topic === MISSED ? rememberedMisses() : undefined
    const count = own ? Math.max(1, Math.min(own.length, 10)) : length
    const flight = new Flight({
      mode: 'race',
      seed: randomSeed(),
      gates: count,
      startAt: Date.now() + COUNTDOWN_MS,
      raceId: run,
      saveKey: null,
      missKey: key,
      roster: [{ id: 'me', name: '', kind: bird, hat: hatRef.current }],
      meIndex: 0,
      link: null,
      same: true,
      theme: Math.floor(Math.random() * THEMES.length),
      items: false,
      quiz: own ? 0 : topic,
      own,
      fx: stage.fx,
      best: null,
      onFinish: (ms) => {
        const score = flight.score
        const before = own ? count : loadQuizBest(topic, length)
        const record = score > before
        if (record) saveQuizBest(topic, length, score)
        const earned = count >= STREAK_FROM ? notePractice().earned : []
        setResult({ score, of: count, ms, record, misses: missesFor(key), earned })
      },
    })
    flightRef.current = flight
    stage.setDriver(flight)
    setDebug({ flight })
    const unbind = bindFlap(flight)
    return () => {
      unbind()
      flight.destroy()
      stage.setDriver(null)
      setDebug({ flight: null })
    }
    // A run keeps the topic and length it started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, bird, stage])

  if (run === 0) {
    const kept = rememberedMisses().length
    const mine = topic === MISSED
    const subject = mine ? -1 : subjectOf(topic)
    const best = mine ? 0 : loadQuizBest(topic, length)
    return (
      <main className="sheet sheet--tall" data-noflap>
        <h1 className="h h--big">Practise</h1>
        <p className="hint">A question, then a gate, all the way round. Fly through the right answer: a wrong one knocks you down, and comes round again a little later.</p>
        <div className="opts">
          <div className="opt" role="group" aria-label="Subject">
            <span className="opt__label">Subject</span>
            <div className="opt__row">
              {SUBJECTS.map((name, i) => (
                <button key={name} type="button" className="chip" aria-pressed={subject === i} onClick={() => subject !== i && setTopic(topicsOf(i)[0])}>
                  {name}
                </button>
              ))}
              <button type="button" className="chip" aria-pressed={mine} disabled={kept === 0} onClick={() => setTopic(MISSED)}>
                My misses{kept > 0 ? ` (${kept})` : ''}
              </button>
            </div>
            {kept === 0 && <p className="hint">Questions you get wrong are kept here to go over.</p>}
          </div>
          {mine ? (
            <p className="hint">
              {kept === 1 ? 'The one question' : `Up to 10 of the ${kept} questions`} you have got wrong on this device. Each one leaves the list when you get it right.
            </p>
          ) : (
            <>
              <div className="opt" role="group" aria-label="Topic">
                <span className="opt__label">Topic</span>
                <div className="opt__row">
                  {topicsOf(subject).map((i) => (
                    <button key={i} type="button" className="chip" aria-pressed={topicOf(topic) === i} onClick={() => setTopic(withLevel(i, levelOf(topic)))}>
                      {TOPIC_NAMES[i]}
                    </button>
                  ))}
                </div>
                {subject !== 1 && <p className="hint">{blurbOf(topic)}</p>}
              </div>
              {subject === 1 && (
                <div className="opt" role="group" aria-label="Level">
                  <span className="opt__label">Level</span>
                  <div className="opt__row">
                    {LEVELS.map((name, l) => (
                      <button key={name} type="button" className="chip" aria-pressed={levelOf(topic) === l} onClick={() => setTopic(withLevel(topic, l))}>
                        {name}
                      </button>
                    ))}
                  </div>
                  <p className="hint">{blurbOf(topic)}</p>
                </div>
              )}
              <div className="opt" role="group" aria-label="Length">
                <span className="opt__label">Length</span>
                <div className="opt__row">
                  {LENGTHS.map((n) => (
                    <button key={n} type="button" className="chip" aria-pressed={length === n} onClick={() => setLength(n)}>
                      {n} questions
                    </button>
                  ))}
                </div>
                <p className="hint">{best > 0 ? `Your best here: ${best} of ${length}.` : 'You have not tried this one yet.'}</p>
              </div>
            </>
          )}
        </div>
        <div className="row">
          <button type="button" className="btn btn--primary" autoFocus onClick={() => setRun(1)}>
            Start
          </button>
          <button type="button" className="btn" onClick={onExit}>
            Home
          </button>
        </div>
      </main>
    )
  }

  return (
    <div className="race">
      {result === null && <FlightMenu exitLabel="Stop practice" onExit={onExit} />}
      {result !== null && (
        <div className="sheet sheet--tall solo-end" data-noflap>
          <p className="solo-end__n">{result.score}</p>
          <h1 className="h h--big">right out of {result.of}</h1>
          <p className="hint">
            {topic === MISSED ? 'Your misses' : nameOf(topic)}, home in {formatTime(result.ms)}.{' '}
            {topic === MISSED ? `${rememberedMisses().length} still to go over.` : result.record ? 'That is your best on this device.' : `Your best is ${loadQuizBest(topic, length)}.`}
          </p>
          {result.earned.map((h) => (
            <div key={h} className="earned" role="status">
              <BirdIcon kind={bird} size={56} hat={h} flapping />
              <p>
                <strong>New hat: {HATS[h].name}.</strong> {hat === h ? 'Your bird is wearing it.' : 'You can change hats on the home screen.'}
              </p>
              {hat !== h && (
                <button type="button" className="btn" onClick={() => onHat(h)}>
                  Wear it
                </button>
              )}
            </div>
          ))}
          <p className="hint">{result.of >= STREAK_FROM ? streakLine() : `A practice of fewer than ${STREAK_FROM} questions does not count towards your streak.`}</p>
          <Misses list={result.misses} reached />
          <div className="row">
            <button
              type="button"
              className="btn btn--primary"
              autoFocus
              onClick={() => {
                setResult(null)
                setRun(run + 1)
              }}
            >
              Again
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setResult(null)
                setRun(0)
              }}
            >
              Change topic
            </button>
            <button type="button" className="btn" onClick={onExit}>
              Home
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
