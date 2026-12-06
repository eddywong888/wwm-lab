/**
 * The backdrop, drawn entirely in code. This file holds the first place, a lowland rainforest at
 * dawn, and the machinery every place shares; the other places are in places.ts.
 *
 * The parts that never change (mountains, hills, canopy, the far riverbank with its stilt house, the
 * near bank, the leaves along the top) are painted once into wide strips that repeat sideways. Each
 * strip scrolls at its own speed to give depth. The sky, sun, river, mist, smoke and small
 * creatures are drawn fresh every frame.
 */
import { GROUND_Y, WORLD_H } from '../game/course.ts'
import { seeded } from '../game/rng.ts'

import { blob, crown, fillBelow, hex, makeStrip, mix, palm, ridge, stiltHouse, tallTree, wrapped, TAU } from './paint.ts'
import type { C, Strip } from './paint.ts'
import { OTHER_PLACES } from './places.ts'
import type { PlaceSpec } from './places.ts'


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

const FOREST: PlaceSpec = {
  name: 'Rainforest',
  skyStart: [hex('#2f3f74'), hex('#c9738a'), hex('#ffc592')],
  skyEnd: [hex('#3f93d6'), hex('#9fd3ee'), hex('#fff0c6')],
  sunStart: hex('#ffa46b'),
  sunEnd: hex('#fff6cf'),
  sunY: [452, 152],
  waterTop: 600,
  water: [hex('#e9a98e'), hex('#bfe6e6'), hex('#3f8f8d'), hex('#35a6a0'), '#0f5d63'],
  warm: 0.2,
  mist: 1,
  smoke: SMOKE,
  vines: '#17543d',
  leaves: ['#e9b53c', '#cf7a2c', '#7fbf4f'],
  fireflies: true,
  paint: { mountains: paintMountains, hills: paintFarHills, canopy: paintCanopy, farBank: paintFarBank, nearBank: paintNearBank, top: paintTopLeaves, fronds: paintFronds },
}

/** Every place a flight can pass through, in the order of the skies (render/weather.ts) and so of the course themes. */
export const PLACES: PlaceSpec[] = [FOREST, ...OTHER_PLACES]

type StripName = 'clouds' | 'mountains' | 'hills' | 'canopy' | 'farBank' | 'nearBank' | 'top' | 'fronds' | 'mist'

/** A copy of a strip with snow lying on everything in it, to fade in over the plain one. */
function frosted(s: Strip): Strip {
  const canvas = document.createElement('canvas')
  canvas.width = s.canvas.width
  canvas.height = s.canvas.height
  const c = canvas.getContext('2d') as C
  c.drawImage(s.canvas, 0, 0)
  c.globalCompositeOperation = 'source-atop'
  const g = c.createLinearGradient(0, 0, 0, canvas.height)
  g.addColorStop(0, 'rgba(250,252,255,0.92)')
  g.addColorStop(1, 'rgba(236,243,250,0.6)')
  c.fillStyle = g
  c.fillRect(0, 0, canvas.width, canvas.height)
  return { ...s, canvas }
}

/** A steady number between 0 and 1 for the `i`th ripple or splash. */
const spot = (i: number, salt: number): number => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}

export class Scene {
  private strips!: Record<StripName, Strip>
  /** Snow-covered copies of the land, made only for a place where it snows. */
  private frost: Partial<Record<StripName, Strip>> = {}
  private place = -1
  private spec: PlaceSpec = FOREST
  private readonly px: number
  private readonly leaves: Mote[] = []
  private readonly flies: Mote[] = []
  private readonly vines: Mote[] = []
  private readonly glints: Mote[] = []
  /** A flock crossing the sky: when it set off and which way it is going. */
  private flock = { start: -100, dir: 1, y: 180, n: 6 }
  readonly calm: boolean

  constructor(px: number, calm: boolean) {
    this.calm = calm
    this.px = px
    this.use(0)
    const m = seeded(77)
    for (let i = 0; i < 9; i++) this.leaves.push({ x: m(), y: m(), a: m() * TAU, b: m() })
    for (let i = 0; i < 16; i++) this.flies.push({ x: m(), y: m(), a: m() * TAU, b: 0.5 + m() })
    for (let i = 0; i < 13; i++) this.vines.push({ x: m() * 1300, y: 26 + m() * 44, a: m() * TAU, b: 0.6 + m() * 0.8 })
    for (let i = 0; i < 46; i++) this.glints.push({ x: m() * 1400, y: m(), a: m() * TAU, b: 8 + m() * 22 })
  }

