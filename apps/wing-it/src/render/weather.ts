/**
 * Weather is looks only: it is drawn over the backdrop but behind the gates, birds,
 * pickups and foreground, and changes nothing about the flying.
 * It comes from the course's seed, so every device in a race sees the same sky.
 */
import { WORLD_H } from '../game/course.ts'

type C = CanvasRenderingContext2D
const TAU = Math.PI * 2

/** 0 a clear morning, 1 rain, 2 dusk, 3 mist. */
export const WEATHER = ['clear', 'rain', 'dusk', 'mist'] as const

/** Half of all races are clear; the rest share the other skies. */
export function weatherFor(seed: number): number {
  return [0, 1, 0, 2, 0, 3][(seed >>> 3) % 6]
}

/** A steady number between 0 and 1 for the `i`th drop, firefly or bank of mist. */
const spot = (i: number, salt: number): number => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}

const wrap = (v: number, size: number): number => ((v % size) + size) % size

let bankSprite: HTMLCanvasElement | null = null

/** One soft bank of mist, painted once and stretched to size, which is far cheaper than a new gradient per bank per frame. */
function mistBank(): HTMLCanvasElement {
  if (bankSprite) return bankSprite
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 128
  const c = cv.getContext('2d') as C
  c.scale(1, 0.5)
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(240, 246, 236, 0.62)')
  g.addColorStop(1, 'rgba(240, 246, 236, 0)')
  c.fillStyle = g
  c.fillRect(0, 0, 256, 256)
  bankSprite = cv
  return cv
}

/** `calm` (reduced motion) keeps the colour of the sky but holds everything still. */
export function drawWeather(c: C, kind: number, camX: number, vw: number, time: number, calm: boolean): void {
  if (kind === 1) {
    c.fillStyle = 'rgba(38, 58, 92, 0.24)'
    c.fillRect(0, 0, vw, WORLD_H)
    if (calm) return
    c.strokeStyle = 'rgba(222, 236, 255, 0.5)'
    c.lineWidth = 1.5
    c.lineCap = 'round'
    c.beginPath()
    const w = vw + 120
    for (let i = 0; i < 80; i++) {
      const speed = 820 + spot(i, 1) * 380
      const x = wrap(spot(i, 2) * w - time * 150 - camX * 0.4, w) - 40
      const y = wrap(spot(i, 3) * (WORLD_H + 60) + time * speed, WORLD_H + 60) - 30
      c.moveTo(x, y)
      c.lineTo(x - 5, y + 24)
    }
    c.stroke()
  } else if (kind === 2) {
    const g = c.createLinearGradient(0, 0, 0, WORLD_H)
    g.addColorStop(0, 'rgba(34, 22, 84, 0.6)')
    g.addColorStop(0.55, 'rgba(84, 36, 96, 0.38)')
    g.addColorStop(1, 'rgba(210, 90, 50, 0.26)')
    c.fillStyle = g
    c.fillRect(0, 0, vw, WORLD_H)
    // Fireflies come out over the river.
    const w = vw + 80
    const t = calm ? 0 : time
    for (let i = 0; i < 26; i++) {
      const x = wrap(spot(i, 4) * w - camX * 0.55 + Math.sin(t * 0.7 + i) * 18, w) - 40
      const y = 300 + spot(i, 5) * 330 + Math.sin(t * 0.9 + i * 2.3) * 14
      const glow = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + i * 1.7))
      c.fillStyle = `rgba(255, 236, 140, ${(0.2 * glow).toFixed(3)})`
      c.beginPath()
      c.arc(x, y, 9, 0, TAU)
      c.fill()
      c.fillStyle = `rgba(255, 250, 200, ${(0.9 * glow).toFixed(3)})`
      c.beginPath()
      c.arc(x, y, 2.4, 0, TAU)
      c.fill()
    }
  } else if (kind === 3) {
    c.fillStyle = 'rgba(232, 240, 226, 0.22)'
    c.fillRect(0, 0, vw, WORLD_H)
    // Banks of mist drifting through, thickest low down.
    // The margin is wider than the biggest bank, so none is on screen when it wraps round.
    const w = vw + 920
    const t = calm ? 0 : time
    const bank = mistBank()
    for (let i = 0; i < 7; i++) {
      const rx = 240 + spot(i, 6) * 200
      const x = wrap(spot(i, 7) * w - camX * 0.7 - t * (10 + spot(i, 8) * 14), w) - 460
      const y = 230 + spot(i, 9) * 360
      c.drawImage(bank, x - rx, y - rx * 0.26, rx * 2, rx * 0.52)
    }
  }
}
