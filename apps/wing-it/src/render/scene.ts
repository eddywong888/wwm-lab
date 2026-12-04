/**
 * The backdrop: a lowland rainforest at dawn, drawn entirely in code.
 *
 * The parts that never change (mountains, hills, canopy, the far riverbank with its stilt house, the
 * near bank, the leaves along the top) are painted once into wide strips that repeat sideways. Each
 * strip scrolls at its own speed to give depth. The sky, sun, river, mist, smoke and small
 * creatures are drawn fresh every frame.
 */
import { GROUND_Y, WORLD_H } from '../game/course.ts'
import { seeded } from '../game/rng.ts'

type C = CanvasRenderingContext2D
const TAU = Math.PI * 2

interface Strip {
  canvas: HTMLCanvasElement
  /** Width of one repeat, in world units. */
  w: number
  y: number
  h: number
  /** How fast it scrolls compared with the gates (1 = same speed). */
  par: number
}

type Rgb = [number, number, number]
const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mix = (a: Rgb, b: Rgb, t: number): string =>
  `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`

// Sky colours at first light and in full morning: top, middle, horizon.
const SKY_DAWN = [hex('#2f3f74'), hex('#c9738a'), hex('#ffc592')]
const SKY_DAY = [hex('#3f93d6'), hex('#9fd3ee'), hex('#fff0c6')]
const SUN_DAWN = hex('#ffa46b')
const SUN_DAY = hex('#fff6cf')
const RIVER_TOP = 600

function makeStrip(w: number, y: number, h: number, par: number, px: number, paint: (c: C) => void): Strip {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * px))
  canvas.height = Math.max(1, Math.round(h * px))
  const c = canvas.getContext('2d') as C
  c.scale(canvas.width / w, canvas.height / h)
  c.translate(0, -y)
  paint(c)
  return { canvas, w, y, h, par }
}

/** A wavy line that joins up with itself at the ends, so a strip can repeat without a seam. */
function ridge(rand: () => number, w: number, base: number, waves: [number, number][]): (x: number) => number {
  const terms = waves.map(([k, amp]) => ({ k, amp, ph: rand() * TAU }))
  return (x) => {
    let y = base
    for (const t of terms) y += Math.sin((x / w) * TAU * t.k + t.ph) * t.amp
    return y
  }
}

function fillBelow(c: C, w: number, line: (x: number) => number, bottom: number, paint: string | CanvasGradient, stepX = 6): void {
  c.beginPath()
  c.moveTo(0, bottom)
  for (let x = 0; x <= w; x += stepX) c.lineTo(x, line(x))
  c.lineTo(w, line(w))
  c.lineTo(w, bottom)
  c.closePath()
  c.fillStyle = paint
  c.fill()
}

function blob(c: C, x: number, y: number, r: number, color: string, alpha = 1): void {
  c.globalAlpha = alpha
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = color
  c.fill()
  c.globalAlpha = 1
}

/** Draws something that may hang over the strip's edge a second time on the other side. */
function wrapped(c: C, w: number, x: number, reach: number, draw: () => void): void {
  draw()
  for (const dx of x < reach ? [w] : x > w - reach ? [-w] : []) {
    c.save()
    c.translate(dx, 0)
    draw()
    c.restore()
  }
}

function paintMountains(c: C, w: number, rand: () => number): void {
  const far = ridge(rand, w, 420, [[2, 34], [5, 18], [11, 9], [23, 4]])
  // One great peak with a broken, rocky crown.
  const peak = (x: number) => {
    const d = (x - w * 0.62) / 190
    const lift = Math.exp(-d * d) * 150
    return far(x) - lift - (lift / 150) * Math.abs(Math.sin(x * 0.11) * 9 + Math.sin(x * 0.29) * 5)
  }
  let g = c.createLinearGradient(0, 250, 0, 560)
  g.addColorStop(0, '#59669f')
  g.addColorStop(1, '#dcbcc4')
  fillBelow(c, w, peak, 620, g, 3)
  const near = ridge(rand, w, 478, [[3, 26], [7, 13], [13, 7], [29, 3]])
  g = c.createLinearGradient(0, 430, 0, 600)
  g.addColorStop(0, '#4b7f96')
  g.addColorStop(1, '#c2d6cb')
  fillBelow(c, w, near, 620, g, 3)
}

