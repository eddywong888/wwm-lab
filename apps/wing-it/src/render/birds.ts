/**
 * The eight birds, drawn in code from photographs of the real ones (src/assets/birds). Each faces
 * right with its body centred on (0, 0) and is about 40 units long.
 *
 * A bird is drawn in a pose: `w` is where the wing is in its beat, from -1 (raised) through 0
 * (level) to 1 (down), and the tail tips a little the other way; `blink` closes the eyes.
 * To look at them all at once, large and beside their photographs, open the page with ?artlab.
 */
type C = CanvasRenderingContext2D

const OUT = '#14262a'
const TAU = Math.PI * 2

export interface Pose {
  w: number
  blink: boolean
}

export interface BirdKind {
  name: string
  /** Two colours for feathers knocked loose in a crash, and for this bird's marker on the race strip. */
  feathers: [string, string]
  draw: (c: C, pose: Pose) => void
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

/**
 * Several shapes that read as one body: all are outlined first and filled after, so the ink line
 * runs round the whole silhouette and never between a head and its own shoulders.
 */
function figure(c: C, parts: [color: string, build: () => void][]): void {
  c.lineJoin = 'round'
  c.lineWidth = 4.6
  c.strokeStyle = OUT
  for (const [, build] of parts) {
    c.beginPath()
    build()
    c.stroke()
  }
  for (const [color, build] of parts) {
    c.beginPath()
    build()
    c.fillStyle = color
    c.fill()
  }
}

/** Paints inside a shape only: markings, a paler belly, a shadow under the wing. */
function within(c: C, shape: () => void, paint: () => void): void {
  c.save()
  c.beginPath()
  shape()
  c.clip()
  paint()
  c.restore()
}

/** Paints inside a shape, then redraws the shape's outline on top. */
function inside(c: C, shape: () => void, paint: () => void): void {
  within(c, shape, paint)
  c.beginPath()
  shape()
  c.lineWidth = 2.3
  c.strokeStyle = OUT
  c.stroke()
}

function patch(c: C, color: string, x: number, y: number, rx: number, ry: number, turn = 0): void {
  c.beginPath()
  c.ellipse(x, y, rx, ry, turn, 0, TAU)
  c.fillStyle = color
  c.fill()
}

function eye(c: C, x: number, y: number, r: number, blink: boolean, iris = '#ffffff', pupil = '#10181a', lid = OUT): void {
  if (blink) {
    // A closed lid: one small downward curve.
    c.beginPath()
    c.arc(x, y - r * 0.5, r * 0.95, TAU * 0.08, TAU * 0.42)
    c.lineWidth = 1.7
    c.lineCap = 'round'
    c.strokeStyle = lid
    c.stroke()
    return
  }
  fill(c, iris, () => c.arc(x, y, r, 0, TAU), false)
  c.lineWidth = 1.4
  c.strokeStyle = OUT
  c.stroke()
  fill(c, pupil, () => c.arc(x + r * 0.22, y, r * 0.55, 0, TAU), false)
  fill(c, '#ffffff', () => c.arc(x + r * 0.45, y - r * 0.35, r * 0.24, 0, TAU), false)
}

/**
 * A wing hinged at the shoulder and pointing back, with a feathered trailing edge. `covert` is the
 * colour of the small feathers over the shoulder; `decor` draws on the wing in its own space.
 */
function wing(c: C, px: number, py: number, len: number, wid: number, color: string, covert: string, w: number, decor?: () => void): void {
  c.save()
  c.translate(px, py)
  c.rotate(w * -0.85 + 0.12)
  c.scale(1, 1 - Math.abs(w) * 0.1)
  const shape = () => {
    c.moveTo(5, -3)
    c.quadraticCurveTo(-len * 0.5, -wid, -len, -wid * 0.06)
    // Flight feathers: three rounded tips stepping back towards the body.
    c.quadraticCurveTo(-len * 1.02, wid * 0.4, -len * 0.74, wid * 0.42)
    c.quadraticCurveTo(-len * 0.8, wid * 0.8, -len * 0.52, wid * 0.72)
    c.quadraticCurveTo(-len * 0.56, wid * 1.04, -len * 0.3, wid * 0.9)
    c.quadraticCurveTo(-len * 0.1, wid * 0.88, 3, wid * 0.5)
    c.closePath()
  }
  fill(c, color, shape)
  inside(c, shape, () => {
    patch(c, covert, -len * 0.16, -wid * 0.18, len * 0.4, wid * 0.62, 0.1)
    decor?.()
    // The shafts of the long feathers.
    c.strokeStyle = 'rgba(10,20,24,0.32)'
    c.lineWidth = 1
    c.lineCap = 'round'
    for (const [ex, ey] of [[-0.74, 0.42], [-0.52, 0.72]]) {
      c.beginPath()
      c.moveTo(-len * 0.3, wid * 0.1)
      c.lineTo(len * ex, wid * ey)
      c.stroke()
    }
  })
  c.restore()
}

/** A tail hinged where it meets the body. `fork` cuts a notch in its end; `decor` draws on it. */
function tail(c: C, x: number, y: number, len: number, wid: number, color: string, tilt: number, fork: number, decor?: () => void): void {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  const shape = () => {
    c.moveTo(4, -wid * 0.42)
    c.lineTo(-len, -wid * 0.5)
    c.lineTo(-len * (1 - fork), 0)
    c.lineTo(-len, wid * 0.5)
    c.lineTo(4, wid * 0.42)
    c.closePath()
  }
  fill(c, color, shape)
  inside(c, shape, () => {
    decor?.()
    c.strokeStyle = 'rgba(10,20,24,0.3)'
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(-len * 0.9, 0)
    c.stroke()
  })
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

/** The colour of a closed eyelid on a bird whose face is black. */
const PALE_LID = '#aab4be'

/** How far the tail tips for a wing position: up as the wing comes down. */
const tip = (w: number): number => -w * 0.11

export const BIRDS: BirdKind[] = [
  {
    // Rhinoceros hornbill: black, with a white belly and a white tail crossed by a black band; a
    // huge pale bill, and on top of it an orange-red casque that curls up at the front.
    name: 'Hornbill',
    feathers: ['#23262d', '#ffc93c'],
    draw(c, { w, blink }) {
      tail(c, -15, 3, 27, 13, '#fbfaf3', tip(w), 0, () => {
        c.fillStyle = '#23262d'
        c.fillRect(-21, -9, 7, 18)
      })
      const body = () => c.ellipse(-2, 3, 17, 12, -0.15, 0, TAU)
      const neck = () => c.ellipse(7, -2, 8, 9, 0.5, 0, TAU)
      const head = () => c.arc(12, -7, 9, 0, TAU)
      figure(c, [['#23262d', body], ['#23262d', neck], ['#23262d', head]])
      within(c, body, () => {
        patch(c, '#f4f1e6', -8, 14, 13, 7)
        patch(c, 'rgba(255,255,255,0.1)', -2, -5, 13, 5, -0.15)
      })
      // The casque, then the bill under it.
      fill(c, '#f2572e', () => {
        c.moveTo(9, -15)
        c.quadraticCurveTo(21, -27, 37, -23)
        c.quadraticCurveTo(30, -18, 24, -11)
        c.closePath()
      })
      within(c, () => {
        c.moveTo(9, -15)
        c.quadraticCurveTo(21, -27, 37, -23)
        c.quadraticCurveTo(30, -18, 24, -11)
        c.closePath()
      }, () => patch(c, '#ffb23c', 16, -13, 9, 4, -0.5))
      const bill = () => {
        c.moveTo(18, -12)
        c.quadraticCurveTo(36, -14, 43, 2)
        c.quadraticCurveTo(31, -2, 19, 0)
        c.closePath()
      }
      fill(c, '#fff0b8', bill)
      inside(c, bill, () => {
        patch(c, '#ffc93c', 22, -7, 9, 7)
        bar(c, 20, -5, 39, -1, 'rgba(20,38,42,0.55)', 1.1)
      })
      eye(c, 13.5, -7.5, 3, blink, '#e23d2e', '#10181a', PALE_LID)
      wing(c, -2, 0, 26, 10.5, '#23262d', '#3a3f4a', w, () => bar(c, -25, 1, -25, 10, '#f4f1e6', 4))
    },
  },
  {
    // Blue-eared kingfisher: deep blue above with paler spots on the crown, rich orange below,
    // a white throat and a white blaze on the side of the neck. No orange behind the eye: the ear is blue.
    name: 'Kingfisher',
    feathers: ['#1d6fd6', '#f08a2c'],
    draw(c, { w, blink }) {
      tail(c, -13, 4, 12, 8, '#1553b0', tip(w), 0)
      const body = () => c.ellipse(-2, 3, 14, 11, 0, 0, TAU)
      const head = () => c.arc(10, -6, 10.5, 0, TAU)
      figure(c, [['#1d6fd6', body], ['#1d6fd6', head]])
      within(c, body, () => {
        patch(c, '#f08a2c', 1, 11, 15, 8.5)
        patch(c, '#ffb056', 4, 12, 7, 3)
      })
      within(c, head, () => {
        patch(c, '#f08a2c', 16, -1.5, 5, 2.4)
        patch(c, '#ffffff', 15, 3.5, 6, 3.2)
        patch(c, '#ffffff', 2.5, -1, 3, 4.2, 0.3)
        for (const [x, y] of [[4, -12], [8, -14.5], [12, -14], [6, -9], [1, -8]]) patch(c, '#6fd6ff', x, y, 1.2, 1.2)
      })
      // A long dagger of a bill: dark above, reddish below.
      const bill = () => poly(c, [18, -10.5, 43, -4, 18, -1])
      fill(c, '#2a2a30', bill)
      inside(c, bill, () => {
        c.fillStyle = '#d4552a'
        c.fillRect(16, -5.2, 30, 6)
      })
      eye(c, 13, -8, 3.2, blink)
      // Small red feet, tucked up.
      bar(c, -1, 13.5, 3, 15, '#e0452f', 1.8)
      wing(c, -2, 0, 20, 9, '#1553b0', '#1d6fd6', w, () => {
        for (const [x, y] of [[-5, -2], [-9, 1], [-13, -2], [-7, 4]]) patch(c, '#6fd6ff', x, y, 1.3, 1.3)
      })
    },
  },
  {
    // Blue-tailed bee-eater: slim and green, a bronze wash on the crown, a black mask edged with
    // blue, a yellow chin over a chestnut throat, and a blue tail with two long streamers.
    name: 'Bee-eater',
    feathers: ['#58b34a', '#2f8fd8'],
    draw(c, { w, blink }) {
      c.save()
      c.translate(-15, 2)
      c.rotate(tip(w))
      bar(c, -18, 0, -39, -1.5, OUT, 2.2)
      bar(c, -18, 1, -37, 4.5, OUT, 2.2)
      c.restore()
      tail(c, -15, 2, 21, 7.5, '#2f8fd8', tip(w), 0.12)
      const body = () => c.ellipse(-2, 2, 16, 8.5, -0.1, 0, TAU)
      const head = () => c.arc(12, -5, 8.5, 0, TAU)
      figure(c, [['#58b34a', body], ['#74bd48', head]])
      within(c, body, () => {
        patch(c, '#8fd06a', 2, 8, 12, 4)
        patch(c, '#3f9fdc', -14, 0, 6, 5)
      })
      within(c, head, () => {
        patch(c, '#a9843a', 9, -11, 8, 4.5, -0.1)
        patch(c, '#ffd84a', 16.5, 0.5, 6, 3)
        patch(c, '#b5562b', 11, 4.5, 7.5, 2.8)
        bar(c, 2, -5.8, 22, -4.8, '#14262a', 3.8)
        bar(c, 3, -8.4, 19, -7.6, '#5fc3ef', 1)
        bar(c, 4, -3, 18, -2.4, '#5fc3ef', 1)
      })
      fill(c, '#1e2224', () => {
        c.moveTo(19, -8)
        c.quadraticCurveTo(33, -8.5, 40, 1)
        c.quadraticCurveTo(30, -3.4, 19, -3)
        c.closePath()
      })
      if (blink) eye(c, 14, -5.4, 2.3, true, '', '', PALE_LID)
      else {
        fill(c, '#e23d2e', () => c.arc(14, -5.4, 2.3, 0, TAU), false)
        fill(c, '#10181a', () => c.arc(14.3, -5.4, 1.1, 0, TAU), false)
        fill(c, '#ffffff', () => c.arc(15, -6.2, 0.7, 0, TAU), false)
      }
      wing(c, -2, -1, 25, 7.5, '#3f9338', '#58b34a', w, () => {
        c.fillStyle = '#c9762e'
        c.fillRect(-27, -9, 8, 18)
      })
    },
  },
  {
    // Black-naped oriole: bright yellow, a black band through the eye to the back of the neck,
    // a pink bill, and black wings and tail edged with yellow.
    name: 'Oriole',
    feathers: ['#ffcd27', '#23262d'],
    draw(c, { w, blink }) {
      tail(c, -14, 4, 19, 9.5, '#23262d', tip(w), 0.05, () => {
        c.fillStyle = '#ffcd27'
        c.fillRect(-21, -6, 6, 12)
      })
      const body = () => c.ellipse(-2, 3, 15, 11, 0, 0, TAU)
      const head = () => c.arc(12, -6, 9.5, 0, TAU)
      figure(c, [['#ffcd27', body], ['#ffcd27', head]])
      within(c, body, () => {
        patch(c, '#ffe27a', 2, 10, 11, 4.5)
        patch(c, '#f2b90f', -8, -4, 9, 5, -0.2)
      })
      within(c, head, () =>
        fill(
          c,
          '#23262d',
          () => {
            c.moveTo(22, -9.5)
            c.quadraticCurveTo(12, -13.5, 0, -13)
            c.lineTo(0, -4)
            c.quadraticCurveTo(11, -5, 22, -4.5)
            c.closePath()
          },
          false,
        ),
      )
      const bill = () => poly(c, [20, -9.5, 35, -5, 20, -1.5])
      fill(c, '#f28ea0', bill)
      inside(c, bill, () => bar(c, 21, -5.3, 33, -5, 'rgba(120,40,60,0.6)', 1))
      if (blink) eye(c, 14, -7.4, 2.5, true, '', '', PALE_LID)
      else {
        fill(c, '#c0392b', () => c.arc(14, -7.4, 2.5, 0, TAU), false)
        fill(c, '#10181a', () => c.arc(14.3, -7.4, 1.2, 0, TAU), false)
        fill(c, '#ffffff', () => c.arc(15, -8.2, 0.8, 0, TAU), false)
      }
      wing(c, -2, 0, 23, 9.5, '#23262d', '#ffcd27', w, () => {
        c.fillStyle = '#ffcd27'
        c.fillRect(-16, -1, 5, 5)
        bar(c, -18, 6, -9, 8, '#ffcd27', 1.4)
      })
    },
  },
  {
    // Crimson sunbird (the male): crimson head, back and breast, a dark moustache, a glossy
    // blue-purple forecrown, an olive belly, a yellow rump and a long, down-curved bill.
    name: 'Sunbird',
    feathers: ['#d7203f', '#2c2a80'],
    draw(c, { w, blink }) {
      tail(c, -11, 3, 21, 6, '#2c2a80', tip(w), 0)
      const body = () => c.ellipse(-1, 3, 12.5, 9.5, 0, 0, TAU)
      const head = () => c.arc(10, -5, 8.2, 0, TAU)
      figure(c, [['#d7203f', body], ['#d7203f', head]])
      within(c, body, () => {
        patch(c, '#8a9145', -4, 11, 12, 6)
        patch(c, '#f2d23c', -11, 0, 4, 4)
        patch(c, '#f0486a', 3, 3, 6, 3)
      })
      within(c, head, () => {
        patch(c, '#3b2fa8', 12, -12.5, 8, 4.2, 0.2)
        bar(c, 12, -0.5, 17, 3, '#2c2a80', 2.2)
      })
      fill(c, '#1e2224', () => {
        c.moveTo(16, -7.5)
        c.quadraticCurveTo(31, -10.5, 39, 3)
        c.quadraticCurveTo(29, -4.6, 16, -3.6)
        c.closePath()
      })
      eye(c, 12, -5.5, 2.7, blink)
      wing(c, -1, 0, 18, 7.5, '#4a4130', '#7a6a3c', w)
    },
  },
  {
    // Green broadbill: round, short-tailed and leaf-green all over, with a black spot behind the
    // eye, three black bars across the wing and a tuft of feathers that almost hides its bill.
    name: 'Broadbill',
    feathers: ['#2fbe52', '#14262a'],
    draw(c, { w, blink }) {
      tail(c, -14, 7, 11, 8, '#249a42', tip(w), 0, () => {
        c.fillStyle = '#14262a'
        c.fillRect(-12, -5, 4, 10)
      })
      const body = () => c.ellipse(-1, 3, 16, 13.5, 0, 0, TAU)
      const head = () => c.arc(10, -5, 11, 0, TAU)
      figure(c, [['#2fbe52', body], ['#2fbe52', head]])
      within(c, body, () => {
        patch(c, '#63dc80', 3, 11, 12, 5.5)
        patch(c, '#26a548', -8, -6, 10, 5, -0.2)
      })
      within(c, head, () => {
        patch(c, '#14262a', 2.5, -4, 2.3, 3.3)
        patch(c, '#55d877', 9, -13, 8, 3.5)
      })
      fill(c, '#d5e04a', () => poly(c, [20, -2.5, 28.5, 0, 20, 3.2]))
      // The tuft over the bill.
      fill(c, '#5ddc7c', () => c.ellipse(19, -4.5, 5.6, 4.7, 0.2, 0, TAU))
      eye(c, 12.5, -7.5, 3.9, blink, '#2a2420', '#0c0f10')
      wing(c, -2, 1, 21, 10.5, '#27a548', '#2fbe52', w, () => {
        bar(c, -7, -6, -9, 8, '#14262a', 2.6)
        bar(c, -12, -6, -14, 8, '#14262a', 2.6)
        bar(c, -17, -5, -18.5, 6, '#14262a', 2.6)
      })
    },
  },
  {
    // Buffy fish owl: buff and brown with dark streaks down the breast, a pale face, yellow
    // eyes, a dark hooked bill, and ear tufts that stick out sideways.
    name: 'Fish owl',
    feathers: ['#d8a35a', '#8a5a2b'],
    draw(c, { w, blink }) {
      tail(c, -16, 8, 12, 9, '#9a6a35', tip(w), 0, () => {
        bar(c, -5, -6, -5, 6, '#5f3d1c', 2)
        bar(c, -9.5, -6, -9.5, 6, '#5f3d1c', 2)
      })
      // The ear tufts sit behind the head.
      fill(c, '#a8763a', () => poly(c, [4, -12, -9, -18, 1, -6]))
      fill(c, '#a8763a', () => poly(c, [15, -15, 27, -21, 21, -9]))
      const body = () => c.ellipse(-3, 4, 15, 12, 0, 0, TAU)
      const head = () => c.ellipse(9.5, -6, 12.5, 10.5, 0, 0, TAU)
      figure(c, [['#d8a35a', body], ['#c99348', head]])
      within(c, body, () => {
        patch(c, '#ecc98a', 2, 9, 11, 6)
        for (const [x, y] of [[-2, 7], [3, 9], [-7, 10], [7, 6], [-11, 7], [0, 13], [6, 12]]) bar(c, x, y, x - 0.6, y + 3.6, '#7a4d22', 1.7)
      })
      within(c, head, () => {
        patch(c, '#f3d8a4', 12.5, -4.5, 10, 8)
        // The brow that gives it its frown.
        bar(c, 3, -11.5, 12.5, -9.5, '#8a5a2b', 2)
        bar(c, 12.5, -9.5, 22, -11.5, '#8a5a2b', 2)
      })
      eye(c, 8, -6, 3.9, blink, '#ffd400')
      eye(c, 17, -6, 3.9, blink, '#ffd400')
      fill(c, '#4f5048', () => poly(c, [11, -2.2, 14.6, -2.2, 12.8, 2.6]))
      wing(c, -4, 1, 23, 11, '#8f6230', '#b98443', w, () => {
        bar(c, -9, -8, -10, 9, '#5f3d1c', 2)
        bar(c, -15, -7, -16, 8, '#5f3d1c', 2)
        bar(c, -20, -5, -20.5, 5, '#5f3d1c', 2)
      })
    },
  },
  {
    // Asian fairy-bluebird (the male): shining blue from the crown down the back to the base of
    // the tail, and black everywhere else, with a red eye.
    name: 'Fairy-bluebird',
    feathers: ['#2f8cff', '#1c1f2b'],
    draw(c, { w, blink }) {
      tail(c, -14, 4, 19, 9, '#1c1f2b', tip(w), 0.04, () => patch(c, '#2f8cff', 0, -1, 9, 4))
      const body = () => c.ellipse(-2, 3, 15, 10.5, 0, 0, TAU)
      const head = () => c.arc(12, -6, 9, 0, TAU)
      figure(c, [['#1c1f2b', body], ['#1c1f2b', head]])
      within(c, body, () => {
        patch(c, '#2f8cff', -6, -6, 17, 8, -0.12)
        patch(c, '#7fc0ff', -4, -8.5, 9, 2.4, -0.12)
      })
      within(c, head, () => {
        patch(c, '#2f8cff', 8, -13, 12, 7, 0.1)
        patch(c, '#7fc0ff', 9, -14, 6, 2)
      })
      fill(c, '#11141c', () => poly(c, [19, -8.5, 32, -4.5, 19, -1.8]))
      eye(c, 14, -5.5, 2.8, blink, '#e23d2e', '#10181a', PALE_LID)
      wing(c, -2, 1, 23, 9.5, '#1c1f2b', '#2c3144', w)
    },
  },
]

export const SPRITE_W = 116
export const SPRITE_H = 92
const SPRITE_CX = 62
const SPRITE_CY = 50

/** Wing positions painted for each bird, from raised to down, and which of them is level. */
export const WING_FRAMES = 7
export const LEVEL_FRAME = 3
/** A bird's sprites: the wing positions with eyes open, then the same again with eyes closed. */
export type BirdSprites = HTMLCanvasElement[][]

function bakeOne(kind: number, wingPos: number, blink: boolean, px: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(SPRITE_W * px)
  cv.height = Math.ceil(SPRITE_H * px)
  const c = cv.getContext('2d') as C
  c.scale(px, px)
  c.translate(SPRITE_CX, SPRITE_CY)
  BIRDS[kind].draw(c, { w: wingPos, blink })
  return cv
}

/** Every bird in every wing position, eyes open and closed, drawn once at the screen's resolution. */
export function bakeBirds(px: number): BirdSprites {
  const beats = Array.from({ length: WING_FRAMES }, (_, i) => (i / (WING_FRAMES - 1)) * 2 - 1)
  return BIRDS.map((_, kind) => [...beats.map((w) => bakeOne(kind, w, false, px)), ...beats.map((w) => bakeOne(kind, w, true, px))])
}

/** Draws a baked bird with its body centred on (x, y), in whatever units the context is using. */
export function drawBird(c: C, sprites: BirdSprites, kind: number, frame: number, x: number, y: number, angle: number, scale = 1, blink = false): void {
  const cv = sprites[kind % sprites.length][frame + (blink ? WING_FRAMES : 0)]
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
  if (scale !== 1) c.scale(scale, scale)
  c.drawImage(cv, -SPRITE_CX, -SPRITE_CY, SPRITE_W, SPRITE_H)
  c.restore()
}

/** Which wing frame to show: quick beats while climbing, slower while falling. The wing sweeps smoothly down and back. */
export function wingFrame(time: number, vy: number, seed = 0): number {
  const beat = Math.sin((time + seed) * (vy < 60 ? 3.75 : 1.75) * TAU)
  return Math.round(((beat + 1) / 2) * (WING_FRAMES - 1))
}

/** Whether a bird's eyes are shut just now: a quick blink every few seconds, at its own moment. */
export function blinking(time: number, seed = 0): boolean {
  return (time * 0.29 + seed * 3.7) % 1 < 0.035
}

/** Draws one bird straight onto a small canvas, for the bird picker and player lists. */
export function paintBirdIcon(cv: HTMLCanvasElement, kind: number, wingPos: number, cssSize: number, blink = false): void {
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  cv.width = Math.round(cssSize * dpr)
  cv.height = Math.round(cssSize * dpr)
  const c = cv.getContext('2d') as C
  const s = (cssSize * dpr) / 90
  c.scale(s, s)
  c.translate(49, 51)
  BIRDS[kind % BIRDS.length].draw(c, { w: wingPos, blink })
}
