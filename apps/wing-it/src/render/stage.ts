/**
 * The one canvas behind every screen. It owns the animation loop and the painted artwork, and each
 * frame asks its current driver (the idle scene, or a flight) what to show.
 */
import { drawWeather } from './weather.ts'
import type { Item } from '../game/course.ts'
import { flightType } from '../game/physics.ts'
import { GROUND_Y, WORLD_H } from '../game/course.ts'
import { LANES_BOTTOM, LANES_TOP } from '../game/quiz.ts'
import type { Course } from '../game/course.ts'
import { BIRDS, bakeBirds, drawBird, wingFrame } from './birds.ts'
import type { BirdSprites } from './birds.ts'
import { bakeGates, drawFinish, drawGate } from './gates.ts'
import type { GateSprites } from './gates.ts'
import { Particles } from './particles.ts'
import { Scene } from './scene.ts'

type C = CanvasRenderingContext2D
const TAU = Math.PI * 2
const DISPLAY = "'Bagel Fat One', 'Figtree', system-ui, sans-serif"
const TEXT = "'Figtree', system-ui, sans-serif"

export interface BirdDraw {
  kind: number
  /** The hat it wears, or 0. */
  hat?: number
  x: number
  y: number
  vy: number
  /** 0 waiting, 1 flying, 2 crashed, 3 finished, 4 away. */
  state: number
  shield: boolean
  /** The catch-up wind is behind it. */
  wind?: boolean
  /** Shown above the bird. Left out for this device's own bird. */
  name?: string
  me?: boolean
  /** Drawn at the standard size: body sizes do not differ in this flight. */
  plain?: boolean
}

/** Whether a gate has scrolled off the left of the screen. Answer boards hang well out to either side of their cord. */
const gone = (g: { x: number; w: number; kind: number }, camX: number): boolean => g.x + g.w + (g.kind === 6 ? 110 : 20) < camX

export interface StripMark {
  kind: number
  /** 0 at the start, 1 at the finish. */
  p: number
  me: boolean
}

export interface Hud {
  gates: number
  total: number | null
  best: number | null
  /**
   * The question card of a quiz race. `text` has ___ where the answer goes (or no blank at all, for
   * a spelling); `slot` is the longest answer, which sizes the blank; `fill` is the right answer
   * once the question has been answered, and `right` whether this bird gave it. `lanes` is how many
   * answers the next row has, which decides where the card sits.
   */
  card?: { text: string; slot: string; fill: string | null; right: boolean; lanes: number } | null
  /** Everyone's right answers so far in a grammar race, best first. */
  scores?: { name: string; score: number; me: boolean }[] | null
  strip: StripMark[] | null
  /** Big text in the middle of the screen: the countdown. */
  call: string | null
  /** Small text under it: the name of the course. */
  note: string | null
  /** What this device's bird is holding. */
  feather: boolean
  seed: boolean
  boost: boolean
  /** The catch-up wind is behind this device's bird. */
  wind?: boolean
  /** This bird's place in the race, such as "2nd of 4". */
  place?: string | null
  /** A short word when it gains or loses a place. */
  flash?: string | null
  /** 0 to 1: how much of the crash wait is left. Null when not waiting. */
  wait: number | null
  waitAt: { x: number; y: number } | null
}

export interface Frame {
  camX: number
  /** 0 first light, 1 full morning. */
  day: number
  course: Course | null
  /** Seconds into the flight, which is what sliding gates move by. */
  clock: number
  /** The sky over this flight (see render/weather.ts), which also decides the place it is flown through. */
  weather: number
  /** Feathers and seeds to draw. */
  items: Item[]
  birds: BirdDraw[]
  hud: Hud | null
}

export interface View {
  /** Width of the world on screen, in world units. */
  w: number
  /** Size in CSS pixels. */
  cssW: number
  cssH: number
}

export interface Driver {
  frame: (dt: number, view: View) => Frame
}

export class Stage {
  readonly fx = new Particles()
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: C
  private scene!: Scene
  private birds!: BirdSprites
  private gates!: GateSprites
  private baked = 0
  private readonly calm: boolean
  private driver: Driver
  private readonly idle: Driver
  private raf = 0
  private last = 0
  private stopped = false
  private scale = 1
  private dpr = 1
  private view: View = { w: 400, cssW: 400, cssH: 720 }
  private safeTop = 0
  private readonly observer: ResizeObserver