/** A rounded tree crown, lit from the upper right where the sun is. */
function crown(c: C, x: number, y: number, r: number, dark: string, mid: string, light: string): void {
  blob(c, x, y, r, dark)
  blob(c, x + r * 0.2, y - r * 0.22, r * 0.72, mid, 0.85)
  blob(c, x + r * 0.42, y - r * 0.45, r * 0.34, light, 0.6)
}

function tallTree(c: C, x: number, groundY: number, height: number, r: number, trunk: string, colors: [string, string, string]): void {
  c.strokeStyle = trunk
  c.lineWidth = Math.max(1.5, r * 0.16)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x, groundY)
  c.lineTo(x + r * 0.1, groundY - height)
  c.stroke()
  // Rainforest giants carry a wide, flat-topped umbrella of leaves.
  const top = groundY - height
  crown(c, x - r * 0.9, top + r * 0.2, r * 0.75, ...colors)
  crown(c, x + r * 0.95, top + r * 0.15, r * 0.8, ...colors)
  crown(c, x, top - r * 0.25, r, ...colors)
}

function palm(c: C, x: number, groundY: number, height: number, lean: number, color: string): void {
  c.strokeStyle = color
  c.lineCap = 'round'
  c.lineWidth = 3.2
  c.beginPath()
  c.moveTo(x, groundY)
  c.quadraticCurveTo(x + lean * 0.2, groundY - height * 0.6, x + lean, groundY - height)
  c.stroke()
  const tx = x + lean
  const ty = groundY - height
  c.lineWidth = 2.6
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.08 - (i / 8) * Math.PI * 0.84
    const len = 26 + (i % 3) * 5
    const ex = tx + Math.cos(a) * len
    const ey = ty + Math.sin(a) * len * 0.55 + len * 0.42
    c.beginPath()
    c.moveTo(tx, ty)
    c.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.75, ex, ey)
    c.stroke()
  }
}

function paintFarHills(c: C, w: number, rand: () => number): void {
  const line = ridge(rand, w, 505, [[2, 24], [5, 13], [9, 6]])
  const g = c.createLinearGradient(0, 440, 0, 620)
  g.addColorStop(0, '#3f8578')
  g.addColorStop(1, '#93c4b1')
  fillBelow(c, w, line, 630, g)
  for (let x = 0; x < w; x += 9 + rand() * 9) {
    const r = 8 + rand() * 9
    const y = line(x) + r * 0.25
    wrapped(c, w, x, 30, () => crown(c, x, y, r, '#3a7d72', '#4e9483', '#7fbda2'))
  }
  for (let i = 0; i < 16; i++) {
    const x = rand() * w
    const hgt = 26 + rand() * 30
    const r = 9 + rand() * 6
    wrapped(c, w, x, 40, () => tallTree(c, x, line(x) + 4, hgt, r, 'rgba(214,224,205,0.55)', ['#34766c', '#4a8f80', '#84c2a6']))
  }
}

function paintCanopy(c: C, w: number, rand: () => number): void {
  const line = ridge(rand, w, 552, [[2, 22], [5, 14], [9, 7]])
  fillBelow(c, w, (x) => line(x) + 8, 670, '#164a3a')
  // Tall trees standing clear of the canopy, pale trunks catching the light.
  for (let i = 0; i < 11; i++) {
    const x = rand() * w
    const hgt = 46 + rand() * 54
    const r = 15 + rand() * 9
    wrapped(c, w, x, 60, () => tallTree(c, x, line(x) + 12, hgt, r, 'rgba(206,196,160,0.8)', ['#17503d', '#27704f', '#5fae6f']))
  }
  for (let i = 0; i < 6; i++) {
    const x = rand() * w
    const lean = (rand() - 0.5) * 26
    const hgt = 44 + rand() * 26
    wrapped(c, w, x, 60, () => palm(c, x, line(x) + 12, hgt, lean, '#123f31'))
  }
  for (let x = 0; x < w; x += 11 + rand() * 12) {
    const r = 13 + rand() * 14
    const y = line(x) + r * 0.3
    wrapped(c, w, x, 44, () => crown(c, x, y, r, '#164a3a', '#22684b', '#4fa167'))
  }
  // A second, lower row gives the canopy some depth.
  for (let x = 0; x < w; x += 16 + rand() * 16) {
    const r = 14 + rand() * 12
    const y = line(x) + 34 + rand() * 18
    wrapped(c, w, x, 44, () => crown(c, x, y, r, '#124233', '#1c5c43', '#3f8f5c'))
  }
}

