const TAU = Math.PI * 2

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  spin: number
  life: number
  span: number
  size: number
  color: string
  /** Feathers drift and tumble; sparks just fade. */
  feather: boolean
}

/** Short-lived bits in the world: feathers from a crash, sparkles from a cleared gate. */
export class Particles {
  private items: Particle[] = []

  feathers(x: number, y: number, colors: [string, string]): void {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU
      const v = 60 + Math.random() * 190
      this.items.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90,
        rot: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 12,
        life: 0,
        span: 0.9 + Math.random() * 0.7,
        size: 5 + Math.random() * 4,
        color: colors[i % 2],
        feather: true,
      })
    }
  }

  sparkle(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      this.items.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 60,
        vx: -30 - Math.random() * 40,
        vy: (Math.random() - 0.5) * 70,
        rot: 0,
        spin: 0,
        life: 0,
        span: 0.45 + Math.random() * 0.3,
        size: 2 + Math.random() * 2,
        color: i % 2 ? '#ffd45e' : '#ffffff',
        feather: false,
      })
    }
  }

  clear(): void {
    this.items = []
  }

  draw(c: CanvasRenderingContext2D, dt: number): void {
    if (this.items.length === 0) return
    for (const p of this.items) {
      p.life += dt
      if (p.feather) {
        p.vy += 420 * dt
        p.vx *= 1 - 1.6 * dt
        p.vy = Math.min(p.vy, 130)
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.spin * dt
      const a = Math.max(0, 1 - p.life / p.span)
      c.globalAlpha = a
      c.fillStyle = p.color
      c.save()
      c.translate(p.x, p.y)
      c.rotate(p.rot)
      c.beginPath()
      if (p.feather) c.ellipse(0, 0, p.size, p.size * 0.36, 0, 0, TAU)
      else c.arc(0, 0, p.size * a + 0.5, 0, TAU)
      c.fill()
      c.restore()
    }
    c.globalAlpha = 1
    this.items = this.items.filter((p) => p.life < p.span)
  }
}
