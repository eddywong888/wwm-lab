/**
 * The gates. From above hangs the trunk of a strangler fig, wrapped in its own roots; from below
 * rises a carved timber post bound with rattan. Both are painted once and reused for every gate.
 */
import { FRUIT_R, gapAt, GATE_W, GROUND_Y, vineAt } from '../game/course.ts'
import type { Gate } from '../game/course.ts'
import { laneY, LANES_BOTTOM, LANES_TOP } from '../game/quiz.ts'
import type { Question } from '../game/quiz.ts'
import { seeded } from '../game/rng.ts'

type C = CanvasRenderingContext2D
const TAU = Math.PI * 2
const OUT = '#14262a'
/** Extra room on each side of the trunk for leaves and the post's cap. */
const PAD = 14
const SPR_W = GATE_W + PAD * 2
const SPR_H = 640

export interface GateSprites {
  top: HTMLCanvasElement
  bottom: HTMLCanvasElement
}

function canvas(px: number): [HTMLCanvasElement, C] {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(SPR_W * px)
  cv.height = Math.ceil(SPR_H * px)
  const c = cv.getContext('2d') as C
  c.scale(px, px)
  return [cv, c]
}

function paintFig(c: C): void {
  const rand = seeded(4407)
  const x0 = PAD
  const x1 = PAD + GATE_W
  const end = SPR_H
  const g = c.createLinearGradient(x0, 0, x1, 0)
  g.addColorStop(0, '#463628')
  g.addColorStop(0.45, '#7b644b')
  g.addColorStop(0.85, '#a98f6b')
  g.addColorStop(1, '#8a7253')
  c.fillStyle = g
  c.fillRect(x0, 0, GATE_W, end - 10)
  // Roots winding down the trunk.
  c.save()
  c.beginPath()
  c.rect(x0, 0, GATE_W, end - 6)
  c.clip()
  c.lineCap = 'round'
  for (let i = 0; i < 9; i++) {
    const bx = x0 + 4 + (i / 8) * (GATE_W - 8)
    const amp = 4 + rand() * 7
    const freq = 0.012 + rand() * 0.014
    const ph = rand() * TAU
    c.strokeStyle = i % 2 ? 'rgba(196,172,134,0.75)' : 'rgba(52,39,29,0.7)'
    c.lineWidth = 2.5 + rand() * 4
    c.beginPath()
    for (let y = -10; y <= end; y += 12) {
      const x = bx + Math.sin(y * freq + ph) * amp
      if (y === -10) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }
  for (let i = 0; i < 26; i++) {
    c.fillStyle = `rgba(74,150,92,${0.25 + rand() * 0.35})`
    c.beginPath()
    c.ellipse(x0 + rand() * GATE_W, rand() * end, 4 + rand() * 9, 3 + rand() * 6, rand() * TAU, 0, TAU)
    c.fill()
  }
  c.restore()
  c.strokeStyle = OUT
  c.lineWidth = 2.6
  c.beginPath()
  c.moveTo(x0, 0)
  c.lineTo(x0, end - 14)
  c.moveTo(x1, 0)
  c.lineTo(x1, end - 14)
  c.stroke()

  // Ferns growing out of the trunk just above its end.
  c.lineCap = 'round'
  for (const side of [-1, 1]) {
    const bx = side < 0 ? x0 + 4 : x1 - 4
    for (let k = 0; k < 4; k++) {
      const a = -0.25 - k * 0.3
      const len = 22 - k * 2
      c.strokeStyle = k % 2 ? '#2f8b47' : '#49ad5c'
      c.lineWidth = 5.5
      c.beginPath()
      c.moveTo(bx, end - 30)
      c.quadraticCurveTo(bx + side * len * 0.6, end - 34 + Math.sin(a) * len, bx + side * Math.cos(a) * len * 0.75, end - 28 + Math.sin(a) * len * 1.3)
      c.stroke()
    }
  }
  // The knot of roots the trunk ends in. Its flat underside is the top edge of the gap.
  const kx = x0 - 6
  const kw = GATE_W + 12
  c.beginPath()
  c.roundRect(kx, end - 30, kw, 30 - 1.3, [12, 12, 8, 8])
  const kg = c.createLinearGradient(kx, 0, kx + kw, 0)
  kg.addColorStop(0, '#3d2f24')
  kg.addColorStop(0.6, '#6f5943')
  kg.addColorStop(1, '#93795a')
  c.fillStyle = kg
  c.fill()
  c.strokeStyle = OUT
  c.lineWidth = 2.6
  c.stroke()
  c.strokeStyle = 'rgba(196,172,134,0.6)'
  c.lineWidth = 2.4
  for (let i = 0; i < 6; i++) {
    const x = kx + 9 + i * ((kw - 18) / 5)
    c.beginPath()
    c.moveTo(x, end - 26)
    c.quadraticCurveTo(x + (i % 2 ? 5 : -5), end - 15, x + (i % 2 ? -2 : 2), end - 5)
    c.stroke()
  }
}

function paintPost(c: C): void {
  const x0 = PAD
  const x1 = PAD + GATE_W
  const g = c.createLinearGradient(x0, 0, x1, 0)
  g.addColorStop(0, '#553120')
  g.addColorStop(0.5, '#8c5631')
  g.addColorStop(0.9, '#bd7c42')
  g.addColorStop(1, '#9a6234')
  c.fillStyle = g
  c.fillRect(x0, 20, GATE_W, SPR_H)
  c.strokeStyle = 'rgba(50,26,14,0.28)'
  c.lineWidth = 1.2
  for (let i = 1; i < 7; i++) {
    const x = x0 + (i * GATE_W) / 7
    c.beginPath()
    c.moveTo(x, 34)
    c.lineTo(x + (i % 2 ? 1.5 : -1.5), SPR_H)
    c.stroke()
  }
  // Carved bands: a row of diamonds between two grooves.
  for (let y = 56; y < SPR_H; y += 104) {
    c.fillStyle = '#44261a'
    c.fillRect(x0, y, GATE_W, 30)
    c.fillStyle = '#e3c58a'
    c.fillRect(x0, y + 2.5, GATE_W, 2)
    c.fillRect(x0, y + 25.5, GATE_W, 2)
    for (let i = 0; i < 4; i++) {
      const cx = x0 + 9.25 + i * 18.5
      c.fillStyle = i % 2 ? '#e03a4e' : '#ffd45e'
      c.beginPath()
      c.moveTo(cx, y + 7)
      c.lineTo(cx + 7, y + 15)
      c.lineTo(cx, y + 23)
      c.lineTo(cx - 7, y + 15)
      c.closePath()
      c.fill()
    }
  }
  c.strokeStyle = OUT
  c.lineWidth = 2.6
  c.beginPath()
  c.moveTo(x0, 22)
  c.lineTo(x0, SPR_H)
  c.moveTo(x1, 22)
  c.lineTo(x1, SPR_H)
  c.stroke()
  // The cap. Its flat top is the bottom edge of the gap.
  const kx = x0 - 6
  const kw = GATE_W + 12
  c.beginPath()
  c.roundRect(kx, 1.3, kw, 24, [7, 7, 4, 4])
  const kg = c.createLinearGradient(kx, 0, kx + kw, 0)
  kg.addColorStop(0, '#6a3d24')
  kg.addColorStop(0.6, '#b5733d')
  kg.addColorStop(1, '#dc9a55')
  c.fillStyle = kg
  c.fill()
  c.strokeStyle = OUT
  c.stroke()
  // Rattan binding under the cap.
  c.fillStyle = '#e3c58a'
  c.fillRect(x0, 26, GATE_W, 12)
  c.strokeStyle = '#a5823f'
  c.lineWidth = 1.4
  for (let x = x0 - 6; x < x1; x += 7) {
    c.beginPath()
    c.moveTo(Math.max(x0, x), x < x0 ? 26 + (x0 - x) * 1.7 : 26)
    c.lineTo(Math.min(x1, x + 7), 38)
    c.stroke()
  }
  c.strokeStyle = OUT
  c.lineWidth = 2
  c.strokeRect(x0, 26, GATE_W, 12)
}

export function bakeGates(px: number): GateSprites {
  const [top, tc] = canvas(px)
  paintFig(tc)
  const [bottom, bc] = canvas(px)
  paintPost(bc)
  return { top, bottom }
}

/** Snow lying on top of a post, thicker as it goes on falling. */
function snowCap(c: C, x: number, y: number, k: number): void {
  const deep = 2 + 5 * k
  c.beginPath()
  c.roundRect(x - 8, y - deep + 2, GATE_W + 16, deep + 3, [deep, deep, 3, 3])
  c.globalAlpha = Math.min(1, 0.4 + k)
  c.fillStyle = '#f4f8fc'
  c.fill()
  c.globalAlpha = 1
}

/** The colours the answer tiles are edged in. A word keeps its colour wherever it hangs, so it gives nothing away. */
const EDGES = ['#e03a4e', '#2f55c8', '#1c8a84', '#d9862b', '#7a3fa8']

/** A colour for each word of a row, no two alike. */
function edgeColors(words: string[]): string[] {
  const used = new Set<number>()
  return words.map((word) => {
    let h = 0
    for (const ch of word.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    let k = h % EDGES.length
    while (used.has(k)) k = (k + 1) % EDGES.length
    used.add(k)
    return EDGES[k]
  })
}

const TILE_FACE = "'Figtree', system-ui, sans-serif"
/** The widest a tile's word may be before the whole row is set smaller. */
const TILE_TEXT = 164
const TILE_H = 60

/**
 * A row of answers in a quiz race: paper tiles hung one above the other on a cord, in the same
 * letters as the question card, so each reads as the piece that fits its slot. Every tile in a row
 * is set at one size, so neither a long word nor a short one stands out.
 */
function drawAnswers(c: C, g: Gate, q: Question): void {
  const x = g.x + g.w / 2
  const n = q.options.length
  c.strokeStyle = 'rgba(255,255,255,0.4)'
  c.lineWidth = 2
  c.setLineDash([4, 12])
  c.lineCap = 'round'
  for (let k = 1; k < n; k++) {
    const y = LANES_TOP + (k / n) * (LANES_BOTTOM - LANES_TOP)
    c.beginPath()
    c.moveTo(x - 200, y)
    c.lineTo(x + 80, y)
    c.stroke()
  }
  c.setLineDash([])
  c.lineCap = 'butt'
  // The cord the tiles hang on.
  c.strokeStyle = OUT
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(x, 0)
  c.lineTo(x, laneY(n - 1, n))
  c.stroke()
  let size = 32
  c.font = `800 ${size}px ${TILE_FACE}`
  const widest = Math.max(...q.options.map((o) => c.measureText(o).width))
  if (widest > TILE_TEXT) size = (size * TILE_TEXT) / widest
  c.font = `800 ${size}px ${TILE_FACE}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  // Coloured in a fixed order of the words, not of the lanes, so a word keeps its colour when it is asked again.
  const sorted = [...q.options].sort()
  const colours = edgeColors(sorted)
  for (let k = 0; k < n; k++) {
    const word = q.options[k]
    const y = laneY(k, n)
    const w = Math.max(96, c.measureText(word).width + 48)
    // A hard shadow in the word's own colour, then the paper.
    c.beginPath()
    c.roundRect(x - w / 2, y - TILE_H / 2 + 7, w, TILE_H, 18)
    c.fillStyle = colours[sorted.indexOf(word)]
    c.fill()
    c.strokeStyle = OUT
    c.lineWidth = 3
    c.stroke()
    c.beginPath()
    c.roundRect(x - w / 2, y - TILE_H / 2, w, TILE_H, 18)
    c.fillStyle = '#f3f8ee'
    c.fill()
    c.stroke()
    c.fillStyle = OUT
    c.fillText(word, x, y + 1)
  }
  c.textBaseline = 'alphabetic'
}

/** `snow` runs from 0 to 1 when it is snowing: how much has settled on the posts. */
export function drawGate(c: C, sprites: GateSprites, g: Gate, clock: number, snow = 0, q: Question | null = null): void {
  if (g.kind === 6) {
    if (q) drawAnswers(c, g, q)
    return
  }
  const mid = gapAt(g, clock)
  const top = mid - g.gapH / 2
  const bottom = mid + g.gapH / 2
  const shown = Math.min(SPR_H, GROUND_Y + 6 - bottom)
  const k = sprites.bottom.height / SPR_H
  if (g.kind === 5) {
    // A post with a fruit swinging on a vine above it.
    if (shown > 0) c.drawImage(sprites.bottom, 0, 0, sprites.bottom.width, shown * k, g.x - PAD, bottom, SPR_W, shown)
    if (snow > 0.02) snowCap(c, g.x, bottom, snow)
    drawVine(c, g, clock)
    return
  }
  // A tunnel is several trunks and posts standing shoulder to shoulder. A low bough has no posts.
  const n = Math.max(1, Math.ceil(g.w / GATE_W))
  for (let i = 0; i < n; i++) {
    const x = g.x + (n > 1 ? (i * (g.w - GATE_W)) / (n - 1) : 0)
    c.drawImage(sprites.top, x - PAD, top - SPR_H, SPR_W, SPR_H)
    if (shown > 0 && g.kind !== 4) {
      c.drawImage(sprites.bottom, 0, 0, sprites.bottom.width, shown * k, x - PAD, bottom, SPR_W, shown)
      if (snow > 0.02) snowCap(c, x, bottom, snow)
    }
  }
  if (g.kind === 4) {
    // The bough itself: one mossy limb along the underside. Its flat bottom is the top edge of the gap.
    c.beginPath()
    c.roundRect(g.x - 16, top - 20, g.w + 32, 20, [10, 10, 5, 5])
    const bg = c.createLinearGradient(0, top - 20, 0, top)
    bg.addColorStop(0, '#7a8f3c')
    bg.addColorStop(0.45, '#6a4a2a')
    bg.addColorStop(1, '#3d2a1a')
    c.fillStyle = bg
    c.fill()
    c.strokeStyle = OUT
    c.lineWidth = 2.6
    c.stroke()
    c.fillStyle = '#9fb84a'
    for (let x = g.x - 6; x < g.x + g.w + 8; x += 23) {
      c.beginPath()
      c.ellipse(x, top - 18, 9, 4, 0, 0, TAU)
      c.fill()
    }
  }
  if (g.amp > 0) {
    // A sliding gap wears a bright band on both lips, so it reads as the one that moves.
    c.fillStyle = '#ffd45e'
    c.strokeStyle = '#0f3b30'
    c.lineWidth = 2
    for (const y of [top - 9, bottom + 2]) {
      c.beginPath()
      c.rect(g.x - 4, y, g.w + 8, 7)
      c.fill()
      c.stroke()
    }
  }
}

function drawVine(c: C, g: Gate, clock: number): void {
  const v = vineAt(g, clock)
  const lean = Math.atan2(v.x - v.ax, v.y - v.ay)
  c.lineCap = 'round'
  c.strokeStyle = OUT
  c.lineWidth = 8
  c.beginPath()
  c.moveTo(v.ax, v.ay)
  c.lineTo(v.x, v.y)
  c.stroke()
  c.strokeStyle = '#4f8a3a'
  c.lineWidth = 4.5
  c.stroke()
  // Leaves down the vine, and the fruit: a spiky green one, heavy enough to mind.
  c.save()
  c.translate(v.ax, v.ay)
  c.rotate(-lean)
  const len = Math.hypot(v.x - v.ax, v.y - v.ay)
  c.fillStyle = '#6fae45'
  c.strokeStyle = OUT
  c.lineWidth = 1.4
  for (let y = 70, side = 1; y < len - FRUIT_R - 14; y += 46, side = -side) {
    c.beginPath()
    c.ellipse(side * 9, y, 10, 4.5, side * 0.6, 0, TAU)
    c.fill()
    c.stroke()
  }
  c.translate(0, len)
  c.beginPath()
  const spikes = 14
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU
    const r = i % 2 === 0 ? FRUIT_R + 3 : FRUIT_R - 4
    c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
  }
  c.closePath()
  const fg = c.createRadialGradient(-8, -9, 3, 0, 0, FRUIT_R + 3)
  fg.addColorStop(0, '#dfe07a')
  fg.addColorStop(0.6, '#9fb03e')
  fg.addColorStop(1, '#5d7426')
  c.fillStyle = fg
  c.fill()
  c.strokeStyle = OUT
  c.lineWidth = 2.6
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

/** The finish: two bamboo poles with a garland of flowers strung between them. */
export function drawFinish(c: C, x: number, time: number): void {
  const left = x - 70
  const right = x + 70
  const topY = 150
  c.lineCap = 'round'
  for (const px of [left, right]) {
    c.strokeStyle = OUT
    c.lineWidth = 11
    c.beginPath()
    c.moveTo(px, GROUND_Y + 4)
    c.lineTo(px, topY)
    c.stroke()
    c.strokeStyle = '#c9b458'
    c.lineWidth = 7
    c.stroke()
    c.strokeStyle = 'rgba(90,74,30,0.6)'
    c.lineWidth = 1.6
    for (let y = topY + 36; y < GROUND_Y; y += 62) {
      c.beginPath()
      c.moveTo(px - 3.5, y)
      c.lineTo(px + 3.5, y)
      c.stroke()
    }
  }
  const colors = ['#e03a4e', '#ffd45e', '#ffffff', '#ff8fb0']
  for (const [sag, n, size] of [[46, 13, 6.5], [92, 15, 5.2]] as const) {
    c.strokeStyle = '#2f6b3f'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(left, topY + 6)
    c.quadraticCurveTo(x, topY + 6 + sag * 2, right, topY + 6)
    c.stroke()
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const fx = left + (right - left) * t
      const fy = topY + 6 + sag * 2 * 2 * t * (1 - t) + Math.sin(time * 2 + i) * 1.5
      c.fillStyle = colors[i % colors.length]
      c.beginPath()
      c.arc(fx, fy, size, 0, TAU)
      c.fill()
      c.fillStyle = 'rgba(20,38,42,0.35)'
      c.beginPath()
      c.arc(fx, fy, size * 0.3, 0, TAU)
      c.fill()
    }
  }
}