/** A kampung house on stilts over the water, with a ladder, a jetty and a boat. */
function stiltHouse(c: C, x: number, floorY: number, s: number, lit: boolean): void {
  const wood = '#8b5a33'
  const dark = '#3d2a1c'
  c.save()
  c.translate(x, floorY)
  c.scale(s, s)
  c.strokeStyle = dark
  c.lineCap = 'round'
  c.lineWidth = 3
  for (const px of [-34, -12, 12, 34]) {
    c.beginPath()
    c.moveTo(px, 0)
    c.lineTo(px, 46)
    c.stroke()
  }
  // Jetty
  c.lineWidth = 2.4
  for (const px of [52, 74, 96]) {
    c.beginPath()
    c.moveTo(px, 18)
    c.lineTo(px, 46)
    c.stroke()
  }
  c.fillStyle = '#a9794a'
  c.fillRect(40, 15, 62, 4)
  // Ladder
  c.lineWidth = 1.6
  c.beginPath()
  c.moveTo(38, 0)
  c.lineTo(46, 16)
  c.moveTo(32, 0)
  c.lineTo(40, 16)
  for (let i = 1; i < 4; i++) {
    c.moveTo(32 + i * 2, i * 4)
    c.lineTo(38 + i * 2, i * 4)
  }
  c.stroke()
  // Walls of woven panels
  c.fillStyle = wood
  c.fillRect(-40, -30, 80, 30)
  c.fillStyle = 'rgba(61,42,28,0.35)'
  for (let i = -36; i < 40; i += 8) c.fillRect(i, -30, 1.2, 30)
  c.fillStyle = dark
  c.fillRect(-44, -2, 88, 4)
  // Window and door glow while it is still early.
  c.fillStyle = lit ? '#ffd45e' : '#5a3d28'
  c.fillRect(-28, -22, 13, 12)
  c.fillRect(6, -24, 12, 22)
  c.fillStyle = dark
  c.fillRect(-22, -22, 1.2, 12)
  // Steep thatched roof with upturned gable ends.
  c.beginPath()
  c.moveTo(-52, -28)
  c.quadraticCurveTo(-26, -40, -6, -70)
  c.lineTo(6, -70)
  c.quadraticCurveTo(26, -40, 52, -28)
  c.closePath()
  c.fillStyle = '#5c4630'
  c.fill()
  c.strokeStyle = '#3a2b1d'
  c.lineWidth = 1.2
  for (let i = -3; i <= 3; i++) {
    c.beginPath()
    c.moveTo(i * 2, -68)
    c.quadraticCurveTo(i * 9, -44, i * 15, -30)
    c.stroke()
  }
  c.strokeStyle = dark
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(-6, -70)
  c.lineTo(-11, -79)
  c.moveTo(6, -70)
  c.lineTo(11, -79)
  c.stroke()
  // Sampan
  c.beginPath()
  c.moveTo(108, 36)
  c.quadraticCurveTo(134, 48, 164, 34)
  c.lineTo(158, 42)
  c.quadraticCurveTo(134, 50, 114, 42)
  c.closePath()
  c.fillStyle = '#3a2a22'
  c.fill()
  c.fillStyle = '#e03a4e'
  c.fillRect(120, 39, 34, 1.8)
  c.restore()
}

function bananaPlant(c: C, x: number, y: number, s: number): void {
  c.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.5 + (i - 2.5) * 0.42
    const len = (20 + (i % 2) * 6) * s
    c.strokeStyle = i % 2 ? '#2f7d4a' : '#3f9a57'
    c.lineWidth = 6 * s
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len, x + Math.cos(a) * len * 1.2, y + Math.sin(a) * len * 0.7)
    c.stroke()
  }
}

