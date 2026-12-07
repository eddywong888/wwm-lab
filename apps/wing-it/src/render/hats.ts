/**
 * The hats, drawn in code like the birds. Each is drawn with (0, 0) at the top of a head about
 * 10 units in radius, the bird facing right.
 */
type C = CanvasRenderingContext2D

const OUT = '#14262a'
const TAU = Math.PI * 2

function shape(c: C, color: string, build: () => void, line = 2): void {
  c.beginPath()
  build()
  c.fillStyle = color
  c.fill()
  if (line > 0) {
    c.lineWidth = line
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

const DRAW: ((c: C) => void)[] = [
  // Leaf: one green leaf laid over the head, its stalk standing up at the back.
  (c) => {
    c.strokeStyle = OUT
    c.lineWidth = 2
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-6, -1)
    c.quadraticCurveTo(-9, -6, -7, -9)
    c.stroke()
    shape(c, '#4cae4f', () => {
      c.moveTo(-8, 0)
      c.quadraticCurveTo(0, -11, 11, -2)
      c.quadraticCurveTo(1, 3, -8, 0)
    })
    c.lineWidth = 1.3
    c.beginPath()
    c.moveTo(-6, -0.5)
    c.quadraticCurveTo(1, -4, 9, -2)
    c.stroke()
  },
  // Hibiscus: the red flower, worn towards the back of the head.
  (c) => {
    c.save()
    c.translate(-3, -3)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - 1.2
      shape(c, '#e03a4e', () => c.ellipse(Math.cos(a) * 4.6, Math.sin(a) * 4.6, 4.4, 3.4, a, 0, TAU), 1.6)
    }
    shape(c, '#ffd45e', () => c.arc(0, 0, 2.6, 0, TAU), 1.4)
    c.restore()
  },
  // Straw hat: wide and pointed, with a dark band.
  (c) => {
    shape(c, '#e8c36a', () => {
      c.moveTo(-15, 1)
      c.lineTo(0, -11)
      c.lineTo(15, 1)
      c.quadraticCurveTo(0, 5, -15, 1)
    })
    c.strokeStyle = '#a9792c'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(-8.5, -3.5)
    c.quadraticCurveTo(0, -1, 8.5, -3.5)
    c.moveTo(-4.5, -7)
    c.quadraticCurveTo(0, -5.8, 4.5, -7)
    c.stroke()
  },
  // Party hat: a striped cone with a pom-pom.
  (c) => {
    const cone = () => poly(c, [-7.5, 1, 1, -19, 8.5, 1])
    shape(c, '#1c8a84', cone)
    c.save()
    c.beginPath()
    cone()
    c.clip()
    c.strokeStyle = '#ffd45e'
    c.lineWidth = 3
    for (const y of [-3, -10]) {
      c.beginPath()
      c.moveTo(-10, y + 2)
      c.lineTo(11, y - 3)
      c.stroke()
    }
    c.restore()
    c.beginPath()
    cone()
    c.lineWidth = 2
    c.strokeStyle = OUT
    c.stroke()
    shape(c, '#e03a4e', () => c.arc(1, -20, 3.2, 0, TAU), 1.6)
  },
  // Scholar cap: a flat board on a band, with a gold tassel.
  (c) => {
    shape(c, '#2b3440', () => {
      c.moveTo(-7.5, -5)
      c.lineTo(7.5, -5)
      c.lineTo(8, 1)
      c.quadraticCurveTo(0, 3.5, -8, 1)
      c.closePath()
    })
    shape(c, '#3a4553', () => poly(c, [-14, -6.5, 0, -11.5, 14, -6.5, 0, -1.5]))
    c.strokeStyle = '#ffc93c'
    c.lineWidth = 1.8
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(0, -6.5)
    c.lineTo(-10, -5)
    c.lineTo(-10.5, 2)
    c.stroke()
    shape(c, '#ffc93c', () => c.arc(-10.5, 3, 2, 0, TAU), 1.2)
  },
  // Crown: gold, with three jewels.
  (c) => {
    shape(c, '#ffc93c', () => poly(c, [-9, 1, -10.5, -10, -5, -4.5, 0, -12.5, 5, -4.5, 10.5, -10, 9, 1]))
    c.fillStyle = '#e03a4e'
    c.beginPath()
    c.arc(0, -3, 1.9, 0, TAU)
    c.fill()
    c.fillStyle = '#1c8a84'
    for (const x of [-5.5, 5.5]) {
      c.beginPath()
      c.arc(x, -1.6, 1.4, 0, TAU)
      c.fill()
    }
  },
]

/** Where the top of each bird's head is, how far the hat leans back, and how big the head is against the usual one. */
const CROWN: [x: number, y: number, lean: number, size: number][] = [
  [6.5, -13, -0.42, 0.9], // Hornbill: behind the casque
  [9, -15.5, -0.12, 1.02], // Kingfisher
  [11, -12.5, -0.12, 0.86], // Bee-eater
  [11, -14.5, -0.12, 0.94], // Oriole
  [9, -12.2, -0.12, 0.82], // Sunbird
  [9, -15, -0.12, 1.06], // Broadbill
  [9.5, -15.5, -0.06, 1.12], // Fish owl
  [11, -14, -0.12, 0.9], // Fairy-bluebird
]

/** Draws hat number `hat` on a bird of this kind, in the bird's own coordinates. */
export function drawHat(c: C, kind: number, hat: number): void {
  const draw = DRAW[hat - 1]
  if (!draw) return
  const [x, y, lean, size] = CROWN[kind % CROWN.length]
  c.save()
  c.translate(x, y)
  c.rotate(lean)
  c.scale(size, size)
  draw(c)
  c.restore()
}
