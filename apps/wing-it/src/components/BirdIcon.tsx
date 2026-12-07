import { useEffect, useRef } from 'react'
import { paintBirdIcon } from '../render/birds.ts'

interface Props {
  kind: number
  size?: number
  /** Beats its wings. Only the bird you are choosing does, so the picker stays calm. */
  flapping?: boolean
  /** A hat to wear (0 for none). */
  hat?: number
}

/** One of the eight birds, drawn small. Decorative: the name next to it carries the meaning. */
export default function BirdIcon({ kind, size = 44, flapping = false, hat = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    paintBirdIcon(cv, kind, 0, size, hat)
    if (!flapping || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let beat = 0
    const timer = setInterval(() => {
      beat = (beat + 1) % 4
      paintBirdIcon(cv, kind, beat === 0 ? -1 : beat === 2 ? 1 : 0, size, hat)
    }, 110)
    return () => clearInterval(timer)
  }, [kind, size, flapping, hat])
  return <canvas ref={ref} className="bird-icon" style={{ width: size, height: size }} aria-hidden="true" />
}