/** Where the cooking smoke rises from, in the far bank strip's own coordinates. */
const HOUSE_X = 760
const HOUSE_FLOOR_Y = 578
const SMOKE = { x: HOUSE_X - 16, y: HOUSE_FLOOR_Y - 64 }

function paintFarBank(c: C, w: number, rand: () => number): void {
  const line = ridge(rand, w, 596, [[2, 5], [5, 3]])
  const g = c.createLinearGradient(0, 580, 0, 612)
  g.addColorStop(0, '#2c7a4f')
  g.addColorStop(1, '#17503a')
  // The bank is a thin band of land; the river shows below it.
  c.beginPath()
  c.moveTo(0, line(0))
  for (let x = 0; x <= w; x += 8) c.lineTo(x, line(x))
  for (let x = w; x >= 0; x -= 8) c.lineTo(x, line(x) + 9 + Math.sin(x * 0.02) * 2)
  c.closePath()
  c.fillStyle = g
  c.fill()
  // The bank is cut away where the house stands over the water.
  for (let i = 0; i < 9; i++) {
    const x = rand() * w
    if (Math.abs(x - HOUSE_X) < 190) continue
    const lean = (rand() - 0.5) * 30
    const hgt = 56 + rand() * 30
    wrapped(c, w, x, 70, () => palm(c, x, line(x) + 3, hgt, lean, '#1d5a41'))
  }
  for (let i = 0; i < 14; i++) {
    const x = rand() * w
    if (Math.abs(x - HOUSE_X - 40) < 150) continue
    const s = 0.7 + rand() * 0.5
    wrapped(c, w, x, 40, () => bananaPlant(c, x, line(x) + 4, s))
  }
  // Reeds at the water's edge.
  c.strokeStyle = '#3f8f58'
  c.lineWidth = 1.4
  for (let x = 0; x < w; x += 5 + rand() * 9) {
    if (Math.abs(x - HOUSE_X - 30) < 130) continue
    const y = line(x) + 8
    c.beginPath()
    c.moveTo(x, y + 3)
    c.lineTo(x + (rand() - 0.5) * 5, y - 6 - rand() * 9)
    c.stroke()
  }
  stiltHouse(c, HOUSE_X, HOUSE_FLOOR_Y, 1, true)
  stiltHouse(c, HOUSE_X + 1250, HOUSE_FLOOR_Y + 6, 0.72, false)
}

function paintNearBank(c: C, w: number, rand: () => number): void {
  const g = c.createLinearGradient(0, GROUND_Y, 0, WORLD_H)
  g.addColorStop(0, '#6b4a2f')
  g.addColorStop(0.5, '#4a3222')
  g.addColorStop(1, '#2b1d16')
  c.fillStyle = g
  c.fillRect(0, GROUND_Y, w, WORLD_H - GROUND_Y)
  // Roots and stones in the earth.
  for (let i = 0; i < 60; i++) {
    const x = rand() * w
    const y = GROUND_Y + 16 + rand() * 50
    c.fillStyle = rand() < 0.5 ? 'rgba(34,22,16,0.5)' : 'rgba(150,110,74,0.35)'
    c.beginPath()
    c.ellipse(x, y, 3 + rand() * 9, 1.6 + rand() * 3, 0, 0, TAU)
    c.fill()
  }
  // Turf along the top edge.
  c.fillStyle = '#2f8b47'
  c.fillRect(0, GROUND_Y - 1, w, 10)
  c.fillStyle = '#1f6a3a'
  c.fillRect(0, GROUND_Y + 7, w, 3)
  c.fillStyle = '#7fd067'
  c.fillRect(0, GROUND_Y - 1, w, 2.4)
  c.lineCap = 'round'
  for (let x = 0; x < w; x += 6 + rand() * 8) {
    c.strokeStyle = rand() < 0.5 ? '#3fa457' : '#2f8b47'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(x, GROUND_Y + 2)
    c.lineTo(x + (rand() - 0.5) * 5, GROUND_Y - 3 - rand() * 4)
    c.stroke()
  }
  for (let i = 0; i < 22; i++) {
    const x = 10 + rand() * (w - 20)
    blob(c, x, GROUND_Y + 2.5, 2.4, rand() < 0.6 ? '#e03a4e' : '#ffd45e')
    blob(c, x, GROUND_Y + 2.5, 0.9, '#fff3c4')
  }
}

