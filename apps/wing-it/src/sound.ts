import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

/** Tiny synthesised sound effects (no audio files). */
export type Sfx = 'flap' | 'gate' | 'crash' | 'back' | 'tick' | 'go' | 'finish' | 'win' | 'join'

const KEY = 'wwmlab-wingit-muted'
let muted = safeStorageGet(KEY) === '1'
let ctx: AudioContext | null = null

export function isMuted(): boolean {
  return muted
}

export function setMuted(m: boolean): void {
  muted = m
  safeStorageSet(KEY, m ? '1' : '0')
}

/** Each note: pitch in Hz, start and length in seconds, and optionally a pitch to slide to. */
type Note = [freq: number, at: number, len: number, slideTo?: number]

const NOTES: Record<Sfx, Note[]> = {
  // A soft whoosh of air: one quick falling note.
  flap: [[540, 0, 0.07, 330]],
  gate: [
    [988, 0, 0.06],
    [1319, 0.06, 0.12],
  ],
  crash: [
    [320, 0, 0.12, 110],
    [150, 0.1, 0.22, 60],
  ],
  back: [
    [440, 0, 0.07],
    [660, 0.07, 0.1],
  ],
  tick: [[660, 0, 0.09]],
  go: [[1047, 0, 0.3]],
  finish: [
    [523, 0, 0.1],
    [659, 0.1, 0.1],
    [784, 0.2, 0.1],
    [1047, 0.3, 0.3],
  ],
  win: [
    [523, 0, 0.1],
    [659, 0.1, 0.1],
    [784, 0.2, 0.1],
    [1047, 0.3, 0.14],
    [784, 0.46, 0.08],
    [1047, 0.54, 0.5],
  ],
  join: [
    [660, 0, 0.08],
    [880, 0.08, 0.12],
  ],
}

/** Sounds that want a rougher wave than the default soft one, and how loud to play them. */
const WAVE: Partial<Record<Sfx, [OscillatorType, number]>> = {
  flap: ['sine', 0.09],
  crash: ['square', 0.06],
}

/**
 * Browsers (iOS Safari especially) only let audio start from inside a tap, so the context is
 * created and resumed on real taps.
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
    const [wave, level] = WAVE[name] ?? ['triangle', 0.12]
    for (const [freq, at, len, slideTo] of NOTES[name]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = wave
      osc.frequency.setValueAtTime(freq, t0 + at)
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + at + len)
      gain.gain.setValueAtTime(0.0001, t0 + at)
      gain.gain.exponentialRampToValueAtTime(level, t0 + at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t0 + at)
      osc.stop(t0 + at + len + 0.02)
    }
  } catch {
    /* audio unavailable */
  }
}
