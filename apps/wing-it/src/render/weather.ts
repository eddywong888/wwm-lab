/**
 * Weather is looks only: it is drawn over the backdrop but behind the gates, birds,
 * pickups and foreground, and changes nothing about the flying.
 * In a race it goes with the course theme, so every device sees the same sky.
 */
import { WORLD_H } from '../game/course.ts'

type C = CanvasRenderingContext2D
const TAU = Math.PI * 2

/** 0 a clear morning, 1 rain, 2 dusk, 3 snow. */
export const WEATHER = ['clear', 'rain', 'dusk', 'snow'] as const

/**
 * Each course theme has its own sky, in the order of THEMES: Classic is clear, Tight squeeze is
 * rain, Roller coaster is dusk and Long glide is snow. A solo run, which has one theme, takes any of them.
 */
export function weatherFor(seed: number, theme: number, solo: boolean): number {
  return solo ? (seed >>> 3) % WEATHER.length : theme % WEATHER.length
}

/** A steady number between 0 and 1 for the `i`th drop, firefly, flake or bank of white. */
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

/**
 * `amount` runs from 0 at the start of the flight to 1 at its end: rain and snow begin light and
 * come down harder as the race goes on. `calm` (reduced motion) keeps the colour of the sky but
 * holds everything still.
 */
export function drawWeather(c: C, kind: number, camX: number, vw: number, time: number, calm: boolean, amount: number): void {
  const k = Math.max(0, Math.min(1, amount))
  if (kind === 1) {
    c.fillStyle = `rgba(38, 58, 92, ${(0.12 + 0.24 * k).toFixed(3)})`
    c.fillRect(0, 0, vw, WORLD_H)
    if (calm) return
    // A few thin drops to begin with; by the end it is coming down in sheets, and slanting.
    c.strokeStyle = `rgba(222, 236, 255, ${(0.38 + 0.22 * k).toFixed(3)})`
    c.lineWidth = 1.2 + 0.7 * k
    c.lineCap = 'round'
    c.beginPath()
    const w = vw + 160
    const drops = Math.round(26 + 190 * k * k)
    const slant = 4 + 9 * k
    const long = 18 + 16 * k
    for (let i = 0; i < drops; i++) {
      const speed = 760 + spot(i, 1) * 380 + 260 * k
      const x = wrap(spot(i, 2) * w - time * (110 + 160 * k) - camX * 0.4, w) - 60
      const y = wrap(spot(i, 3) * (WORLD_H + 60) + time * speed, WORLD_H + 60) - 30
      c.moveTo(x, y)
      c.lineTo(x - slant, y + long)
    }
    c.stroke()
  } else if (kind === 2) {
    const g = c.createLinearGradient(0, 0, 0, WORLD_H)
    // The place under this sky is already lit for evening, so the wash is light and deepens as the sun goes.
    g.addColorStop(0, `rgba(34, 22, 84, ${(0.12 + 0.34 * k).toFixed(3)})`)
    g.addColorStop(0.55, `rgba(84, 36, 96, ${(0.06 + 0.22 * k).toFixed(3)})`)
    g.addColorStop(1, `rgba(210, 90, 50, ${(0.04 + 0.12 * k).toFixed(3)})`)
    c.fillStyle = g
    c.fillRect(0, 0, vw, WORLD_H)
    // Fireflies come out low over the shore, more of them as it darkens.
    const w = vw + 80
    const t = calm ? 0 : time
    for (let i = 0; i < Math.round(6 + 16 * k); i++) {
      const x = wrap(spot(i, 4) * w - camX * 0.55 + Math.sin(t * 0.7 + i) * 18, w) - 40
      const y = 500 + spot(i, 5) * 130 + Math.sin(t * 0.9 + i * 2.3) * 14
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
    // A cold, pale sky that whitens as the snow thickens.
    const g = c.createLinearGradient(0, 0, 0, WORLD_H)
    g.addColorStop(0, `rgba(170, 196, 226, ${(0.26 + 0.14 * k).toFixed(3)})`)
    g.addColorStop(1, `rgba(240, 246, 252, ${(0.12 + 0.16 * k).toFixed(3)})`)
    c.fillStyle = g
    c.fillRect(0, 0, vw, WORLD_H)
    // White settling low over the river, more of it as the race goes on.
    const bank = mistBank()
    const bw = vw + 920
    const t = calm ? 0 : time
    c.globalAlpha = 0.2 + 0.4 * k
    for (let i = 0; i < 5; i++) {
      const rx = 260 + spot(i, 6) * 200
      const x = wrap(spot(i, 7) * bw - camX * 0.7 - t * (8 + spot(i, 8) * 10), bw) - 460
      c.drawImage(bank, x - rx, 560 + spot(i, 9) * 90 - rx * 0.26, rx * 2, rx * 0.52)
    }
    c.globalAlpha = 1
    // Flakes: a few drifting down at first, a thick fall blown sideways by the end.
    const w = vw + 120
    const flakes = Math.round(34 + 210 * k * k)
    c.fillStyle = 'rgba(255, 255, 255, 0.9)'
    c.beginPath()
    for (let i = 0; i < flakes; i++) {
      const size = 1.4 + spot(i, 10) * 2.4
      const fall = 70 + spot(i, 11) * 80 + 90 * k
      const x = wrap(spot(i, 12) * w - t * (20 + 110 * k) - camX * 0.45 + Math.sin(t * 1.3 + i) * 12, w) - 40
      const y = wrap(spot(i, 13) * (WORLD_H + 40) + t * fall, WORLD_H + 40) - 20
      c.moveTo(x + size, y)
      c.arc(x, y, size, 0, TAU)
    }
    c.fill()
  }
}