/** Leaves along the top of the screen that the gate trunks appear to hang from. */
function paintTopLeaves(c: C, w: number, rand: () => number): void {
  for (let x = 0; x < w; x += 10 + rand() * 12) {
    const r = 16 + rand() * 16
    const y = -6 + rand() * 20
    wrapped(c, w, x, 40, () => blob(c, x, y, r, '#0f3b30'))
  }
  for (let x = 0; x < w; x += 14 + rand() * 18) {
    const r = 8 + rand() * 9
    const y = 6 + rand() * 26
    wrapped(c, w, x, 30, () => crown(c, x, y, r, '#134a37', '#1b5f44', '#2c8052'))
  }
}

/** Dark fronds very close to the eye, sweeping past below the riverbank. */
function paintFronds(c: C, w: number, rand: () => number): void {
  c.lineCap = 'round'
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.2 + rand() * 0.6) * (w / 9)
    const tall = 46 + rand() * 34
    wrapped(c, w, x, 110, () => {
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI * 0.5 + (k - 3) * 0.3
        const len = tall * (1 - Math.abs(k - 3) * 0.08)
        const ex = x + Math.cos(a) * len * 1.5
        const ey = WORLD_H + 14 + Math.sin(a) * len
        const mx = x + Math.cos(a) * len * 0.7
        const my = WORLD_H + 14 + Math.sin(a) * len * 1.25
        c.strokeStyle = '#0a2c23'
        c.lineWidth = 3
        c.beginPath()
        c.moveTo(x, WORLD_H + 14)
        c.quadraticCurveTo(mx, my, ex, ey)
        c.stroke()
        // Leaflets along each frond.
        c.lineWidth = 2
        for (let t = 0.25; t < 1; t += 0.11) {
          const bx = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * mx + t * t * ex
          const by = (1 - t) * (1 - t) * (WORLD_H + 14) + 2 * (1 - t) * t * my + t * t * ey
          const l = 9 * (1 - t) + 4
          c.beginPath()
          c.moveTo(bx - l * 0.5, by + l)
          c.lineTo(bx, by)
          c.lineTo(bx + l * 0.9, by + l * 0.8)
          c.stroke()
        }
      }
    })
  }
}

function paintMist(c: C, w: number, h: number, rand: () => number): void {
  for (let i = 0; i < 46; i++) {
    const x = rand() * w
    const y = h * (0.35 + rand() * 0.4)
    const rx = 60 + rand() * 130
    const ry = h * (0.12 + rand() * 0.16)
    wrapped(c, w, x, rx + 10, () => {
      const g = c.createRadialGradient(x, y, 0, x, y, rx)
      g.addColorStop(0, 'rgba(255,250,240,0.34)')
      g.addColorStop(1, 'rgba(255,250,240,0)')
      c.save()
      c.translate(x, y)
      c.scale(1, ry / rx)
      c.translate(-x, -y)
      c.fillStyle = g
      c.beginPath()
      c.arc(x, y, rx, 0, TAU)
      c.fill()
      c.restore()
    })
  }
}

function paintClouds(c: C, w: number, rand: () => number): void {
  for (let i = 0; i < 9; i++) {
    const x = rand() * w
    const y = 60 + rand() * 190
    const len = 120 + rand() * 220
    // Each cloud is a row of long, thin, soft-edged puffs.
    const puffs: [number, number, number, number][] = []
    for (let k = 0; k < 7; k++) puffs.push([(rand() - 0.5) * len, (rand() - 0.5) * 10, len * (0.25 + rand() * 0.3), 0.08 + rand() * 0.05])
    wrapped(c, w, x, len + 20, () => {
      for (const [ox, oy, rx, squash] of puffs) {
        c.save()
        c.translate(x + ox, y + oy)
        c.scale(1, squash)
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rx)
        g.addColorStop(0, 'rgba(255,244,232,0.5)')
        g.addColorStop(1, 'rgba(255,244,232,0)')
        c.fillStyle = g
        c.beginPath()
        c.arc(0, 0, rx, 0, TAU)
        c.fill()
        c.restore()
      }
    })
  }
}

