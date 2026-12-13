import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

/**
 * Sound effects. Handling cards (placing, drawing, shuffling) plays real recordings from
 * src/assets/sounds/ (see CREDITS.md); the signals (your turn, last card, win and so on) are synthesised.
 */
export type Sfx =
  | 'place'
  | 'draw'
  | 'turn'
  | 'alert'
  | 'win'
  | 'lose'
  | 'skip'
  | 'reverse'
  | 'plus'
  | 'storm'
  | 'wild'
  | 'caught'
  | 'tick'
  | 'timeout'
  | 'fanfare'
  | 'lastcard'
  | 'shuffle'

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

/** Each note: pitch in Hz, start and length in seconds, and optionally a pitch to slide to. */
type Note = [freq: number, at: number, len: number, slideTo?: number]

const NOTES: Record<Sfx, Note[]> = {
  // Only heard until the recording has loaded.
  shuffle: [[300, 0, 0.05], [320, 0.07, 0.05], [300, 0.14, 0.05]],
  place: [[520, 0, 0.07]],
  draw: [[300, 0, 0.06]],
  turn: [
    [660, 0, 0.1],
    [880, 0.1, 0.16],
  ],
  // Someone is down to one card: three quick rising notes and a held one.
  lastcard: [
    [784, 0, 0.08],
    [988, 0.09, 0.08],
    [1175, 0.18, 0.08],
    [1568, 0.28, 0.26],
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
  // A door shutting: two short steps down.
  skip: [
    [740, 0, 0.06],
    [370, 0.07, 0.14],
  ],
  // Up, then back the way it came.
  reverse: [
    [392, 0, 0.14, 784],
    [784, 0.15, 0.16, 392],
  ],
  // Two knocks and a step up: something is coming for the next player.
  plus: [
    [330, 0, 0.07],
    [330, 0.09, 0.07],
    [494, 0.18, 0.16],
  ],
  // A crack, then a low roll.
  storm: [
    [1500, 0, 0.05, 300],
    [110, 0.04, 0.5, 55],
    [82, 0.12, 0.55, 48],
  ],
  wild: [
    [880, 0, 0.06],
    [1175, 0.06, 0.06],
    [1568, 0.12, 0.16],
  ],
  caught: [
    [620, 0, 0.09, 310],
    [310, 0.1, 0.22, 155],
  ],
  tick: [[1100, 0, 0.03]],
  timeout: [
    [294, 0, 0.14],
    [220, 0.15, 0.3, 147],
  ],
  fanfare: [
    [523, 0, 0.1],
    [659, 0.1, 0.1],
    [784, 0.2, 0.1],
    [1047, 0.3, 0.14],
    [784, 0.46, 0.08],
    [1047, 0.54, 0.5],
  ],
}

/** Sounds that want a rougher wave than the default soft one, and how loud to play them. */
const WAVE: Partial<Record<Sfx, [OscillatorType, number]>> = {
  storm: ['sawtooth', 0.09],
  skip: ['square', 0.05],
  caught: ['square', 0.05],
  tick: ['square', 0.04],
}

/**
 * Browsers (iOS Safari especially) only let audio start from inside a tap, and every sound here is
 * triggered by a network message or a timer. So the context is created and resumed on real taps.
 */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    loadClips(ctx)
  } catch {
    /* audio unavailable */
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlockAudio, { passive: true })
  document.addEventListener('keydown', unlockAudio, { passive: true })
}

const files = import.meta.glob<string>('./assets/sounds/*.wav', { query: '?url', import: 'default', eager: true })

/** Which recordings play for a sound (one is picked at random), how loud, and after how many seconds to fade out. */
const CLIPS: Partial<Record<Sfx, { files: string[]; level: number; cut?: number }>> = {
  place: { files: ['card-place-1', 'card-place-2', 'card-place-4'], level: 0.9 },
  draw: { files: ['card-slide-1', 'card-slide-2', 'card-slide-4', 'card-slide-6'], level: 0.9 },
  shuffle: { files: ['card-shuffle'], level: 0.8, cut: 1.9 },
  skip: { files: ['card-shove-1'], level: 1 },
  reverse: { files: ['card-shove-1'], level: 1 },
  plus: { files: ['card-shove-1'], level: 1 },
  wild: { files: ['card-shove-1'], level: 1 },
  storm: { files: ['card-fan-1'], level: 1 },
}

const clips = new Map<string, AudioBuffer>()
let loading = false

/** Fetches and decodes the recordings once, after the first tap. Until one is ready its synthesised stand-in plays. */
function loadClips(c: AudioContext): void {
  if (loading) return
  loading = true
  for (const [path, url] of Object.entries(files)) {
    const name = path.slice(path.lastIndexOf('/') + 1, -4)
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .then((buf) => clips.set(name, buf))
      .catch(() => {
        /* that sound stays synthesised */
      })
  }
}

function playClip(c: AudioContext, name: Sfx): boolean {
  const clip = CLIPS[name]
  if (!clip) return false
  const ready = clip.files.filter((f) => clips.has(f))
  if (ready.length === 0) return false
  const src = c.createBufferSource()
  src.buffer = clips.get(ready[Math.floor(Math.random() * ready.length)]) as AudioBuffer
  // A little pitch change each time, so the same recording never sounds stamped out.
  src.playbackRate.value = 0.94 + Math.random() * 0.12
  const gain = c.createGain()
  const t0 = c.currentTime
  gain.gain.setValueAtTime(clip.level, t0)
  if (clip.cut) {
    gain.gain.setValueAtTime(clip.level, t0 + clip.cut - 0.3)
    gain.gain.linearRampToValueAtTime(0.0001, t0 + clip.cut)
  }
  src.connect(gain).connect(c.destination)
  src.start(t0)
  if (clip.cut) src.stop(t0 + clip.cut + 0.02) // only allowed once it has been started
  return true
}

export function sfx(name: Sfx): void {
  if (muted || !ctx || ctx.state !== 'running') return
  try {
    if (playClip(ctx, name)) return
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
