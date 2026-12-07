/**
 * The eight birds, drawn in code. Each faces right with its body centred on (0, 0) and is about
 * 40 units long. `wing` is -1 (raised), 0 (level) or 1 (down).
 */
import { drawHat } from './hats.ts'

type C = CanvasRenderingContext2D

const OUT = '#14262a'
const TAU = Math.PI * 2

export interface BirdKind {
  name: string
  /** Two colours for feathers knocked loose in a crash, and for this bird's marker on the race strip. */
  feathers: [string, string]
  draw: (c: C, wing: number) => void
}

function fill(c: C, color: string, build: () => void, outline = true): void {
  c.beginPath()
  build()
  c.fillStyle = color
  c.fill()
  if (outline) {
    c.lineWidth = 2.3
    c.strokeStyle = OUT
    c.lineJoin = 'round'
    c.stroke()
  }
}

function poly(c: C, pts: number[]): void {
  c.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
  c.closePath()
}

/** Paints inside a shape only, then redraws the shape's outline on top. */
function inside(c: C, shape: () => void, paint: () => void): void {
  c.save()
  c.beginPath()
  shape()
  c.clip()
  paint()
  c.restore()
  c.beginPath()
  shape()
  c.lineWidth = 2.3
  c.strokeStyle = OUT
  c.stroke()
}

function eye(c: C, x: number, y: number, r: number, iris = '#ffffff', pupil = '#10181a'): void {
  fill(c, iris, () => c.arc(x, y, r, 0, TAU), false)
  c.lineWidth = 1.4
  c.strokeStyle = OUT
  c.stroke()
  fill(c, pupil, () => c.arc(x + r * 0.22, y, r * 0.55, 0, TAU), false)
  fill(c, '#ffffff', () => c.arc(x + r * 0.45, y - r * 0.35, r * 0.24, 0, TAU), false)
}

/** A wing hinged at the shoulder and pointing back. `decor` draws on it in the wing's own space. */
function wing(c: C, px: number, py: number, len: number, wid: number, color: string, w: number, decor?: () => void): void {
  c.save()
  c.translate(px, py)
  c.rotate(w * -0.8 + 0.12)
  c.scale(1, 1 - Math.abs(w) * 0.12)
  const shape = () => {
    c.moveTo(5, -3)
    c.quadraticCurveTo(-len * 0.5, -wid, -len, 1)
    c.quadraticCurveTo(-len * 0.5, wid, 3, wid * 0.55)
    c.closePath()
  }
  fill(c, color, shape)
  if (decor) inside(c, shape, decor)
  c.restore()
}

function bar(c: C, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  c.stroke()
}