interface Mote {
  x: number
  y: number
  a: number
  b: number
}

export class Scene {
  private strips: Record<'clouds' | 'mountains' | 'hills' | 'canopy' | 'farBank' | 'nearBank' | 'top' | 'fronds' | 'mist', Strip>
  private readonly leaves: Mote[] = []
  private readonly flies: Mote[] = []
  private readonly vines: Mote[] = []
  private readonly glints: Mote[] = []
  /** A flock crossing the sky: when it set off and which way it is going. */
  private flock = { start: -100, dir: 1, y: 180, n: 6 }
  readonly calm: boolean

  constructor(px: number, calm: boolean) {
    this.calm = calm
    // The art always uses the same seed, so the forest looks the same on every device.
    const r = seeded(20261204)
    this.strips = {
      clouds: makeStrip(1500, 30, 250, 0.015, px * 0.5, (c) => paintClouds(c, 1500, r)),
      mountains: makeStrip(1500, 230, 390, 0.05, px * 0.7, (c) => paintMountains(c, 1500, r)),
      hills: makeStrip(1700, 430, 200, 0.12, px * 0.8, (c) => paintFarHills(c, 1700, r)),
      canopy: makeStrip(1900, 420, 250, 0.26, px, (c) => paintCanopy(c, 1900, r)),
      farBank: makeStrip(2500, 480, 150, 0.42, px, (c) => paintFarBank(c, 2500, r)),
      nearBank: makeStrip(1200, GROUND_Y - 12, WORLD_H - GROUND_Y + 12, 1, px, (c) => paintNearBank(c, 1200, r)),
      top: makeStrip(1300, 0, 60, 1, px, (c) => paintTopLeaves(c, 1300, r)),
      fronds: makeStrip(1600, 600, 120, 1.35, px, (c) => paintFronds(c, 1600, r)),
      mist: makeStrip(1100, 0, 130, 1, px * 0.4, (c) => paintMist(c, 1100, 130, r)),
    }
    const m = seeded(77)
    for (let i = 0; i < 9; i++) this.leaves.push({ x: m(), y: m(), a: m() * TAU, b: m() })
    for (let i = 0; i < 16; i++) this.flies.push({ x: m(), y: m(), a: m() * TAU, b: 0.5 + m() })
    for (let i = 0; i < 13; i++) this.vines.push({ x: m() * 1300, y: 26 + m() * 44, a: m() * TAU, b: 0.6 + m() * 0.8 })
    for (let i = 0; i < 46; i++) this.glints.push({ x: m() * 1400, y: m(), a: m() * TAU, b: 8 + m() * 22 })
  }

  private strip(c: C, s: Strip, camX: number, viewW: number, drift = 0, y = s.y, alpha = 1): void {
    let x = -(((camX * s.par + drift) % s.w) + s.w) % s.w
    if (alpha !== 1) c.globalAlpha = alpha
    for (; x < viewW; x += s.w) c.drawImage(s.canvas, x, y, s.w + 0.5, s.h)
    if (alpha !== 1) c.globalAlpha = 1
  }

