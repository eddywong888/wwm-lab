/** Brushes shared by every backdrop: strips that repeat sideways, ridgelines, tree crowns, palms and a stilt house. */
export type C = CanvasRenderingContext2D
export const TAU = Math.PI * 2

export interface Strip {
  canvas: HTMLCanvasElement
  /** Width of one repeat, in world units. */
  w: number
  y: number
  h: number
  /** How fast it scrolls compared with the gates (1 = same speed). */
  par: number
}

export type Rgb = [number, number, number]
export const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
export const mix = (a: Rgb, b: Rgb, t: number): string =>
  `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`

export function makeStrip(w: number, y: number, h: number, par: number, px: number, paint: (c: C) => void): Strip {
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
export function ridge(rand: () => number, w: number, base: number, waves: [number, number][]): (x: number) => number {
  const terms = waves.map(([k, amp]) => ({ k, amp, ph: rand() * TAU }))
  return (x) => {
    let y = base
    for (const t of terms) y += Math.sin((x / w) * TAU * t.k + t.ph) * t.amp
    return y
  }
}

export function fillBelow(c: C, w: number, line: (x: number) => number, bottom: number, paint: string | CanvasGradient, stepX = 6): void {
  c.beginPath()
  c.moveTo(0, bottom)
  for (let x = 0; x <= w; x += stepX) c.lineTo(x, line(x))
  c.lineTo(w, line(w))
  c.lineTo(w, bottom)
  c.closePath()
  c.fillStyle = paint
  c.fill()
}

export function blob(c: C, x: number, y: number, r: number, color: string, alpha = 1): void {
  c.globalAlpha = alpha
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = color
  c.fill()
  c.globalAlpha = 1
}

/** Draws something that may hang over the strip's edge a second time on the other side. */
export function wrapped(c: C, w: number, x: number, reach: number, draw: () => void): void {
  draw()
  for (const dx of x < reach ? [w] : x > w - reach ? [-w] : []) {
    c.save()
    c.translate(dx, 0)
    draw()
    c.restore()
  }
}

/** A rounded tree crown, lit from the upper right where the sun is. */
export function crown(c: C, x: number, y: number, r: number, dark: string, mid: string, light: string): void {
  blob(c, x, y, r, dark)
  blob(c, x + r * 0.2, y - r * 0.22, r * 0.72, mid, 0.85)
  blob(c, x + r * 0.42, y - r * 0.45, r * 0.34, light, 0.6)
}

export function tallTree(c: C, x: number, groundY: number, height: number, r: number, trunk: string, colors: [string, string, string]): void {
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

export function palm(c: C, x: number, groundY: number, height: number, lean: number, color: string): void {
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

/** A kampung house on stilts over the water, with a ladder, a jetty and a boat. */
export function stiltHouse(c: C, x: number, floorY: number, s: number, lit: boolean): void {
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

