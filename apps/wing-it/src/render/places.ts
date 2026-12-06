/**
 * The places a race can be flown through, besides the rainforest (which lives in scene.ts):
 * a mangrove river, a kampung by the sea, and a highland tea estate. Each is a set of painters for
 * the same strips the rainforest uses, plus its own sky, water and small touches.
 */
import { GROUND_Y, WORLD_H } from '../game/course.ts'
import { blob, crown, fillBelow, hex, palm, ridge, stiltHouse, wrapped, TAU } from './paint.ts'
import type { C, Rgb } from './paint.ts'

type Painter = (c: C, w: number, rand: () => number) => void

export interface PlaceSpec {
  name: string
  /** Sky colours at the start and the end of the flight: top, middle, horizon. */
  skyStart: Rgb[]
  skyEnd: Rgb[]
  sunStart: Rgb
  sunEnd: Rgb
  /** Height of the sun at the start and at the end. It may rise or set. */
  sunY: [number, number]
  /** Where the water begins. */
  waterTop: number
  /** The water: its top edge at the start and the end, its middle at the start and the end, and its depths. */
  water: [Rgb, Rgb, Rgb, Rgb, string]
  /** How strongly the view is washed with warm light at the start. */
  warm: number
  /** How thick the drifting mist is, 0 for none. */
  mist: number
  /** Where cooking smoke rises from, in the far bank strip's own coordinates. */
  smoke: { x: number; y: number } | null
  /** Hanging vines and falling leaves along the top, and the colours of the leaves. */
  vines: string | null
  leaves: string[]
  fireflies: boolean
  paint: { mountains: Painter; hills: Painter; canopy: Painter; farBank: Painter; nearBank: Painter; top: Painter; fronds: Painter }
}

/** Leaves along the top of the screen that the gate trunks appear to hang from. */
function topLeaves(dark: string, colors: [string, string, string]): Painter {
  return (c, w, rand) => {
    for (let x = 0; x < w; x += 10 + rand() * 12) {
      const r = 16 + rand() * 16
      const y = -6 + rand() * 20
      wrapped(c, w, x, 40, () => blob(c, x, y, r, dark))
    }
    for (let x = 0; x < w; x += 14 + rand() * 18) {
      const r = 8 + rand() * 9
      const y = 6 + rand() * 26
      wrapped(c, w, x, 30, () => crown(c, x, y, r, ...colors))
    }
  }
}

/** Dark fronds very close to the eye, sweeping past below the bank. */
function fronds(color: string, every: number): Painter {
  return (c, w, rand) => {
    c.lineCap = 'round'
    for (let i = 0; i < every; i++) {
      const x = (i + 0.2 + rand() * 0.6) * (w / every)
      const tall = 44 + rand() * 34
      wrapped(c, w, x, 110, () => {
        for (let k = 0; k < 7; k++) {
          const a = -Math.PI * 0.5 + (k - 3) * 0.3
          const len = tall * (1 - Math.abs(k - 3) * 0.08)
          c.strokeStyle = color
          c.lineWidth = 3
          c.beginPath()
          c.moveTo(x, WORLD_H + 14)
          c.quadraticCurveTo(x + Math.cos(a) * len * 0.7, WORLD_H + 14 + Math.sin(a) * len * 1.25, x + Math.cos(a) * len * 1.5, WORLD_H + 14 + Math.sin(a) * len)
          c.stroke()
        }
      })
    }
  }
}