  /**
   * Everything behind the gates and birds. The context is in world units with the camera at
   * `camX`. `day` runs from 0 (first light) to 1 (full morning); `time` is seconds.
   */
  drawBack(c: C, camX: number, viewW: number, day: number, time: number): void {
    const t = this.calm ? 0 : time
    const d = Math.max(0, Math.min(1, day))
    const sky = c.createLinearGradient(0, 0, 0, RIVER_TOP)
    sky.addColorStop(0, mix(SKY_DAWN[0], SKY_DAY[0], d))
    sky.addColorStop(0.55, mix(SKY_DAWN[1], SKY_DAY[1], d))
    sky.addColorStop(1, mix(SKY_DAWN[2], SKY_DAY[2], d))
    c.fillStyle = sky
    c.fillRect(0, 0, viewW, RIVER_TOP + 4)

    // The sun climbs out from behind the mountains as the race goes on.
    const sunX = viewW * 0.7
    const sunY = 452 - d * 300
    const glow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 330)
    glow.addColorStop(0, `rgba(255,236,190,${0.75 - d * 0.25})`)
    glow.addColorStop(0.25, `rgba(255,200,150,${0.32 - d * 0.14})`)
    glow.addColorStop(1, 'rgba(255,200,150,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, viewW, RIVER_TOP)
    c.fillStyle = mix(SUN_DAWN, SUN_DAY, d)
    c.beginPath()
    c.arc(sunX, sunY, 36, 0, TAU)
    c.fill()

    this.strip(c, this.strips.clouds, camX, viewW, t * 4, this.strips.clouds.y, 0.9)
    this.drawFlock(c, viewW, time)
    this.strip(c, this.strips.mountains, camX, viewW)
    this.strip(c, this.strips.mist, camX * 0.07, viewW, t * 5, 430, 0.95 - d * 0.4)
    this.strip(c, this.strips.hills, camX, viewW)
    this.strip(c, this.strips.mist, camX * 0.16, viewW, 400 + t * 9, 500, 0.9 - d * 0.45)
    this.strip(c, this.strips.canopy, camX, viewW)

    this.drawRiver(c, camX, viewW, d, time, sunX)
    this.strip(c, this.strips.farBank, camX, viewW)
    this.drawSmoke(c, camX, viewW, time)
    this.strip(c, this.strips.mist, camX * 0.42, viewW, 700 + t * 14, 548, 0.6 - d * 0.35)

    // The whole view is warmer at first light.
    c.fillStyle = `rgba(255,140,100,${0.2 * (1 - d)})`
    c.fillRect(0, 0, viewW, GROUND_Y)
    this.drawFireflies(c, viewW, d, time)
  }

  /** Everything in front of the gates and birds. */
  drawFront(c: C, camX: number, viewW: number, time: number): void {
    this.strip(c, this.strips.nearBank, camX, viewW)
    this.strip(c, this.strips.top, camX, viewW)
    this.drawVines(c, camX, viewW, time)
    this.drawLeaves(c, camX, viewW, time)
    this.strip(c, this.strips.fronds, camX, viewW)
  }

