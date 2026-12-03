import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

/** Tiny synthesised sound effects (no audio files). */
export type Sfx = 'place' | 'draw' | 'turn' | 'alert' | 'win' | 'lose'

const KEY = 'wwmlab-lastcard-muted'
let muted = safeStorageGet(KEY) === '1'
let ctx: AudioContext | null = null

export function isMuted(): boolean {
  return muted
}

export function setMuted(m: boolean): void {
  muted = m
  safeStorageSet(KEY, m ? '1' : '0')
}

const NOTES: Record<Sfx, Array<[freq: number, at: number, len: number]>> = {
  place: [[520, 0, 0.07]],
  draw: [[300, 0, 0.06]],
  turn: [
    [660, 0, 0.1],
    [880, 0.1, 0.16],
  ],
  alert: [
    [988, 0, 0.07],
    [988, 0.1, 0.07],
  ],
  win: [
    [523, 0, 0.12],
    [659, 0.12, 0.12],
    [784, 0.24, 0.12],
    [1047, 0.36, 0.3],
  ],
  lose: [
    [392, 0, 0.16],
    [330, 0.16, 0.28],
  ],
}

/**
 * Browsers (iOS Safari especially) only let audio start from inside a tap, and every sound here is
 * triggered by a network message or a timer. So the context is created and resumed on real taps.
 */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* audio unavailable */
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlockAudio, { passive: true })
  document.addEventListener('keydown', unlockAudio, { passive: true })
}

export function sfx(name: Sfx): void {
  if (muted || !ctx || ctx.state !== 'running') return
  try {
    const t0 = ctx.currentTime
    for (const [freq, at, len] of NOTES[name]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t0 + at)
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t0 + at)
      osc.stop(t0 + at + len + 0.02)
    }
  } catch {
    /* audio unavailable */
  }
}