/** The ground the birds must not touch: earth of some colour, with something growing or lying along its top edge. */
function bank(earth: [string, string, string], edge: [string, string, string], dots: string[], spikes: string | null): Painter {
  return (c, w, rand) => {
    const g = c.createLinearGradient(0, GROUND_Y, 0, WORLD_H)
    g.addColorStop(0, earth[0])
    g.addColorStop(0.5, earth[1])
    g.addColorStop(1, earth[2])
    c.fillStyle = g
    c.fillRect(0, GROUND_Y, w, WORLD_H - GROUND_Y)
    for (let i = 0; i < 60; i++) {
      const x = rand() * w
      const y = GROUND_Y + 16 + rand() * 50
      c.fillStyle = rand() < 0.5 ? 'rgba(20,18,16,0.32)' : 'rgba(255,240,210,0.18)'
      c.beginPath()
      c.ellipse(x, y, 3 + rand() * 9, 1.6 + rand() * 3, 0, 0, TAU)
      c.fill()
    }
    c.fillStyle = edge[0]
    c.fillRect(0, GROUND_Y - 1, w, 10)
    c.fillStyle = edge[1]
    c.fillRect(0, GROUND_Y + 7, w, 3)
    c.fillStyle = edge[2]
    c.fillRect(0, GROUND_Y - 1, w, 2.4)
    if (spikes) {
      c.lineCap = 'round'
      for (let x = 0; x < w; x += 6 + rand() * 8) {
        c.strokeStyle = spikes
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(x, GROUND_Y + 2)
        c.lineTo(x + (rand() - 0.5) * 4, GROUND_Y - 3 - rand() * 5)
        c.stroke()
      }
    }
    for (let i = 0; i < 22; i++) {
      const x = 10 + rand() * (w - 20)
      blob(c, x, GROUND_Y + 2.5, 2.2, dots[i % dots.length])
    }
  }
}

// ---------- Mangrove river ----------

/** One mangrove: a bushy crown held over the water on a cage of arching roots. */
function mangrove(c: C, x: number, waterY: number, s: number, colors: [string, string, string], root: string): void {
  c.strokeStyle = root
  c.lineCap = 'round'
  c.lineWidth = 1.8 * s
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue
    c.beginPath()
    c.moveTo(x + i * 2 * s, waterY - 30 * s)
    c.quadraticCurveTo(x + i * 9 * s, waterY - 26 * s, x + i * 8 * s, waterY + 4)
    c.stroke()
  }
  crown(c, x - 16 * s, waterY - 38 * s, 17 * s, ...colors)
  crown(c, x + 15 * s, waterY - 40 * s, 18 * s, ...colors)
  crown(c, x, waterY - 52 * s, 21 * s, ...colors)
}

const KELONG_X = 900

/** A fishing platform out in the channel: a tin-roofed hut on a forest of thin stilts, with a lift net. */
function kelong(c: C, x: number, y: number): void {
  c.strokeStyle = '#2f2a26'
  c.lineCap = 'round'
  c.lineWidth = 2
  for (let px = -70; px <= 70; px += 14) {
    c.beginPath()
    c.moveTo(x + px, y)
    c.lineTo(x + px + (px % 28 === 0 ? 2 : -2), y + 44)
    c.stroke()
  }
  c.fillStyle = '#6d5a48'
  c.fillRect(x - 78, y - 4, 156, 5)
  c.fillStyle = '#7b6a58'
  c.fillRect(x - 40, y - 30, 62, 26)
  c.fillStyle = 'rgba(40,34,30,0.4)'
  for (let i = -36; i < 22; i += 7) c.fillRect(x + i, y - 30, 1.2, 26)
  c.fillStyle = '#ffd45e'
  c.fillRect(x - 30, y - 22, 11, 10)
  // A rusting tin roof.
  c.beginPath()
  c.moveTo(x - 48, y - 28)
  c.lineTo(x - 30, y - 44)
  c.lineTo(x + 18, y - 44)
  c.lineTo(x + 30, y - 28)
  c.closePath()
  c.fillStyle = '#8f9aa0'
  c.fill()
  c.strokeStyle = '#a4553a'
  c.lineWidth = 1.2
  for (let i = -40; i < 26; i += 9) {
    c.beginPath()
    c.moveTo(x + i * 0.72 - 2, y - 44)
    c.lineTo(x + i, y - 28)
    c.stroke()
  }
  // The lift net on its long arm.
  c.strokeStyle = '#2f2a26'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(x + 40, y - 4)
  c.lineTo(x + 112, y - 46)
  c.stroke()
  c.lineWidth = 0.9
  c.beginPath()
  c.moveTo(x + 112, y - 46)
  c.lineTo(x + 86, y + 18)
  c.lineTo(x + 138, y + 18)
  c.closePath()
  c.stroke()
}

