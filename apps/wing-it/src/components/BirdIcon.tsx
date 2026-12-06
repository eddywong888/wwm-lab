import { useEffect, useRef } from 'react'
import { paintBirdIcon } from '../render/birds.ts'

interface Props {
  kind: number
  size?: number
  /** Beats its wings. Only the bird you are choosing does, so the picker stays calm. */
  flapping?: boolean
}

/** One of the eight birds, drawn small. Decorative: the name next to it carries the meaning. */
export default function BirdIcon({ kind, size = 44, flapping = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    paintBirdIcon(cv, kind, 0, size)
    if (!flapping || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let beat = 0
    const timer = setInterval(() => {
      beat += 1
      // A slow, even beat, with a blink now and then.
      paintBirdIcon(cv, kind, Math.sin(beat * 0.42), size, beat % 46 < 2)
    }, 60)
    return () => clearInterval(timer)
  }, [kind, size, flapping])
  return <canvas ref={ref} className="bird-icon" style={{ width: size, height: size }} aria-hidden="true" />
}
