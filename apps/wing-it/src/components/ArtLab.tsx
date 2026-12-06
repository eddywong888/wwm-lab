import { useEffect, useRef } from 'react'
import { BIRD_FACTS } from '../birdFacts.ts'
import { BIRDS, WING_FRAMES } from '../render/birds.ts'

const PHOTOS = import.meta.glob<string>('../assets/birds/*.jpg', { eager: true, query: '?url', import: 'default' })
const BACKS = ['#bfe1ee', '#8fa39a', '#5a4f8c', '#f4f8fc', '#17503d']

/** One bird painted large on a plain ground. */
function Big({ kind, w, blink, scale, back }: { kind: number; w: number; blink: boolean; scale: number; back: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    cv.width = 116 * scale * dpr
    cv.height = 92 * scale * dpr
    const c = cv.getContext('2d') as CanvasRenderingContext2D
    c.fillStyle = back
    c.fillRect(0, 0, cv.width, cv.height)
    c.scale(scale * dpr, scale * dpr)
    c.translate(62, 50)
    BIRDS[kind].draw(c, { w, blink })
  }, [kind, w, blink, scale, back])
  return <canvas ref={ref} style={{ width: 116 * scale, height: 92 * scale, borderRadius: 8 }} />
}

/**
 * The contact sheet: every bird large, in every wing position, eyes open and shut, beside the
 * photograph it was drawn from, and at the size it flies at on each kind of sky. Opened with ?artlab.
 */
export default function ArtLab() {
  const beats = Array.from({ length: WING_FRAMES }, (_, i) => (i / (WING_FRAMES - 1)) * 2 - 1)
  return (
    <main style={{ padding: 16, background: '#e8f0e2', minHeight: '100vh', overflow: 'auto', position: 'fixed', inset: 0 }}>
      <h1 style={{ margin: '0 0 12px' }}>Wing It: the birds</h1>
      {BIRDS.map((b, kind) => (
        <section key={b.name} style={{ marginBottom: 28 }}>
          <h2 style={{ margin: '0 0 8px' }}>
            {b.name} <small style={{ fontWeight: 400 }}>{BIRD_FACTS[kind].name}</small>
          </h2>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <img src={PHOTOS[`../assets/birds/${BIRD_FACTS[kind].photo.file}`]} alt="" width={368} height={276} style={{ borderRadius: 8 }} />
            <Big kind={kind} w={0} blink={false} scale={3} back="#bfe1ee" />
            <Big kind={kind} w={-1} blink={false} scale={3} back="#bfe1ee" />
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {beats.map((w) => (
              <Big key={w} kind={kind} w={w} blink={false} scale={1.3} back="#bfe1ee" />
            ))}
            <Big kind={kind} w={0} blink scale={1.3} back="#bfe1ee" />
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {BACKS.map((back) => (
              <Big key={back} kind={kind} w={0.3} blink={false} scale={0.6} back={back} />
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