function egret(c: C, x: number, y: number): void {
  c.strokeStyle = '#2f2a26'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x, y + 9)
  c.stroke()
  c.fillStyle = '#f6f6ee'
  c.beginPath()
  c.ellipse(x, y - 2, 6, 3.4, -0.2, 0, TAU)
  c.fill()
  c.strokeStyle = '#f6f6ee'
  c.lineWidth = 1.8
  c.beginPath()
  c.moveTo(x + 4, y - 3)
  c.quadraticCurveTo(x + 8, y - 8, x + 6, y - 13)
  c.stroke()
  c.strokeStyle = '#e8a03a'
  c.lineWidth = 1.2
  c.beginPath()
  c.moveTo(x + 6, y - 13)
  c.lineTo(x + 11, y - 12)
  c.stroke()
}

const MANGROVE: PlaceSpec = {
  name: 'Mangrove river',
  skyStart: [hex('#2e3b52'), hex('#6d7f8c'), hex('#c9c2b0')],
  skyEnd: [hex('#557386'), hex('#9fb2bb'), hex('#dedfd0')],
  sunStart: hex('#e6d2b4'),
  sunEnd: hex('#f1ecd9'),
  sunY: [470, 210],
  waterTop: 590,
  water: [hex('#a9b3a4'), hex('#b9c7bd'), hex('#587f74'), hex('#5f8d80'), '#1f4a47'],
  warm: 0.06,
  mist: 0.8,
  smoke: null,
  vines: '#1f5446',
  leaves: ['#8a9a4a', '#6f8f5a', '#b7a35a'],
  fireflies: false,
  paint: {
    mountains: (c, w, rand) => {
      const far = ridge(rand, w, 500, [[2, 16], [5, 9], [11, 4]])
      let g = c.createLinearGradient(0, 450, 0, 600)
      g.addColorStop(0, '#6f8494')
      g.addColorStop(1, '#b9c3c0')
      fillBelow(c, w, far, 620, g, 4)
      const near = ridge(rand, w, 528, [[3, 12], [7, 7], [13, 3]])
      g = c.createLinearGradient(0, 500, 0, 610)
      g.addColorStop(0, '#5c7c80')
      g.addColorStop(1, '#a8bcb4')
      fillBelow(c, w, near, 620, g, 4)
    },
    hills: (c, w, rand) => {
      // The far shore: one long, low wall of mangrove.
      const line = ridge(rand, w, 556, [[2, 6], [5, 4], [9, 2]])
      fillBelow(c, w, line, 630, '#3f6f68')
      for (let x = 0; x < w; x += 8 + rand() * 8) {
        const r = 8 + rand() * 8
        wrapped(c, w, x, 30, () => crown(c, x, line(x) + r * 0.2, r, '#386a62', '#4a8177', '#78a892'))
      }
    },
    canopy: (c, w, rand) => {
      const line = ridge(rand, w, 584, [[2, 3], [5, 2]])
      fillBelow(c, w, (x) => line(x) + 2, 670, '#173f3a')
      for (let x = 0; x < w; x += 44 + rand() * 40) {
        const s = 0.85 + rand() * 0.6
        wrapped(c, w, x, 70, () => mangrove(c, x, 592, s, ['#173f3a', '#235a4c', '#4f9070'], '#2b3a36'))
      }
    },
    farBank: (c, w, rand) => {
      // Mud flats, bare at low water.
      for (let i = 0; i < 7; i++) {
        const x = rand() * w
        if (Math.abs(x - KELONG_X) < 240) continue
        const len = 90 + rand() * 150
        wrapped(c, w, x, len, () => {
          c.fillStyle = '#6f6253'
          c.beginPath()
          c.ellipse(x, 603, len, 5 + rand() * 3, 0, 0, TAU)
          c.fill()
          c.fillStyle = 'rgba(200,196,170,0.35)'
          c.beginPath()
          c.ellipse(x - len * 0.2, 601, len * 0.5, 1.6, 0, 0, TAU)
          c.fill()
          egret(c, x - len * 0.3, 592)
          if (rand() < 0.6) egret(c, x + len * 0.25, 593)
        })
      }
      for (let i = 0; i < 5; i++) {
        const x = rand() * w
        if (Math.abs(x - KELONG_X) < 260) continue
        const s = 1.1 + rand() * 0.5
        wrapped(c, w, x, 80, () => mangrove(c, x, 604, s, ['#143832', '#1f5446', '#3f8262'], '#26302c'))
      }
      kelong(c, KELONG_X, 574)
    },
    nearBank: bank(['#6a5a4a', '#4a4038', '#2a2622'], ['#5d5346', '#3e3832', '#8d8170'], ['#c2442f', '#3a342e', '#8d8170'], '#3a342e'),
    top: topLeaves('#12332e', ['#163f38', '#1f5446', '#2f7258']),
    fronds: fronds('#0c2622', 8),
  },
}