  constructor(canvas: HTMLCanvasElement, idle: Driver) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false }) as C
    this.idle = idle
    this.driver = idle
    this.calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.resize()
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.raf = requestAnimationFrame(this.tick)
  }

  /** Hands the canvas to a flight, or back to the idle scene with null. */
  setDriver(d: Driver | null): void {
    this.driver = d ?? this.idle
    this.fx.clear()
  }

  destroy(): void {
    this.stopped = true
    cancelAnimationFrame(this.raf)
    this.observer.disconnect()
  }

  /** A picture of the canvas as it is now, for the site's preview image. */
  snapshot(): string {
    return this.canvas.toDataURL('image/jpeg', 0.92)
  }

  private resize(): void {
    const cssW = Math.max(1, this.canvas.clientWidth)
    const cssH = Math.max(1, this.canvas.clientHeight)
    this.scale = cssH / WORLD_H
    // Draw no more than about two pixels per world unit: sharper than that costs speed for nothing.
    this.dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2, 2.2 / this.scale))
    const pw = Math.round(cssW * this.dpr)
    const ph = Math.round(cssH * this.dpr)
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw
      this.canvas.height = ph
    }
    this.view = { w: cssW / this.scale, cssW, cssH }
    const px = Math.ceil(this.scale * this.dpr * 4) / 4
    if (px !== this.baked) {
      this.baked = px
      this.scene = new Scene(px, this.calm)
      this.birds = bakeBirds(px)
      this.gates = bakeGates(px)
    }
    // The page sets scroll-padding-top to the notch's height, which is the only way to read it here.
    this.safeTop = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  }

  private tick = (now: number): void => {
    if (this.stopped) return
    this.raf = requestAnimationFrame(this.tick)
    const dt = this.last ? Math.min(0.25, (now - this.last) / 1000) : 0
    this.last = now
    const time = now / 1000
    let frame: Frame
    try {
      frame = this.driver.frame(dt, this.view)
    } catch (err) {
      // A broken flight must not freeze the page: fall back to the idle scene.
      console.error(err)
      this.driver = this.idle
      return
    }
    this.draw(frame, dt, time)
  }

  private draw(f: Frame, dt: number, time: number): void {
    const c = this.ctx
    const k = this.scale * this.dpr
    const vw = this.view.w
    c.setTransform(k, 0, 0, k, 0, 0)
    this.scene.use(f.weather)
    this.scene.drawBack(c, f.camX, vw, f.day, time, f.weather)
    // The weather lies behind the gates, birds and pickups, so it never hides what matters.
    if (f.weather) drawWeather(c, f.weather, f.camX, vw, time, this.calm, f.day)

    if (f.hud?.card && !f.hud.call) {
      // The question card lies behind the gates and the birds, so it never hides a post's edge or the bird being flown.
      c.save()
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      this.drawCard(c, f.hud.card, time)
      c.restore()
    }
    c.save()
    c.translate(-f.camX, 0)
    if (f.course) {
      const total = f.course.total
      // Find the first gate that could be on screen, then draw until they run off the right. The
      // search carries on from where it was last frame, since gates are not evenly spaced.
      if (this.gateCourse !== f.course) {
        this.gateCourse = f.course
        this.gateFrom = 0
      }
      let i = this.gateFrom
      for (let g = f.course.gate(i - 1); i > 0 && g && !gone(g, f.camX); g = f.course.gate(i - 1)) i -= 1
      for (let g = f.course.gate(i); g && gone(g, f.camX); g = f.course.gate(i)) i += 1
      this.gateFrom = i
      for (; ; i++) {
        const g = f.course.gate(i)
        // A fruit on a vine swings out well in front of its post.
        if (!g || g.x - 200 > f.camX + vw) break
        if (gone(g, f.camX)) continue
        drawGate(c, this.gates, g, f.clock, f.weather === 3 ? f.day : 0, f.course.question(i))
      }
      const finish = f.course.finishX
      if (finish !== null && total !== null && finish - 100 < f.camX + vw && finish + 100 > f.camX) drawFinish(c, finish, time)
    }
    for (const it of f.items) drawItem(c, it.kind, it.x, it.y + Math.sin(time * 3 + it.x) * 5, 1, time)
    for (const b of f.birds) if (!b.me) this.drawOne(c, b, time)
    for (const b of f.birds) if (b.me) this.drawOne(c, b, time)
    this.drawTags(c, f)
    this.fx.draw(c, dt)
    c.restore()

    this.scene.drawFront(c, f.camX, vw, time, f.weather, f.day)
    if (f.hud) {
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      this.drawHud(c, f, time)
    }
  }

  private gateCourse: Course | null = null
  private gateFrom = 0

  private drawOne(c: C, b: BirdDraw, time: number): void {
    const seed = b.kind * 0.37
    let y = b.y
    let angle = Math.max(-0.5, Math.min(1.1, b.vy / 620))
    let frame = wingFrame(time, b.vy, seed)
    let alpha = b.me ? 1 : 0.86
    if (b.state === 0) {
      y += Math.sin(time * 4 + seed * 9) * 5
      angle = 0
      frame = wingFrame(time, 0, seed)
    } else if (b.state === 2) {
      angle = time * 11 + seed
      frame = 0
    } else if (b.state === 4) {
      alpha = 0.4
      angle = 0
      frame = 1
    }
    if (b.wind) {
      // Three streaks of air streaming off behind the bird.
      c.strokeStyle = 'rgba(255,255,255,0.75)'
      c.lineCap = 'round'
      c.lineWidth = 2.5
      for (let k = 0; k < 3; k++) {
        const slide = ((time * 2.2 + k * 0.37 + seed) % 1) * 26
        const sx = b.x - 24 - slide
        const sy = y - 11 + k * 11
        c.globalAlpha = alpha * (1 - slide / 26) * 0.9
        c.beginPath()
        c.moveTo(sx, sy)
        c.lineTo(sx - 20, sy)
        c.stroke()
      }
    }
    if (b.shield && Math.floor(time * 9) % 2 === 0) alpha *= 0.4
    c.globalAlpha = alpha
    drawBird(c, this.birds, b.kind, frame, b.x, y, angle, b.plain ? 1 : bodyScale(b.kind), b.hat ?? 0)
    c.globalAlpha = 1
    if (b.shield) {
      c.strokeStyle = 'rgba(255,255,255,0.7)'
      c.lineWidth = 2
      c.beginPath()
      c.arc(b.x, y, 30, 0, TAU)
      c.stroke()
    }
  }

  /**
   * Name tags go on after every bird, so no bird covers one. On the start line the birds sit one
   * above the other, so each tag goes beside its bird; in flight it goes above, and tags that
   * would land on each other are stacked.
   */
  private drawTags(c: C, f: Frame): void {
    c.font = `700 13px ${TEXT}`
    c.textBaseline = 'alphabetic'
    c.lineWidth = 3.5
    c.lineJoin = 'round'
    const placed: { x: number; y: number; w: number }[] = []
    for (const b of f.birds) {
      if (!b.name) continue
      let text = b.name
      let w = c.measureText(text).width
      if (b.state === 0) {
        // Beside the bird, shortened if the edge of the screen is close.
        const room = Math.max(30, b.x - 30 - f.camX - 6)
        // Shortened by whole characters, so an emoji is never cut in half.
        const chars = [...text]
        while (w > room && chars.length > 1) {
          chars.pop()
          text = chars.join('').trimEnd() + '…'
          w = c.measureText(text).width
        }
        c.textAlign = 'right'
        this.tag(c, text, b.x - 30, b.y + 5)
        continue
      }
      // Stack upwards, and downwards once the top of the screen is reached.
      let y = Math.max(14, b.y - 34)
      let dir = -15
      for (let tries = 0; tries < 10 && placed.some((p) => Math.abs(p.x - b.x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < 15); tries++) {
        if (dir < 0 && y + dir < 14) dir = 15
        y += dir
      }
      placed.push({ x: b.x, y, w })
      c.textAlign = 'center'
      this.tag(c, text, b.x, y)
    }
  }

  private tag(c: C, text: string, x: number, y: number): void {
    c.strokeStyle = 'rgba(15,59,48,0.85)'
    c.strokeText(text, x, y)
    c.fillStyle = '#f3f8ee'
    c.fillText(text, x, y)
  }

  private outlined(c: C, text: string, x: number, y: number, fill = '#f3f8ee'): void {
    c.lineJoin = 'round'
    c.strokeStyle = '#0f3b30'
    c.strokeText(text, x, y)
    c.fillStyle = fill
    c.fillText(text, x, y)
  }

  private cardY: number | null = null
  private cardKey = ''
  private cardSince = 0

  /**
   * The question, as a paper card with a slot cut in it where the answer goes. Answered, the slot
   * is filled: green when the bird was right, red with the right answer when it was not. The card
   * floats on the line between two lanes, where no answer ever hangs, so it covers none of them.
   */
  private drawCard(c: C, card: NonNullable<Hud['card']>, time: number): void {
    const { cssW, cssH } = this.view
    const low = cssH < 480
    const edge = (LANES_TOP + (LANES_BOTTOM - LANES_TOP) / card.lanes) * this.scale
    this.cardY = this.cardY === null ? edge : this.cardY + (edge - this.cardY) * 0.12
    const key = card.text + (card.fill ?? '')
    if (key !== this.cardKey) {
      this.cardKey = key
      this.cardSince = time
    }
    const [before, after] = card.text.includes('___') ? card.text.split('___', 2).map((t) => t.trim()) : card.fill !== null ? ['', ''] : [card.text, '']
    const blank = card.text.includes('___') || card.fill !== null
    const word = card.fill ?? ''
    let size = low ? 20 : 25
    const face = (px: number) => `800 ${px}px ${TEXT}`
    const measure = (px: number) => {
      c.font = face(px)
      const space = px * 0.34
      const slotW = blank ? Math.max(c.measureText(card.slot).width, c.measureText(word).width, px * 1.4) + px * 0.9 : 0
      const bw = before ? c.measureText(before).width : 0
      const aw = after ? c.measureText(after).width : 0
      return { space, slotW, bw, aw, all: bw + aw + slotW + (before && blank ? space : 0) + (after && blank ? space : 0) }
    }
    let m = measure(size)
    const pad = size * 0.8
    const most = cssW - 40 - pad * 2
    if (m.all > most) {
      size = Math.max(13, (size * most) / m.all)
      m = measure(size)
    }
    // It settles into place with a small bounce each time what it says changes.
    const age = time - this.cardSince
    const pop = age < 0.22 ? 1 + 0.08 * Math.sin((age / 0.22) * Math.PI) : 1
    const h = size * 2.3
    const w = m.all + pad * 2
    c.translate(cssW / 2, this.cardY + Math.sin(time * 2.2) * 3)
    c.scale(pop, pop)
    // The paper, with the same hard shadow the buttons have.
    c.fillStyle = 'rgba(15,59,48,0.45)'
    c.beginPath()
    c.roundRect(-w / 2, -h / 2 + 5, w, h, h * 0.3)
    c.fill()
    c.fillStyle = '#f3f8ee'
    c.strokeStyle = '#0f3b30'
    c.lineWidth = 3
    c.beginPath()
    c.roundRect(-w / 2, -h / 2, w, h, h * 0.3)
    c.fill()
    c.stroke()
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.font = face(size)
    let x = -m.all / 2
    c.fillStyle = '#0f3b30'
    if (before) {
      c.fillText(before, x, 1)
      x += m.bw + (blank ? m.space : 0)
    }
    if (blank) {
      const sh = size * 1.55
      c.beginPath()
      c.roundRect(x, -sh / 2, m.slotW, sh, sh * 0.3)
      if (card.fill === null) {
        // An empty slot: the shape an answer will drop into.
        c.fillStyle = 'rgba(15,59,48,0.1)'
        c.fill()
        c.setLineDash([size * 0.3, size * 0.22])
        c.lineWidth = 2
        c.strokeStyle = 'rgba(15,59,48,0.6)'
        c.stroke()
        c.setLineDash([])
      } else {
        c.fillStyle = card.right ? '#1c8a6e' : '#e03a4e'
        c.fill()
        c.textAlign = 'center'
        c.fillStyle = '#ffffff'
        c.fillText(word, x + m.slotW / 2, 1)
        c.textAlign = 'left'
      }
      x += m.slotW + m.space
    }
    if (after) {
      c.fillStyle = '#0f3b30'
      c.fillText(after, x, 1)
    }
    if (card.fill !== null) {
      // A tab on the top edge says which it was.
      const label = card.right ? 'Yes!' : 'Not quite. It is:'
      const ts = Math.max(12, size * 0.56)
      c.font = `800 ${ts}px ${TEXT}`
      const tw = c.measureText(label).width + ts * 1.4
      const th = ts * 1.7
      c.beginPath()
      c.roundRect(-tw / 2, -h / 2 - th * 0.86, tw, th, th / 2)
      c.fillStyle = card.right ? '#1c8a6e' : '#e03a4e'
      c.fill()
      c.strokeStyle = '#0f3b30'
      c.lineWidth = 2.5
      c.stroke()
      c.textAlign = 'center'
      c.fillStyle = '#ffffff'
      c.fillText(label, 0, -h / 2 - th * 0.86 + th / 2 + 0.5)
    }
    c.textBaseline = 'alphabetic'
  }

  private drawHud(c: C, f: Frame, time: number): void {
    const hud = f.hud as Hud
    const { cssW, cssH } = this.view
    const top = this.safeTop + 14
    c.textBaseline = 'alphabetic'

    // Gates passed, top right.
    c.textAlign = 'right'
    c.font = `40px ${DISPLAY}`
    c.lineWidth = 7
    const count = String(hud.gates)
    const tail = hud.total !== null ? ` / ${hud.total}` : ''
    let right = cssW - 16
    if (tail) {
      c.font = `700 17px ${TEXT}`
      c.lineWidth = 4
      this.outlined(c, tail, right, top + 34)
      right -= c.measureText(tail).width
      c.font = `40px ${DISPLAY}`
      c.lineWidth = 7
    }
    this.outlined(c, count, right, top + 36)
    // What the bird is holding, under the count.
    let hx = cssW - 28
    for (const kind of [hud.feather ? 1 : 0, hud.seed ? 2 : 0]) {
      if (!kind) continue
      drawItem(c, kind, hx, top + (hud.best !== null ? 84 : 62), 0.8, time)
      hx -= 34
    }
    if (hud.boost || hud.wind) {
      c.textAlign = 'right'
      c.font = `700 15px ${TEXT}`
      c.lineWidth = 4
      this.outlined(c, hud.boost ? 'Burst!' : 'Tailwind', hx + 12, top + (hud.best !== null ? 90 : 68))
    }
    if (hud.best !== null) {
      c.textAlign = 'right'
      c.font = `700 15px ${TEXT}`
      c.lineWidth = 4
      this.outlined(c, `Best ${hud.best}`, cssW - 16, top + 60)
    }

    // The race strip: who is where between start and finish.
    if (hud.strip) {
      const x0 = 80
      const x1 = cssW - 118
      const y = top + 22
      c.lineCap = 'round'
      c.strokeStyle = 'rgba(15,59,48,0.75)'
      c.lineWidth = 9
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.stroke()
      c.strokeStyle = '#e8f0e2'
      c.lineWidth = 4
      c.stroke()
      // The finish: a small garland flower.
      c.fillStyle = '#0f3b30'
      c.beginPath()
      c.arc(x1, y, 8, 0, TAU)
      c.fill()
      c.fillStyle = '#e03a4e'
      c.beginPath()
      c.arc(x1, y, 5.5, 0, TAU)
      c.fill()
      c.fillStyle = '#ffd45e'
      c.beginPath()
      c.arc(x1, y, 2, 0, TAU)
      c.fill()
      const marks = [...hud.strip].sort((a, b) => Number(a.me) - Number(b.me))
      for (const m of marks) {
        const mx = x0 + (x1 - x0) * Math.max(0, Math.min(1, m.p))
        if (m.me) {
          c.fillStyle = '#ffd45e'
          c.strokeStyle = '#0f3b30'
          c.lineWidth = 2
          c.beginPath()
          c.arc(mx - 1, y, 14, 0, TAU)
          c.fill()
          c.stroke()
        }
        c.globalAlpha = m.me ? 1 : 0.92
        drawBird(c, this.birds, m.kind, 1, mx, y, 0, m.me ? 0.44 : 0.36)
        c.globalAlpha = 1
      }
    }

    // A phone on its side: the lanes of a grammar race fill the little height there is, so its score
    // list goes along the bank in one line, where no answer can hang, and stands in for the place.
    const low = cssH < 480 && !!hud.scores
    if (hud.place && hud.strip && !low) {
      c.textAlign = 'center'
      c.font = `700 17px ${TEXT}`
      c.lineWidth = 4
      this.outlined(c, hud.place, (80 + cssW - 118) / 2, top + 58)
    }
    if (hud.scores) {
      // The score list, down the right-hand side: this device's bird in the sun colour.
      c.lineWidth = 4
      const label = (s: { name: string; score: number; me: boolean }) => `${s.me ? 'You' : s.name.length > 9 ? s.name.slice(0, 8) + '…' : s.name}  ${s.score}`
      const face = (me: boolean, size: number) => `${me ? 800 : 600} ${size}px ${TEXT}`
      if (low) {
        c.textAlign = 'left'
        const gap = 22
        const widths = hud.scores.map((s) => {
          c.font = face(s.me, 14)
          return c.measureText(label(s)).width
        })
        let x = (cssW - widths.reduce((a, w) => a + w, gap * (widths.length - 1))) / 2
        hud.scores.forEach((s, i) => {
          c.font = face(s.me, 14)
          this.outlined(c, label(s), x, cssH - 10, s.me ? '#ffd45e' : undefined)
          x += widths[i] + gap
        })
      } else {
        c.textAlign = 'right'
        hud.scores.forEach((s, i) => {
          c.font = face(s.me, s.me ? 17 : 15)
          this.outlined(c, label(s), cssW - 16, top + 62 + i * 20, s.me ? '#ffd45e' : undefined)
        })
      }
    }
    if (hud.flash && !hud.call) {
      c.textAlign = 'center'
      let size = 30
      c.font = `${size}px ${DISPLAY}`
      const wide = c.measureText(hud.flash).width
      if (wide > cssW - 28) size = Math.max(16, (size * (cssW - 28)) / wide)
      c.font = `${size}px ${DISPLAY}`
      c.lineWidth = size * 0.2
      this.outlined(c, hud.flash, cssW / 2, top + 104)
    }

    if (hud.call) {
      const pulse = 1 + 0.06 * Math.sin(time * 9)
      const size = Math.min(170, cssW * 0.34) * pulse
      c.textAlign = 'center'
      c.font = `${size}px ${DISPLAY}`
      c.lineWidth = size * 0.14
      this.outlined(c, hud.call, cssW / 2, cssH * 0.42)
      if (hud.note) {
        c.font = `700 20px ${TEXT}`
        c.lineWidth = 5
        this.outlined(c, hud.note, cssW / 2, cssH * 0.42 + 44)
      }
    }

    if (hud.wait !== null && hud.waitAt) {
      const x = (hud.waitAt.x - f.camX) * this.scale
      const y = Math.min(hud.waitAt.y, GROUND_Y - 70) * this.scale - 58
      c.lineCap = 'butt'
      c.strokeStyle = 'rgba(15,59,48,0.8)'
      c.lineWidth = 9
      c.beginPath()
      c.arc(x, y, 22, 0, TAU)
      c.stroke()
      c.strokeStyle = '#ffd45e'
      c.lineWidth = 5
      c.beginPath()
      c.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * hud.wait)
      c.stroke()
    }
  }
}