  /** Paints the strips for a place, if it is not the one already showing. Only one place is kept at a time. */
  use(place: number): void {
    const n = ((Math.floor(place) % PLACES.length) + PLACES.length) % PLACES.length
    if (n === this.place) return
    this.place = n
    const p = (this.spec = PLACES[n])
    const px = this.px
    // The art always uses the same seed, so a place looks the same on every device.
    const r = seeded(20261204 + n * 7919)
    this.strips = {
      clouds: makeStrip(1500, 30, 250, 0.015, px * 0.5, (c) => paintClouds(c, 1500, r)),
      mountains: makeStrip(1500, 230, 390, 0.05, px * 0.7, (c) => p.paint.mountains(c, 1500, r)),
      hills: makeStrip(1700, 430, 200, 0.12, px * 0.8, (c) => p.paint.hills(c, 1700, r)),
      canopy: makeStrip(1900, 420, 250, 0.26, px, (c) => p.paint.canopy(c, 1900, r)),
      farBank: makeStrip(2500, 480, 150, 0.42, px, (c) => p.paint.farBank(c, 2500, r)),
      nearBank: makeStrip(1200, GROUND_Y - 12, WORLD_H - GROUND_Y + 12, 1, px, (c) => p.paint.nearBank(c, 1200, r)),
      top: makeStrip(1300, 0, 60, 1, px, (c) => p.paint.top(c, 1300, r)),
      fronds: makeStrip(1600, 600, 120, 1.35, px, (c) => p.paint.fronds(c, 1600, r)),
      mist: makeStrip(1100, 0, 130, 1, px * 0.4, (c) => paintMist(c, 1100, 130, r)),
    }
    this.frost = {}
  }

  /** The land under snow, drawn over the plain strip as the snow thickens. */
  private snowOn(c: C, name: StripName, camX: number, viewW: number, k: number): void {
    if (k <= 0.02) return
    const s = (this.frost[name] ??= frosted(this.strips[name]))
    this.strip(c, s, camX, viewW, 0, s.y, Math.min(1, k) * 0.6)
  }

  private strip(c: C, s: Strip, camX: number, viewW: number, drift = 0, y = s.y, alpha = 1): void {
    let x = -(((camX * s.par + drift) % s.w) + s.w) % s.w
    if (alpha !== 1) c.globalAlpha = alpha
    for (; x < viewW; x += s.w) c.drawImage(s.canvas, x, y, s.w + 0.5, s.h)
    if (alpha !== 1) c.globalAlpha = 1
  }

  /**
   * Everything behind the gates and birds. The context is in world units with the camera at
   * `camX`. `day` runs from 0 at the start of the flight to 1 at its end; `time` is seconds.
   * `weather` (render/weather.ts) only matters here for what it leaves behind: snow lying on the
   * land and rings on the water.
   */
  drawBack(c: C, camX: number, viewW: number, day: number, time: number, weather = 0): void {
    const t = this.calm ? 0 : time
    const d = Math.max(0, Math.min(1, day))
    const p = this.spec
    const snow = weather === 3 ? d : 0
    const RIVER_TOP = p.waterTop
    const sky = c.createLinearGradient(0, 0, 0, RIVER_TOP)
    sky.addColorStop(0, mix(p.skyStart[0], p.skyEnd[0], d))
    sky.addColorStop(0.55, mix(p.skyStart[1], p.skyEnd[1], d))
    sky.addColorStop(1, mix(p.skyStart[2], p.skyEnd[2], d))
    c.fillStyle = sky
    c.fillRect(0, 0, viewW, RIVER_TOP + 4)

    // The sun moves across the sky as the race goes on: up in most places, down by the sea.
    const sunX = viewW * 0.7
    const sunY = p.sunY[0] + (p.sunY[1] - p.sunY[0]) * d
    const glow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 330)
    glow.addColorStop(0, `rgba(255,236,190,${0.75 - d * 0.25})`)
    glow.addColorStop(0.25, `rgba(255,200,150,${0.32 - d * 0.14})`)
    glow.addColorStop(1, 'rgba(255,200,150,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, viewW, RIVER_TOP)
    c.fillStyle = mix(p.sunStart, p.sunEnd, d)
    c.beginPath()
    c.arc(sunX, sunY, 36, 0, TAU)
    c.fill()

    this.strip(c, this.strips.clouds, camX, viewW, t * 4, this.strips.clouds.y, 0.9)
    this.drawFlock(c, viewW, time)
    this.strip(c, this.strips.mountains, camX, viewW)
    this.snowOn(c, 'mountains', camX, viewW, snow * 1.3)
    if (p.mist) this.strip(c, this.strips.mist, camX * 0.07, viewW, t * 5, 430, (0.95 - d * 0.4) * p.mist)
    this.strip(c, this.strips.hills, camX, viewW)
    this.snowOn(c, 'hills', camX, viewW, snow * 1.1)
    if (p.mist) this.strip(c, this.strips.mist, camX * 0.16, viewW, 400 + t * 9, 500, (0.9 - d * 0.45) * p.mist)
    this.strip(c, this.strips.canopy, camX, viewW)
    this.snowOn(c, 'canopy', camX, viewW, snow)

    this.drawRiver(c, camX, viewW, d, time, sunX)
    if (weather === 1) this.drawRipples(c, viewW, d, time)
    this.strip(c, this.strips.farBank, camX, viewW)
    this.snowOn(c, 'farBank', camX, viewW, snow * 0.9)
    this.drawSmoke(c, camX, viewW, time)
    if (p.mist) this.strip(c, this.strips.mist, camX * 0.42, viewW, 700 + t * 14, 548, (0.6 - d * 0.35) * p.mist)

    // The whole view is warmer at first light.
    if (p.warm) {
      c.fillStyle = `rgba(255,140,100,${p.warm * (1 - d)})`
      c.fillRect(0, 0, viewW, GROUND_Y)
    }
    if (p.fireflies) this.drawFireflies(c, viewW, d, time)
  }