export const BIRDS: BirdKind[] = [
  {
    name: 'Hornbill',
    feathers: ['#23262d', '#ffc93c'],
    draw(c, w) {
      const tail = () => poly(c, [-13, -1, -39, -4, -41, 8, -13, 9])
      fill(c, '#ffffff', tail)
      inside(c, tail, () => {
        c.fillStyle = '#23262d'
        c.fillRect(-36, -8, 7, 20)
      })
      const body = () => c.ellipse(-2, 3, 17, 12, -0.15, 0, TAU)
      fill(c, '#23262d', body)
      inside(c, body, () => fill(c, '#f4f1e6', () => c.ellipse(-6, 13, 13, 7, 0, 0, TAU), false))
      fill(c, '#23262d', () => c.arc(12, -6, 9.5, 0, TAU))
      // Casque: the horn on top of the bill, curling up at the front.
      fill(c, '#f2572e', () => {
        c.moveTo(10, -14)
        c.quadraticCurveTo(22, -26, 36, -21)
        c.quadraticCurveTo(28, -15, 22, -10)
        c.closePath()
      })
      fill(c, '#ffc93c', () => {
        c.moveTo(18, -11)
        c.quadraticCurveTo(35, -13, 42, 0)
        c.quadraticCurveTo(32, -1, 19, 0)
        c.closePath()
      })
      eye(c, 14, -6, 3, '#e23d2e')
      wing(c, -2, 0, 25, 10, '#2f333c', w, () => bar(c, -24, 0, -24, 9, '#f4f1e6', 5))
    },
  },
  {
    name: 'Kingfisher',
    feathers: ['#1d6fd6', '#f08a2c'],
    draw(c, w) {
      fill(c, '#1553b0', () => poly(c, [-13, 1, -24, -1, -23, 7, -12, 8]))
      const body = () => c.ellipse(-2, 3, 14, 11, 0, 0, TAU)
      fill(c, '#1d6fd6', body)
      inside(c, body, () => fill(c, '#f08a2c', () => c.ellipse(1, 11, 14, 8, 0, 0, TAU), false))
      const head = () => c.arc(10, -6, 10.5, 0, TAU)
      fill(c, '#1d6fd6', head)
      inside(c, head, () => {
        // A blue-eared kingfisher: the cheek is blue, not orange, with only a small rufous spot before the eye.
        fill(c, '#3f93f2', () => c.ellipse(7, -1, 5, 3.2, 0, 0, TAU), false)
        fill(c, '#f08a2c', () => c.arc(17.5, -5.5, 1.7, 0, TAU), false)
        fill(c, '#ffffff', () => c.ellipse(15, 3, 5, 3.4, 0, 0, TAU), false)
        fill(c, '#5fd0ff', () => c.arc(5, -12, 1.5, 0, TAU), false)
        fill(c, '#5fd0ff', () => c.arc(10, -14, 1.3, 0, TAU), false)
      })
      fill(c, '#d43d2a', () => poly(c, [18, -10, 42, -4, 18, -1]))
      eye(c, 13, -8, 3.2)
      wing(c, -2, 0, 20, 9, '#1553b0', w, () => {
        for (const [x, y] of [[-6, -1], [-11, 2], [-15, -1], [-9, 5]]) fill(c, '#5fd0ff', () => c.arc(x, y, 1.4, 0, TAU), false)
      })
    },
  },
  {
    name: 'Bee-eater',
    feathers: ['#58b34a', '#2f8fd8'],
    draw(c, w) {
      bar(c, -32, 2, -52, 0, OUT, 2.2)
      bar(c, -32, 3, -50, 6, OUT, 2.2)
      fill(c, '#2f8fd8', () => poly(c, [-14, -1, -34, -1, -34, 5, -14, 6]))
      fill(c, '#58b34a', () => c.ellipse(-2, 2, 16, 8.5, -0.1, 0, TAU))
      const head = () => c.arc(12, -5, 8.5, 0, TAU)
      fill(c, '#7cc24a', head)
      inside(c, head, () => {
        fill(c, '#ffd84a', () => c.ellipse(16, 0, 6, 3.2, 0, 0, TAU), false)
        fill(c, '#b5562b', () => c.ellipse(11, 4, 7, 2.8, 0, 0, TAU), false)
        bar(c, 2, -6, 22, -5, '#14262a', 3.6)
      })
      fill(c, '#1e2224', () => {
        c.moveTo(19, -8)
        c.quadraticCurveTo(32, -8, 38, 0)
        c.quadraticCurveTo(29, -3, 19, -3)
        c.closePath()
      })
      fill(c, '#e23d2e', () => c.arc(14, -5.6, 2.3, 0, TAU), false)
      fill(c, '#ffffff', () => c.arc(15, -6.4, 0.8, 0, TAU), false)
      wing(c, -2, -1, 24, 7.5, '#4a9c3f', w, () => {
        c.fillStyle = '#c9762e'
        c.fillRect(-26, -9, 8, 18)
      })
    },
  },
  {
    name: 'Oriole',
    feathers: ['#ffcd27', '#23262d'],
    draw(c, w) {
      const tail = () => poly(c, [-13, 1, -30, 0, -30, 8, -13, 8])
      fill(c, '#23262d', tail)
      inside(c, tail, () => {
        c.fillStyle = '#ffcd27'
        c.fillRect(-32, -2, 6, 12)
      })
      fill(c, '#ffcd27', () => c.ellipse(-2, 3, 15, 11, 0, 0, TAU))
      const head = () => c.arc(12, -6, 9.5, 0, TAU)
      fill(c, '#ffcd27', head)
      inside(c, head, () =>
        fill(
          c,
          '#23262d',
          () => {
            c.moveTo(23, -10)
            c.quadraticCurveTo(12, -14, 0, -12)
            c.lineTo(1, -5)
            c.quadraticCurveTo(12, -4.5, 23, -4)
            c.closePath()
          },
          false,
        ),
      )
      fill(c, '#f28ea0', () => poly(c, [20, -9, 34, -5, 20, -2]))
      fill(c, '#c0392b', () => c.arc(14, -7.6, 2.5, 0, TAU), false)
      fill(c, '#ffffff', () => c.arc(15, -8.4, 0.8, 0, TAU), false)
      wing(c, -2, 0, 22, 9, '#23262d', w, () => {
        c.fillStyle = '#ffcd27'
        c.fillRect(-24, -9, 6, 18)
        bar(c, -4, 3, -14, 4, '#ffcd27', 2)
      })
    },
  },
  {
    name: 'Sunbird',
    feathers: ['#d7203f', '#2c2a80'],
    draw(c, w) {
      fill(c, '#2c2a80', () => poly(c, [-10, 1, -31, -3, -31, 1, -10, 7]))
      const body = () => c.ellipse(-1, 3, 12.5, 9.5, 0, 0, TAU)
      fill(c, '#d7203f', body)
      inside(c, body, () => fill(c, '#8a9145', () => c.ellipse(-4, 11, 12, 6, 0, 0, TAU), false))
      const head = () => c.arc(10, -5, 8.2, 0, TAU)
      fill(c, '#d7203f', head)
      inside(c, head, () => {
        c.fillStyle = '#2c2a80'
        c.fillRect(0, -15, 20, 6.5)
        bar(c, 12, -1, 17, 3, '#2c2a80', 2.4)
      })
      fill(c, '#1e2224', () => {
        c.moveTo(16, -7.5)
        c.quadraticCurveTo(31, -10, 38, 2)
        c.quadraticCurveTo(29, -4, 16, -3.5)
        c.closePath()
      })
      eye(c, 12, -5.5, 2.7)
      wing(c, -1, 0, 17, 7.5, '#5f5230', w)
    },
  },
  {
    name: 'Broadbill',
    feathers: ['#2fbe52', '#14262a'],
    draw(c, w) {
      const tail = () => poly(c, [-13, 4, -23, 3, -23, 10, -12, 11])
      fill(c, '#249a42', tail)
      inside(c, tail, () => {
        c.fillStyle = '#14262a'
        c.fillRect(-25, 0, 5, 14)
      })
      fill(c, '#2fbe52', () => c.ellipse(-1, 3, 16, 13.5, 0, 0, TAU))
      const head = () => c.arc(10, -5, 11, 0, TAU)
      fill(c, '#2fbe52', head)
      inside(c, head, () => fill(c, '#14262a', () => c.ellipse(3, -4, 2.2, 3.2, 0, 0, TAU), false))
      fill(c, '#d5e04a', () => poly(c, [20, -2, 28, 0, 20, 3]))
      // The tuft of feathers that nearly hides the bill.
      fill(c, '#5ddc7c', () => c.ellipse(19, -4.5, 5.5, 4.6, 0.2, 0, TAU))
      eye(c, 12.5, -7.5, 3.9)
      wing(c, -2, 1, 20, 10, '#27a548', w, () => {
        bar(c, -6, -6, -8, 8, '#14262a', 2.6)
        bar(c, -11, -6, -13, 8, '#14262a', 2.6)
        bar(c, -16, -5, -18, 7, '#14262a', 2.6)
      })
    },
  },
  {
    name: 'Fish owl',
    feathers: ['#d8a35a', '#8a5a2b'],
    draw(c, w) {
      const tail = () => poly(c, [-15, 5, -26, 4, -26, 12, -14, 13])
      fill(c, '#9a6a35', tail)
      inside(c, tail, () => bar(c, -21, 2, -21, 14, '#5f3d1c', 2.4))
      const body = () => c.ellipse(-3, 4, 15, 12, 0, 0, TAU)
      fill(c, '#d8a35a', body)
      inside(c, body, () => {
        for (const [x, y] of [[-2, 9], [3, 11], [-7, 12], [7, 7], [-11, 8]]) bar(c, x, y, x - 0.6, y + 4, '#8a5a2b', 1.8)
      })
      // Ear tufts that stick out sideways, not up.
      fill(c, '#b98443', () => poly(c, [3, -13, -8, -19, 2, -7]))
      fill(c, '#b98443', () => poly(c, [15, -15, 25, -22, 20, -10]))
      const head = () => c.ellipse(9.5, -6, 12.5, 10.5, 0, 0, TAU)
      fill(c, '#d8a35a', head)
      inside(c, head, () => fill(c, '#f3d8a4', () => c.ellipse(12.5, -4.5, 10, 8, 0, 0, TAU), false))
      eye(c, 8, -6.5, 4, '#ffd400')
      eye(c, 17, -6.5, 4, '#ffd400')
      fill(c, '#6a6a5a', () => poly(c, [11, -2.5, 14.5, -2.5, 12.8, 2.2]))
      wing(c, -4, 1, 22, 10.5, '#9a6a35', w, () => {
        bar(c, -8, -8, -9, 9, '#5f3d1c', 2.2)
        bar(c, -14, -7, -15, 8, '#5f3d1c', 2.2)
      })
    },
  },
  {
    name: 'Fairy-bluebird',
    feathers: ['#2f8cff', '#1c1f2b'],
    draw(c, w) {
      const tail = () => poly(c, [-13, 0, -31, 0, -30, 8, -13, 8])
      fill(c, '#1c1f2b', tail)
      inside(c, tail, () => {
        c.fillStyle = '#2f8cff'
        c.fillRect(-20, -3, 9, 6)
      })
      const body = () => c.ellipse(-2, 3, 15, 10.5, 0, 0, TAU)
      fill(c, '#1c1f2b', body)
      inside(c, body, () => fill(c, '#2f8cff', () => c.ellipse(-6, -6, 16, 8, -0.12, 0, TAU), false))
      const head = () => c.arc(12, -6, 9, 0, TAU)
      fill(c, '#1c1f2b', head)
      inside(c, head, () => fill(c, '#2f8cff', () => c.ellipse(8, -13, 12, 7, 0.1, 0, TAU), false))
      fill(c, '#11141c', () => poly(c, [19, -8.5, 31, -4.5, 19, -2]))
      eye(c, 14, -5.5, 2.8, '#e23d2e')
      wing(c, -2, 1, 22, 9, '#262a3a', w, () => fill(c, '#2f8cff', () => c.ellipse(-3, -3, 7, 4, 0, 0, TAU), false))
    },
  },
]