// ---------- Kampung by the sea ----------

/** A fishing boat riding at anchor, with a lantern lit in the bow. */
function boat(c: C, x: number, y: number, s: number, hull: string): void {
  c.fillStyle = hull
  c.beginPath()
  c.moveTo(x - 30 * s, y - 5 * s)
  c.quadraticCurveTo(x, y + 9 * s, x + 34 * s, y - 8 * s)
  c.lineTo(x + 26 * s, y + 3 * s)
  c.quadraticCurveTo(x, y + 9 * s, x - 22 * s, y + 3 * s)
  c.closePath()
  c.fill()
  c.fillStyle = '#e8e2d0'
  c.fillRect(x - 12 * s, y - 13 * s, 18 * s, 9 * s)
  c.fillStyle = '#e03a4e'
  c.fillRect(x - 24 * s, y - 1 * s, 52 * s, 1.6 * s)
  c.strokeStyle = '#2a2230'
  c.lineWidth = 1.2
  c.beginPath()
  c.moveTo(x + 20 * s, y - 6 * s)
  c.lineTo(x + 20 * s, y - 26 * s)
  c.stroke()
  blob(c, x + 20 * s, y - 27 * s, 7 * s, '#ffd45e', 0.3)
  blob(c, x + 20 * s, y - 27 * s, 2.2 * s, '#fff3c4')
}

const SEA_HOUSE_X = 820