  /** Rings where the rain meets the water: a few at first, the whole surface dancing by the end. */
  private drawRipples(c: C, viewW: number, k: number, time: number): void {
    if (this.calm) return
    const top = this.spec.waterTop + 8
    const n = Math.round(5 + 34 * k)
    c.lineWidth = 1.1
    for (let i = 0; i < n; i++) {
      const age = (time * (0.9 + spot(i, 1) * 0.7) + spot(i, 2)) % 1
      // Each ring comes back somewhere new.
      const turn = Math.floor(time * (0.9 + spot(i, 1) * 0.7) + spot(i, 2))
      const x = spot(i + turn * 31, 3) * viewW
      const y = top + spot(i + turn * 17, 4) * (GROUND_Y - top - 6)
      c.strokeStyle = `rgba(235,244,250,${(0.5 * (1 - age)).toFixed(3)})`
      c.beginPath()
      c.ellipse(x, y, 3 + age * 15, 1 + age * 3.6, 0, 0, TAU)
      c.stroke()
    }
  }

  /** Everything in front of the gates and birds. */
  drawFront(c: C, camX: number, viewW: number, time: number, weather = 0, day = 0): void {
    const k = Math.max(0, Math.min(1, day))
    this.strip(c, this.strips.nearBank, camX, viewW)
    if (weather === 3) this.drawSnowBank(c, camX, viewW, k)
    else if (weather === 1) this.drawSplashes(c, viewW, k, time)
    this.strip(c, this.strips.top, camX, viewW)
    if (weather === 3) this.snowOn(c, 'top', camX, viewW, k * 0.8)
    if (this.spec.vines) this.drawVines(c, camX, viewW, time)
    if (this.spec.leaves.length) this.drawLeaves(c, camX, viewW, time)
    this.strip(c, this.strips.fronds, camX, viewW)
  }

  /** Snow lying along the bank, deeper and lumpier as it goes on falling. It lies below the line a bird crashes at. */
  private drawSnowBank(c: C, camX: number, viewW: number, k: number): void {
    if (k <= 0.02) return
    const deep = 3 + 9 * k
    c.beginPath()
    c.moveTo(0, GROUND_Y + deep + 6)
    for (let x = 0; x <= viewW + 12; x += 12) {
      const wx = x + camX
      c.lineTo(x, GROUND_Y + 1 + (deep * 0.5) * (1 - (0.5 + 0.5 * Math.sin(wx * 0.043) * Math.cos(wx * 0.017))))
    }
    c.lineTo(viewW + 12, GROUND_Y + deep + 6)
    c.closePath()
    c.globalAlpha = Math.min(1, 0.35 + k)
    c.fillStyle = '#f4f8fc'
    c.fill()
    c.globalAlpha = 1
    c.fillStyle = `rgba(150,176,206,${(0.5 * k).toFixed(3)})`
    c.fillRect(0, GROUND_Y + deep + 4, viewW, 2)
  }

  /** Drops bursting along the top of the bank. */
  private drawSplashes(c: C, viewW: number, k: number, time: number): void {
    if (this.calm) return
    const n = Math.round(4 + 22 * k)
    c.strokeStyle = 'rgba(232,242,250,0.75)'
    c.lineWidth = 1.3
    c.lineCap = 'round'
    c.beginPath()
    for (let i = 0; i < n; i++) {
      const rate = 2.2 + spot(i, 5) * 1.6
      const age = (time * rate + spot(i, 6)) % 1
      const turn = Math.floor(time * rate + spot(i, 6))
      const x = spot(i + turn * 13, 7) * viewW
      const up = 2 + age * 7
      c.moveTo(x - 1, GROUND_Y)
      c.lineTo(x - 2 - age * 5, GROUND_Y - up)
      c.moveTo(x + 1, GROUND_Y)
      c.lineTo(x + 2 + age * 5, GROUND_Y - up)
    }
    c.stroke()
  }

  private drawRiver(c: C, camX: number, viewW: number, d: number, time: number, sunX: number): void {
    const p = this.spec
    const RIVER_TOP = p.waterTop
    const g = c.createLinearGradient(0, RIVER_TOP, 0, GROUND_Y)
    g.addColorStop(0, mix(p.water[0], p.water[1], d))
    g.addColorStop(0.35, mix(p.water[2], p.water[3], d))
    g.addColorStop(1, p.water[4])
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
    const SMOKE = this.spec.smoke
    if (!SMOKE) return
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
      c.strokeStyle = this.spec.vines ?? '#17543d'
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
    const colors = this.spec.leaves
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