export const SPRITE_W = 116
export const SPRITE_H = 92
const SPRITE_CX = 62
const SPRITE_CY = 50

export type BirdSprites = HTMLCanvasElement[][]

function bakeOne(kind: number, wingPos: number, px: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(SPRITE_W * px)
  cv.height = Math.ceil(SPRITE_H * px)
  const c = cv.getContext('2d') as C
  c.scale(px, px)
  c.translate(SPRITE_CX, SPRITE_CY)
  BIRDS[kind].draw(c, wingPos)
  return cv
}

/** Every bird in its three wing positions, drawn once at the screen's resolution. */
export function bakeBirds(px: number): BirdSprites {
  return BIRDS.map((_, kind) => [-1, 0, 1].map((w) => bakeOne(kind, w, px)))
}

/** Draws a baked bird with its body centred on (x, y), in whatever units the context is using. */
export function drawBird(c: C, sprites: BirdSprites, kind: number, frame: number, x: number, y: number, angle: number, scale = 1, hat = 0): void {
  const cv = sprites[kind % sprites.length][frame]
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
  if (scale !== 1) c.scale(scale, scale)
  c.drawImage(cv, -SPRITE_CX, -SPRITE_CY, SPRITE_W, SPRITE_H)
  if (hat) drawHat(c, kind, hat)
  c.restore()
}

/** Which wing frame to show: quick beats while climbing, slower while falling. */
export function wingFrame(time: number, vy: number, seed = 0): number {
  const beat = Math.floor((time + seed) * (vy < 60 ? 15 : 7)) % 4
  return beat === 0 ? 0 : beat === 1 ? 1 : beat === 2 ? 2 : 1
}

/** Draws one bird straight onto a small canvas, for the bird picker and player lists. */
export function paintBirdIcon(cv: HTMLCanvasElement, kind: number, wingPos: number, cssSize: number, hat = 0): void {
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  cv.width = Math.round(cssSize * dpr)
  cv.height = Math.round(cssSize * dpr)
  const c = cv.getContext('2d') as C
  const s = (cssSize * dpr) / 90
  c.scale(s, s)
  c.translate(49, 51)
  BIRDS[kind % BIRDS.length].draw(c, wingPos)
  if (hat) drawHat(c, kind, hat)
}