  private drawRiver(c: C, camX: number, viewW: number, d: number, time: number, sunX: number): void {
    const g = c.createLinearGradient(0, RIVER_TOP, 0, GROUND_Y)
    g.addColorStop(0, mix(hex('#e9a98e'), hex('#bfe6e6'), d))
    g.addColorStop(0.35, mix(hex('#3f8f8d'), hex('#35a6a0'), d))
    g.addColorStop(1, '#0f5d63')
    c.fillStyle = g
    c.fillRect(0, RIVER_TOP, viewW, GROUND_Y - RIVER_TOP + 2)
    // The sun's path on the water.
    for (let i = 0; i < 9; i++) {
      const y = RIVER_TOP + 5 + i * 5
      const wob = this.calm ? 0 : Math.sin(time * 1.6 + i * 1.3) * 7
      const half = 16 + i * 5
      c.fillStyle = `rgba(255,232,180,${0.55 - i * 0.045})`
      c.fillRect(sunX - half + wob, y, half * 2, 1.8)
    }
    // Small glints that slide by with the current.
    const off = camX * 0.46
    for (const m of this.glints) {
      const x = ((((m.x - off) % 1400) + 1400) % 1400) - 60
      if (x > viewW) continue
      const y = RIVER_TOP + 6 + m.y * (GROUND_Y - RIVER_TOP - 10)
      const a = this.calm ? 0.28 : 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(time * 2.2 + m.a))
      c.fillStyle = `rgba(255,255,255,${a})`
      c.fillRect(x, y, m.b, 1.4)
    }
  }

  private drawSmoke(c: C, camX: number, viewW: number, time: number): void {
    const s = this.strips.farBank
    const x0 = -(((camX * s.par) % s.w) + s.w) % s.w
    for (let base = x0; base < viewW; base += s.w) {
      const sx = base + SMOKE.x
      if (sx < -80 || sx > viewW + 80) continue
      for (let i = 0; i < 7; i++) {
        const age = this.calm ? i / 7 : (time * 0.16 + i / 7) % 1
        const x = sx + age * 34 + Math.sin(age * 5 + i) * 6
        const y = SMOKE.y - age * 92
        c.fillStyle = `rgba(245,240,232,${0.36 * (1 - age)})`
        c.beginPath()
        c.arc(x, y, 4 + age * 15, 0, TAU)
        c.fill()
      }
    }
  }

  private drawFlock(c: C, viewW: number, time: number): void {
    if (this.calm) return
    const f = this.flock
    const age = time - f.start
    const span = viewW + 300
    if (age * 46 > span) {
      // Set the next flock off after a pause, from either side.
      f.start = time + 4 + ((time * 7.3) % 6)
      f.dir = Math.floor(time) % 2 === 0 ? 1 : -1
      f.y = 110 + ((time * 37) % 150)
      f.n = 5 + (Math.floor(time * 3) % 4)
      return
    }
    if (age < 0) return
    const lead = f.dir > 0 ? -150 + age * 46 : viewW + 150 - age * 46
    c.strokeStyle = 'rgba(30,40,70,0.55)'
    c.lineWidth = 1.6
    c.lineCap = 'round'
    for (let i = 0; i < f.n; i++) {
      const row = Math.ceil(i / 2)
      const side = i % 2 === 0 ? 1 : -1
      const x = lead - f.dir * row * 17
      const y = f.y + side * row * 9 + Math.sin(time * 1.3 + i) * 2
      const flap = Math.sin(time * 9 + i * 1.7) * 3.5
      c.beginPath()
      c.moveTo(x - 6, y - flap)
      c.lineTo(x, y)
      c.lineTo(x + 6, y - flap)
      c.stroke()
    }
  }

  private drawFireflies(c: C, viewW: number, d: number, time: number): void {
    const strength = Math.pow(1 - d, 2)
    if (this.calm || strength < 0.03) return
    for (const m of this.flies) {
      const x = ((m.x * viewW + Math.sin(time * 0.4 * m.b + m.a) * 40 + viewW) % viewW)
      const y = 500 + m.y * 130 + Math.cos(time * 0.5 * m.b + m.a * 2) * 14
      const tw = 0.5 + 0.5 * Math.sin(time * 2.6 * m.b + m.a)
      const a = strength * tw
      c.fillStyle = `rgba(255,236,140,${a * 0.28})`
      c.beginPath()
      c.arc(x, y, 6, 0, TAU)
      c.fill()
      c.fillStyle = `rgba(255,250,200,${a})`
      c.beginPath()
      c.arc(x, y, 1.7, 0, TAU)
      c.fill()
    }
  }

  private drawVines(c: C, camX: number, viewW: number, time: number): void {
    const w = this.strips.top.w
    c.lineCap = 'round'
    for (const v of this.vines) {
      const x = ((((v.x - camX) % w) + w) % w) - 40
      if (x > viewW + 20) continue
      const sway = this.calm ? 0 : Math.sin(time * 1.1 * v.b + v.a) * 7
      c.strokeStyle = '#17543d'
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(x, 8)
      c.quadraticCurveTo(x + sway * 0.4, 8 + v.y * 0.6, x + sway, 8 + v.y)
      c.stroke()
      c.fillStyle = '#3f9a5f'
      c.beginPath()
      c.ellipse(x + sway, 10 + v.y, 3.4, 5.2, sway * 0.04, 0, TAU)
      c.fill()
    }
  }

  private drawLeaves(c: C, camX: number, viewW: number, time: number): void {
    if (this.calm) return
    const colors = ['#e9b53c', '#cf7a2c', '#7fbf4f']
    this.leaves.forEach((m, i) => {
      const span = viewW + 80
      const x = (((m.x * span - camX * 0.9 - time * 22 * (0.6 + m.b)) % span) + span) % span - 40
      const fall = (m.y + time * 0.035 * (0.6 + m.b)) % 1
      const y = 40 + fall * (GROUND_Y - 60) + Math.sin(time * 1.4 + m.a) * 10
      c.save()
      c.translate(x, y)
      c.rotate(time * (0.8 + m.b) + m.a)
      c.fillStyle = colors[i % colors.length]
      c.beginPath()
      c.ellipse(0, 0, 5.2, 2.3, 0, 0, TAU)
      c.fill()
      c.restore()
    })
  }
}