const SEASIDE: PlaceSpec = {
  name: 'Kampung by the sea',
  skyStart: [hex('#4a5fa8'), hex('#f0a488'), hex('#ffd9a0')],
  skyEnd: [hex('#2d2760'), hex('#b3506e'), hex('#ff9a5c')],
  sunStart: hex('#fff0c2'),
  sunEnd: hex('#ff7a4a'),
  // Here the sun goes down as the race goes on.
  sunY: [300, 540],
  waterTop: 548,
  water: [hex('#ffd0a0'), hex('#f08a66'), hex('#4f7fa6'), hex('#4a4f8c'), '#1c2a5c'],
  warm: 0,
  mist: 0,
  smoke: { x: SEA_HOUSE_X - 16, y: 496 },
  vines: null,
  leaves: [],
  fireflies: false,
  paint: {
    mountains: (c, w, rand) => {
      // Limestone islands standing straight up out of the sea, far out.
      for (let i = 0; i < 7; i++) {
        const x = (i + 0.15 + rand() * 0.7) * (w / 7)
        const tall = 50 + rand() * 120
        const wide = 34 + rand() * 60
        wrapped(c, w, x, wide * 1.6, () => {
          const g = c.createLinearGradient(0, 548 - tall, 0, 548)
          g.addColorStop(0, '#5a5590')
          g.addColorStop(1, '#b98aa0')
          c.fillStyle = g
          c.beginPath()
          c.moveTo(x - wide * 1.2, 550)
          c.quadraticCurveTo(x - wide * 0.9, 548 - tall * 0.5, x - wide * 0.45, 548 - tall * 0.92)
          c.quadraticCurveTo(x - wide * 0.1, 548 - tall * 1.08, x + wide * 0.3, 548 - tall * 0.86)
          c.quadraticCurveTo(x + wide * 0.85, 548 - tall * 0.45, x + wide * 1.1, 550)
          c.closePath()
          c.fill()
          // Scrub clinging to the top.
          for (let k = 0; k < 5; k++) blob(c, x - wide * 0.5 + k * wide * 0.2, 548 - tall * (0.9 + 0.08 * Math.sin(k * 2)), 6 + (k % 2) * 3, '#4a4a82', 0.9)
        })
      }
    },
    hills: (c, w, rand) => {
      // A long headland closing the bay.
      const line = ridge(rand, w, 520, [[1, 16], [3, 9], [7, 4]])
      const g = c.createLinearGradient(0, 480, 0, 552)
      g.addColorStop(0, '#3d3a72')
      g.addColorStop(1, '#7a5a86')
      fillBelow(c, w, line, 560, g)
      for (let i = 0; i < 22; i++) {
        const x = rand() * w
        wrapped(c, w, x, 50, () => palm(c, x, line(x) + 3, 22 + rand() * 16, (rand() - 0.5) * 14, '#2f2c5e'))
      }
    },
    canopy: (c, w, rand) => {
      // The sea itself fills this band, so only a few low rocks break it.
      for (let i = 0; i < 5; i++) {
        const x = rand() * w
        const r = 10 + rand() * 14
        wrapped(c, w, x, 40, () => {
          c.fillStyle = '#34305f'
          c.beginPath()
          c.ellipse(x, 550, r * 1.6, r * 0.7, 0, Math.PI, TAU)
          c.fill()
        })
      }
    },
    farBank: (c, w, rand) => {
      const hulls = ['#2a2748', '#3a2a40', '#243a5a']
      for (let i = 0; i < 8; i++) {
        const x = rand() * w
        if (Math.abs(x - SEA_HOUSE_X) < 260) continue
        const y = 566 + rand() * 46
        const s = 0.5 + ((y - 566) / 46) * 0.6
        wrapped(c, w, x, 60, () => boat(c, x, y, s, hulls[i % hulls.length]))
      }
      // A sand spit with the kampung on it.
      c.fillStyle = '#d9b27c'
      c.beginPath()
      c.ellipse(SEA_HOUSE_X + 40, 606, 330, 12, 0, 0, TAU)
      c.fill()
      c.fillStyle = 'rgba(255,240,210,0.5)'
      c.beginPath()
      c.ellipse(SEA_HOUSE_X + 10, 600, 250, 3, 0, 0, TAU)
      c.fill()
      for (const [dx, lean, tall] of [[-250, -22, 96], [-190, 14, 78], [150, 26, 104], [210, -10, 82], [290, 18, 70]] as const) palm(c, SEA_HOUSE_X + dx, 604, tall, lean, '#2a2850')
      stiltHouse(c, SEA_HOUSE_X, 560, 1, true)
      stiltHouse(c, SEA_HOUSE_X - 130, 568, 0.7, true)
    },
    nearBank: bank(['#e2c48f', '#c39f68', '#8a6a44'], ['#f1dcae', '#d2b07a', '#fff4d6'], ['#f6efe0', '#e79a86', '#b98a5a'], null),
    top: topLeaves('#221d47', ['#2a2452', '#3a3068', '#5a4a86']),
    fronds: fronds('#17132f', 7),
  },
}

// ---------- Highland tea estate ----------

