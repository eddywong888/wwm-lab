import { useEffect, useRef, useState } from 'react'
import { THEMES } from '../game/course.ts'
import { formatTime } from '../game/race.ts'
import { MIXED, TOPIC_NAMES, TOPICS } from '../game/quiz.ts'
import { randomSeed } from '../game/rng.ts'
import { Flight } from '../play/flight.ts'
import { bindFlap } from '../play/input.ts'
import { missesFor } from '../play/misses.ts'
import type { Miss } from '../play/misses.ts'
import type { Stage } from '../render/stage.ts'
import { loadQuizBest, saveQuizBest } from '../prefs.ts'
import { setDebug } from '../debug.ts'
import { useWakeLock } from '../useWakeLock.ts'
import FlightMenu from './FlightMenu.tsx'
import Misses from './Misses.tsx'

interface Props {
  stage: Stage
  bird: number
  onExit: () => void
}

const LENGTHS = [10, 20]
const COUNTDOWN_MS = 3200

interface Result {
  score: number
  ms: number
  record: boolean
  misses: Miss[]
}

/** Grammar practice alone: pick a topic, fly a short grammar race with nobody else in it, then go over what was missed. */
export default function Practice({ stage, bird, onExit }: Props) {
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
    const flight = new Flight({
      mode: 'race',
      seed: randomSeed(),
      gates: length,
      startAt: Date.now() + COUNTDOWN_MS,
      raceId: run,
      saveKey: null,
      missKey: key,
      roster: [{ id: 'me', name: '', kind: bird }],
      meIndex: 0,
      link: null,
      same: true,
      theme: Math.floor(Math.random() * THEMES.length),
      items: false,
      quiz: topic,
      fx: stage.fx,
      best: null,
      onFinish: (ms) => {
        const score = flight.score
        const before = loadQuizBest(topic, length)
        const record = score > before
        if (record) saveQuizBest(topic, length, score)
        setResult({ score, ms, record, misses: missesFor(key) })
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
    const best = loadQuizBest(topic, length)
    return (
      <main className="sheet sheet--tall" data-noflap>
        <h1 className="h h--big">Grammar practice</h1>
        <p className="hint">A question, then a gate, all the way round. Fly through the right answer: a wrong one knocks you down. Nobody else is flying, and your best score for each topic is kept on this device.</p>
        <div className="opts">
          <div className="opt" role="group" aria-label="Topic">
            <span className="opt__label">Topic</span>
            <div className="opt__row">
              {TOPIC_NAMES.map((name, i) => (
                <button key={name} type="button" className="chip" aria-pressed={topic === i} onClick={() => setTopic(i)}>
                  {name}
                </button>
              ))}
            </div>
            <p className="hint">{topic === MIXED ? 'Questions from every topic.' : TOPICS[topic]?.blurb}</p>
          </div>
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
          <h1 className="h h--big">right out of {length}</h1>
          <p className="hint">
            {TOPIC_NAMES[topic]}, home in {formatTime(result.ms)}. {result.record ? 'That is your best on this device.' : `Your best is ${loadQuizBest(topic, length)}.`}
          </p>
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
