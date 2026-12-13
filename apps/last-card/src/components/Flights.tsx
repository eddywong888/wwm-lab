import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { Flight, FlightStore, Pose } from '../flights.ts'
import { CardArt, CardBack } from './Card.tsx'

const RATIO = 1.44

function transform(p: Pose, w: number, turn: number): string {
  return `translate(${p.x - w / 2}px, ${p.y - (w * RATIO) / 2}px) perspective(900px) rotateX(${p.rx}deg) rotateZ(${p.rz}deg) rotateY(${turn}deg) scale(${p.scale})`
}

function FlyCard({ flight, onDone }: { flight: Flight; onDone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { from, to, w, hide } = flight
    hide?.style.setProperty('visibility', 'hidden')
    const show = () => {
      hide?.style.removeProperty('visibility')
    }
    const a = from.back ? 180 : 0
    const b = to.back ? 180 : 0
    const mid: Pose = {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2 - flight.lift,
      scale: Math.max(from.scale, to.scale) * 1.12,
      rx: (from.rx + to.rx) / 2,
      rz: (from.rz + to.rz) / 2,
      back: false,
      alpha: 1,
    }
    let anim: Animation
    const fades: Animation[] = []
    const timing: KeyframeAnimationOptions = { duration: flight.duration, delay: flight.delay, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)', fill: 'both' }
    try {
      anim = el.animate(
        [
          { transform: transform(from, w, a) },
          { transform: transform(mid, w, (a + b) / 2), offset: 0.5 },
          { transform: transform(to, w, b) },
        ],
        timing,
      )
      // Fading the card itself would flatten it, and a flat card cannot show its back. Fade the two sides instead.
      if (from.alpha !== 1 || to.alpha !== 1) {
        for (const side of el.children) {
          fades.push(side.animate([{ opacity: from.alpha }, { opacity: 1, offset: 0.5 }, { opacity: to.alpha }], timing))
        }
      }
    } catch {
      show()
      onDone(flight.id)
      return
    }
    anim.onfinish = () => {
      show()
      onDone(flight.id)
    }
    return () => {
      anim.onfinish = null
      anim.cancel()
      for (const f of fades) f.cancel()
      show()
    }
  }, [flight, onDone])

  return (
    <div ref={ref} className="fly" style={{ width: flight.w }}>
      <div className="fly__side">{flight.card ? <CardArt card={flight.card} /> : <CardBack />}</div>
      <div className="fly__side fly__side--back">
        <CardBack />
      </div>
    </div>
  )
}

/** Cards on their way between the deck, the hands and the pile. Decoration only: nothing here can be tapped or read out. */
export default function Flights({ store }: { store: FlightStore }) {
  const flights = useSyncExternalStore(store.subscribe, store.get)
  return (
    <div className="flylayer" aria-hidden="true">
      {flights.map((f) => (
        <FlyCard key={f.id} flight={f} onDone={store.remove} />
      ))}
    </div>
  )
}