/** A slope planted with tea: the bushes run in tight rows that follow the shape of the hill. */
function teaSlope(c: C, w: number, line: (x: number) => number, bottom: number, colors: [string, string], row: string, rows: number, gap: number): void {
  const g = c.createLinearGradient(0, bottom - 190, 0, bottom)
  g.addColorStop(0, colors[0])
  g.addColorStop(1, colors[1])
  fillBelow(c, w, line, bottom, g, 4)
  c.strokeStyle = row
  c.lineCap = 'round'
  for (let k = 1; k <= rows; k++) {
    c.lineWidth = 1 + k * 0.22
    c.beginPath()
    for (let x = 0; x <= w; x += 6) {
      // Lower rows flatten out, as they do on a real hillside.
      const y = line(x) + k * gap + Math.sin((x / w) * TAU * 3 + k) * 2.5
      if (x === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
}

function pine(c: C, x: number, groundY: number, h: number, color: string): void {
  c.fillStyle = '#3a2d24'
  c.fillRect(x - 1.2, groundY - h * 0.25, 2.4, h * 0.25)
  c.fillStyle = color
  for (let k = 0; k < 4; k++) {
    const y = groundY - h * 0.2 - k * h * 0.2
    const half = h * (0.26 - k * 0.05)
    c.beginPath()
    c.moveTo(x - half, y)
    c.lineTo(x, y - h * 0.3)
    c.lineTo(x + half, y)
    c.closePath()
    c.fill()
  }
}

const BUNGALOW_X = 700

/** The estate bungalow: white walls, a red tin roof, a chimney and a long verandah. */
function bungalow(c: C, x: number, y: number): void {
  c.fillStyle = '#efe9da'
  c.fillRect(x - 46, y - 26, 92, 26)
  c.fillStyle = '#cfc6b2'
  c.fillRect(x - 46, y - 6, 92, 6)
  c.fillStyle = '#ffd45e'
  for (const dx of [-34, -12, 22]) c.fillRect(x + dx, y - 20, 10, 10)
  c.fillStyle = '#5a4634'
  c.fillRect(x + 4, y - 22, 9, 22)
  c.beginPath()
  c.moveTo(x - 56, y - 24)
  c.lineTo(x - 30, y - 50)
  c.lineTo(x + 30, y - 50)
  c.lineTo(x + 56, y - 24)
  c.closePath()
  c.fillStyle = '#b8402f'
  c.fill()
  c.fillStyle = '#8f2f24'
  c.fillRect(x - 56, y - 26, 112, 3)
  c.fillStyle = '#7d766a'
  c.fillRect(x + 16, y - 62, 8, 16)
  c.strokeStyle = '#efe9da'
  c.lineWidth = 1.4
  for (let dx = -44; dx <= 44; dx += 11) {
    c.beginPath()
    c.moveTo(x + dx, y - 6)
    c.lineTo(x + dx, y)
    c.stroke()
  }
}

const HIGHLANDS: PlaceSpec = {
  name: 'Highland tea estate',
  skyStart: [hex('#44527e'), hex('#9aa9c9'), hex('#e6dccf')],
  skyEnd: [hex('#6f9fd0'), hex('#bcd5ea'), hex('#f4f1e4')],
  sunStart: hex('#f3e2c6'),
  sunEnd: hex('#fbf7e8'),
  sunY: [440, 190],
  waterTop: 606,
  water: [hex('#cfd8e6'), hex('#d8ebf4'), hex('#5f8fb0'), hex('#5aa0c4'), '#1f5a7c'],
  warm: 0.08,
  mist: 1,
  smoke: null,
  vines: null,
  leaves: [],
  fireflies: false,
  paint: {
    mountains: (c, w, rand) => {
      const far = ridge(rand, w, 400, [[2, 40], [5, 20], [11, 10], [23, 4]])
      let g = c.createLinearGradient(0, 300, 0, 560)
      g.addColorStop(0, '#6d7fae')
      g.addColorStop(1, '#cdd6e2')
      fillBelow(c, w, far, 620, g, 3)
      const near = ridge(rand, w, 458, [[3, 30], [7, 14], [13, 7]])
      g = c.createLinearGradient(0, 410, 0, 600)
      g.addColorStop(0, '#567f9a')
      g.addColorStop(1, '#bcd0d0')
      fillBelow(c, w, near, 620, g, 3)
    },
    hills: (c, w, rand) => {
      const line = ridge(rand, w, 492, [[2, 28], [5, 12], [9, 5]])
      teaSlope(c, w, line, 630, ['#4f9a78', '#9fcaa6'], 'rgba(40,104,84,0.5)', 9, 7)
      for (let i = 0; i < 12; i++) {
        const x = rand() * w
        wrapped(c, w, x, 20, () => pine(c, x, line(x) + 3, 20 + rand() * 12, '#2f6f62'))
      }
    },
    canopy: (c, w, rand) => {
      const line = ridge(rand, w, 540, [[2, 26], [5, 12], [9, 6]])
      teaSlope(c, w, line, 670, ['#2f8a5a', '#5fb07a'], 'rgba(18,84,54,0.6)', 8, 10)
      // Shade trees stand here and there among the bushes.
      for (let i = 0; i < 9; i++) {
        const x = rand() * w
        if (Math.abs(x - BUNGALOW_X) < 130) continue
        const r = 9 + rand() * 6
        wrapped(c, w, x, 40, () => {
          c.strokeStyle = 'rgba(214,214,196,0.8)'
          c.lineWidth = 1.6
          c.beginPath()
          c.moveTo(x, line(x) + 6)
          c.lineTo(x, line(x) - 22)
          c.stroke()
          crown(c, x, line(x) - 26, r, '#1f6a4a', '#2f8a5a', '#74c088')
        })
      }
      for (let i = 0; i < 8; i++) {
        const x = rand() * w
        if (Math.abs(x - BUNGALOW_X) < 110) continue
        wrapped(c, w, x, 30, () => pine(c, x, line(x) + 5, 34 + rand() * 22, '#17503f'))
      }
      bungalow(c, BUNGALOW_X % w, line(BUNGALOW_X % w) + 4)
    },
    farBank: (c, w, rand) => {
      // The near shore of a hill lake, with a fence along it.
      const line = ridge(rand, w, 604, [[2, 4], [5, 2]])
      c.beginPath()
      c.moveTo(0, line(0))
      for (let x = 0; x <= w; x += 8) c.lineTo(x, line(x))
      for (let x = w; x >= 0; x -= 8) c.lineTo(x, line(x) + 9)
      c.closePath()
      c.fillStyle = '#2f7d55'
      c.fill()
      c.strokeStyle = '#e9e2d0'
      c.lineWidth = 1.5
      for (let x = 0; x < w; x += 26) {
        c.beginPath()
        c.moveTo(x, line(x) + 2)
        c.lineTo(x, line(x) - 9)
        c.stroke()
      }
      c.lineWidth = 1.1
      for (const dy of [-7, -3]) {
        c.beginPath()
        for (let x = 0; x <= w; x += 13) {
          if (x === 0) c.moveTo(x, line(x) + dy)
          else c.lineTo(x, line(x) + dy)
        }
        c.stroke()
      }
      for (let i = 0; i < 12; i++) {
        const x = rand() * w
        wrapped(c, w, x, 40, () => pine(c, x, line(x) + 4, 46 + rand() * 34, '#134a3c'))
      }
    },
    nearBank: bank(['#5c4a36', '#43352a', '#2a211b'], ['#3f9a66', '#2a7550', '#9fe0a8'], ['#ffffff', '#b99be0', '#ffe08a'], '#4fae72'),
    top: topLeaves('#123f34', ['#17503f', '#216a50', '#3a8f66']),
    fronds: fronds('#0d2f27', 8),
  },
}

/** Places 1 to 3; the rainforest is place 0. */
export const OTHER_PLACES: PlaceSpec[] = [MANGROVE, SEASIDE, HIGHLANDS]
