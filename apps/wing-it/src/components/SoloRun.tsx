import { useEffect, useState } from 'react'
import { randomSeed } from '../game/rng.ts'
import { Flight } from '../play/flight.ts'
import { bindFlap } from '../play/input.ts'
import type { Stage } from '../render/stage.ts'
import { loadBest, saveBest } from '../prefs.ts'
import { loadHat } from '../play/streak.ts'
import { setDebug } from '../debug.ts'
import { useWakeLock } from '../useWakeLock.ts'
import FlightMenu from './FlightMenu.tsx'

interface Props {
  stage: Stage
  bird: number
  onExit: () => void
}

/** Flying alone: an endless course, one crash ends the run, and the device remembers your best. */
export default function SoloRun({ stage, bird, onExit }: Props) {
  const [run, setRun] = useState(1)
  const [best, setBest] = useState(loadBest)
  const [result, setResult] = useState<{ gates: number; record: boolean } | null>(null)
  useWakeLock(result === null)

  useEffect(() => {
    const before = loadBest()
    const flight = new Flight({
      mode: 'solo',
      seed: randomSeed(),
      gates: null,
      startAt: 0,
      raceId: run,
      saveKey: null,
      roster: [{ id: 'me', name: '', kind: bird, hat: loadHat() }],
      meIndex: 0,
      link: null,
      same: false,
      theme: 0,
      items: true,
      fx: stage.fx,
      best: before > 0 ? before : null,
      onSoloEnd: (gates) => {
        const record = gates > before
        if (record) {
          saveBest(gates)
          setBest(gates)
        }
        setResult({ gates, record })
      },
    })
    stage.setDriver(flight)
    setDebug({ flight })
    const unbind = bindFlap(flight)
    return () => {
      unbind()
      flight.destroy()
      stage.setDriver(null)
      setDebug({ flight: null })
    }
  }, [run, bird, stage])

  return (
    <div className="race">
      {result === null && <FlightMenu exitLabel="Quit run" onExit={onExit} />}
      {result !== null && (
        <div className="sheet sheet--short solo-end" data-noflap>
          <p className="solo-end__n">{result.gates}</p>
          <h1 className="h h--big">{result.gates === 1 ? 'gate cleared' : 'gates cleared'}</h1>
          <p className="hint">{result.record ? 'That is your best run on this device.' : best > 0 ? `Your best is ${best}.` : 'Tap in short bursts to hold your height.'}</p>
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
              Fly again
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