/** A feather (1) or a seed (2), in a soft glow so it reads against the forest. */
function drawItem(c: C, kind: number, x: number, y: number, scale: number, time: number): void {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  const pulse = 1 + 0.08 * Math.sin(time * 5 + x)
  c.fillStyle = kind === 1 ? 'rgba(255,255,255,0.3)' : 'rgba(255,212,94,0.32)'
  c.beginPath()
  c.arc(0, 0, 19 * pulse, 0, TAU)
  c.fill()
  c.strokeStyle = '#0f3b30'
  c.lineWidth = 2.5
  c.lineJoin = 'round'
  if (kind === 1) {
    // A feather: a leaning leaf shape with a spine.
    c.rotate(-0.6)
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.moveTo(0, -15)
    c.quadraticCurveTo(10, -4, 3, 13)
    c.lineTo(-3, 13)
    c.quadraticCurveTo(-10, -4, 0, -15)
    c.fill()
    c.stroke()
    c.strokeStyle = '#e03a4e'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(0, -9)
    c.lineTo(0, 17)
    c.stroke()
  } else {
    // A seed: a fat drop with a shine.
    c.fillStyle = '#ffd45e'
    c.beginPath()
    c.moveTo(0, -13)
    c.bezierCurveTo(13, -2, 10, 12, 0, 12)
    c.bezierCurveTo(-10, 12, -13, -2, 0, -13)
    c.fill()
    c.stroke()
    c.fillStyle = 'rgba(255,255,255,0.8)'
    c.beginPath()
    c.arc(-3, 1, 2.6, 0, TAU)
    c.fill()
  }
  c.restore()
}

/** Birds are drawn nearer to their true size, so a big body looks big. Kept within a range that stays easy to see. */
function bodyScale(kind: number): number {
  return Math.max(0.82, Math.min(1.2, flightType(kind).r / 14))
}

/** The colour pair for a bird, for use outside the canvas. */
export function birdColors(kind: number): [string, string] {
  return BIRDS[kind % BIRDS.length].feathers
}
