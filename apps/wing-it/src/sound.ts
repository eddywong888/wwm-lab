import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

/** Tiny synthesised sound effects (no audio files). */
export type Sfx = 'flap' | 'gate' | 'crash' | 'back' | 'tick' | 'go' | 'finish' | 'win' | 'join' | 'pick' | 'saved' | 'cheer'

const KEY = 'wwmlab-wingit-muted'
let muted = safeStorageGet(KEY) === '1'
let ctx: AudioContext | null = null

const BUZZ_KEY = 'wwmlab-wingit-buzz'
let buzzing = safeStorageGet(BUZZ_KEY) !== '0'

/** Whether this device can vibrate at all (iPhones cannot, from a web page). */
export function canBuzz(): boolean {
  // Desktop browsers have the function too, with nothing to shake, so a touch screen is asked for as well.
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0
}

export function isBuzzing(): boolean {
  return buzzing
}

export function setBuzzing(on: boolean): void {
  buzzing = on
  safeStorageSet(BUZZ_KEY, on ? '1' : '0')
}

const VOICE_KEY = 'wwmlab-wingit-voice'
let speaking = safeStorageGet(VOICE_KEY) !== '0'

/** Whether this browser has a voice to read the banners out with. */
export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'
}

export function isSpeaking(): boolean {
  return speaking
}

export function setSpeaking(on: boolean): void {
  speaking = on
  safeStorageSet(VOICE_KEY, on ? '1' : '0')
  if (!on && canSpeak()) window.speechSynthesis.cancel()
}

let voiceUnlocked = false

/** Reads a banner out in the device's own voice. A new one cuts off the one before, so they never queue up. */
export function say(text: string): void {
  if (muted || !speaking || !canSpeak()) return
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en'
    u.rate = 1.15
    u.pitch = 1.2
    u.volume = 0.9
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  } catch {
    /* no voice here */
  }
}

/** What the phone does in the hand for each sound, in milliseconds of buzz and pause. Sounds not listed are silent to the hand. */
const BUZZ: Partial<Record<Sfx, number | number[]>> = {
  flap: 6,
  crash: [70, 40, 90],
  pick: 22,
  cheer: [14, 30, 14],
  saved: [18, 30, 18],
  go: 30,
  finish: [30, 40, 30, 40, 80],
}

/** When the pattern now playing ends. A new buzz replaces the old one, so a flap must not cut a longer one short. */
let buzzEnds = 0

function buzz(name: Sfx): void {
  const pattern = BUZZ[name]
  if (!buzzing || pattern === undefined || !canBuzz()) return
  const now = performance.now()
  if (name === 'flap' && now < buzzEnds) return
  try {
    buzzEnds = now + (typeof pattern === 'number' ? pattern : pattern.reduce((a, b) => a + b, 0))
    navigator.vibrate(pattern)
  } catch {
    /* not allowed here */
  }
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(m: boolean): void {
  muted = m
  if (m && canSpeak()) window.speechSynthesis.cancel()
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
  pick: [
    [1175, 0, 0.07],
    [1568, 0.06, 0.12],
  ],
  saved: [
    [392, 0, 0.08],
    [784, 0.07, 0.16],
  ],
  // A bright little run upwards, for a word of praise on the screen.
  cheer: [
    [784, 0, 0.07],
    [988, 0.07, 0.07],
    [1319, 0.14, 0.07],
    [1568, 0.21, 0.18],
  ],
  join: [
    [660, 0, 0.08],
    [880, 0.08, 0.12],
  ],
}

/**
 * Each bird's own call, in the order the birds are drawn (render/birds.ts): a wave, a loudness and
 * a few notes. They are sketches of the real birds' voices, not recordings.
 */
const CALLS: [OscillatorType, number, Note[]][] = [
  // Hornbill: three gruff honks.
  ['square', 0.05, [[330, 0, 0.09, 280], [330, 0.14, 0.09, 280], [392, 0.28, 0.17, 290]]],
  // Kingfisher: thin, high, hurried.
  ['sine', 0.1, [[2400, 0, 0.07, 2100], [2400, 0.1, 0.07, 2100], [2600, 0.2, 0.11, 2200]]],
  // Bee-eater: a rolling trill.
  ['triangle', 0.09, [[1500, 0, 0.05, 1700], [1500, 0.07, 0.05, 1700], [1500, 0.14, 0.05, 1700], [1500, 0.21, 0.05, 1700], [1600, 0.28, 0.1, 1800]]],
  // Oriole: a round, fluting whistle.
  ['sine', 0.13, [[1200, 0, 0.14, 1500], [900, 0.16, 0.12], [1100, 0.3, 0.22, 800]]],
  // Sunbird: quick, tiny chips.
  ['sine', 0.08, [[3000, 0, 0.04], [3400, 0.06, 0.04], [3000, 0.12, 0.04], [3600, 0.18, 0.07]]],
  // Broadbill: a bouncing run that speeds up.
  ['triangle', 0.1, [[800, 0, 0.08, 1000], [800, 0.12, 0.07, 1000], [800, 0.21, 0.06, 1000], [800, 0.28, 0.05, 1000], [900, 0.34, 0.13, 1200]]],
  // Fish owl: two low hoots.
  ['sine', 0.16, [[300, 0, 0.25, 260], [300, 0.32, 0.36, 240]]],
  // Fairy-bluebird: liquid, rising whistles.
  ['sine', 0.11, [[1400, 0, 0.07, 2000], [1400, 0.12, 0.07, 2000], [1600, 0.26, 0.13, 2200]]],
]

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
  // iPhones only let the voice speak once it has been started from a tap, so it says nothing, once.
  if (!voiceUnlocked && canSpeak()) {
    voiceUnlocked = true
    try {
      const u = new SpeechSynthesisUtterance(' ')
      u.volume = 0
      window.speechSynthesis.speak(u)
    } catch {
      /* no voice here */
    }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlockAudio, { passive: true })
  document.addEventListener('keydown', unlockAudio, { passive: true })
}

/** A sound for something this device's own bird did, which is also felt in the hand. */
export function felt(name: Sfx): void {
  buzz(name)
  sfx(name)
}

export function sfx(name: Sfx): void {
  const [wave, level] = WAVE[name] ?? ['triangle', 0.12]
  play(wave, level, NOTES[name], 0)
}

/** A bird's own call. `far` plays it softly, for a bird that is not this device's own; `after` delays it, in seconds. */
export function call(kind: number, far = false, after = 0): void {
  const [wave, level, notes] = CALLS[kind % CALLS.length]
  play(wave, far ? level * 0.4 : level, notes, after)
}

function play(wave: OscillatorType, level: number, notes: Note[], after: number): void {
  if (muted || !ctx || ctx.state !== 'running') return
  try {
    const t0 = ctx.currentTime + after
    for (const [freq, at, len, slideTo] of notes) {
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
