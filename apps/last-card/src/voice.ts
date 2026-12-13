import { isMuted } from './sound.ts'

/** The moments a character speaks at. */
export type Say = 'draw' | 'pass' | 'lastcard' | 'caught' | 'win' | 'plus' | 'skip' | 'reverse' | 'storm' | 'wild'

interface Character {
  /** 0 to 2; 1 is the device voice as it comes. */
  pitch: number
  rate: number
  /** Which kind of device voice to look for; the pitch does the rest where the device has only one. */
  woman: boolean
  lines: Partial<Record<Say, string>>
}

/** What everyone says unless their character has a line of its own. */
const COMMON: Record<Say, string> = {
  draw: 'I draw.',
  pass: 'Pass.',
  lastcard: 'Last card!',
  caught: 'Caught you!',
  win: 'I win!',
  plus: 'Take two!',
  skip: 'Skip!',
  reverse: 'Turn around!',
  storm: 'Storm!',
  wild: 'Wild!',
}

/** One voice per face (ids from game/avatars.ts). The lines are made up for the game, not quotations. */
const CHARACTERS: Record<string, Character> = {
  'mona-lisa': { pitch: 1.3, rate: 0.9, woman: true, lines: { draw: 'Hmm, one more.', pass: 'I shall wait.', win: 'Now that makes me smile.' } },
  'van-gogh': { pitch: 0.9, rate: 1.05, woman: false, lines: { draw: 'One more for the canvas.', pass: 'Not this time.', win: 'A masterpiece!' } },
  'pearl-earring': { pitch: 1.6, rate: 1, woman: true, lines: { draw: 'Oh, a card.', pass: 'After you.', win: 'Did you see that?' } },
  mozart: { pitch: 1.2, rate: 1.25, woman: false, lines: { draw: 'One more note.', pass: 'A rest.', lastcard: 'Last card, bravo!', win: 'Encore!' } },
  napoleon: { pitch: 0.7, rate: 1, woman: false, lines: { draw: 'Reinforcements!', pass: 'I hold my position.', win: 'Victory is mine!' } },
  henry: { pitch: 0.45, rate: 0.9, woman: false, lines: { draw: 'Bring me a card.', pass: 'The king passes.', win: 'Long live the king!' } },
  qianlong: { pitch: 0.8, rate: 0.9, woman: false, lines: { draw: 'The emperor draws.', pass: 'I will wait.', win: 'The empire wins.' } },
  cixi: { pitch: 1.05, rate: 0.85, woman: true, lines: { draw: 'Another card.', pass: 'Not yet.', win: 'Just as I planned.' } },
  genghis: { pitch: 0.3, rate: 1, woman: false, lines: { draw: 'More cards!', pass: 'I wait.', win: 'The world is mine!' } },
  xiaoxian: { pitch: 1.7, rate: 0.95, woman: true, lines: { draw: 'One more, please.', pass: 'Please go on.', win: 'How lovely, I win.' } },
  meiji: { pitch: 0.85, rate: 1, woman: false, lines: { draw: 'I will draw.', pass: 'I pass.', win: 'A new age begins.' } },
  tagore: { pitch: 0.6, rate: 0.8, woman: false, lines: { draw: 'Let me draw.', pass: 'Let it pass.', win: 'The song is complete.' } },
}

const PLAIN: Character = { pitch: 1, rate: 1, woman: false, lines: {} }

/** These are worth interrupting for; the rest are dropped when someone is still talking. */
const URGENT: ReadonlySet<Say> = new Set<Say>(['lastcard', 'caught', 'win'])

const WOMAN = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|hazel|susan|serena|allison|ava|kate|martha|catherine|aria|jenny|sonia|libby/i
const MAN = /\bmale\b|\bman\b|daniel|david|alex|fred|george|james|oliver|thomas|arthur|gordon|aaron|mark|ryan|guy|rishi/i

const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

/** An English voice of the kind asked for if the device names one, else any English voice. Null: the device has none. */
function pickVoice(voices: SpeechSynthesisVoice[], woman: boolean): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('en'))
  return english.find((v) => (woman ? WOMAN : MAN).test(v.name)) ?? english.find((v) => !(woman ? MAN : WOMAN).test(v.name)) ?? english[0] ?? null
}

export function lineFor(avatar: string, say: Say): string {
  return CHARACTERS[avatar]?.lines[say] ?? COMMON[say]
}

/**
 * Says a character's line in the device's own voice, bent by that character's pitch and speed.
 * The sound switch silences it. A device with no English voice stays quiet.
 */
export function speak(avatar: string, say: Say): void {
  const s = synth()
  if (!s || isMuted()) return
  try {
    const voices = s.getVoices()
    const who = CHARACTERS[avatar] ?? PLAIN
    const voice = pickVoice(voices, who.woman)
    // A voice for another language would mangle the words: better to stay quiet.
    if (voices.length > 0 && !voice) return
    const busy = s.speaking || s.pending
    if (busy && !URGENT.has(say)) return
    const u = new SpeechSynthesisUtterance(lineFor(avatar, say))
    u.lang = voice?.lang ?? 'en-US'
    if (voice) u.voice = voice
    u.pitch = who.pitch
    u.rate = who.rate
    u.volume = 0.9
    if (!busy) return s.speak(u)
    // Some browsers throw away a line queued in the same moment as a cancel, so it follows a beat later.
    s.cancel()
    window.setTimeout(() => {
      try {
        if (!isMuted()) s.speak(u)
      } catch {
        /* ignore */
      }
    }, 80)
  } catch {
    /* speech is an extra; the game carries on without it */
  }
}

/** Stops whoever is talking (the sound switch was turned off, or the table closed). */
export function hush(): void {
  try {
    synth()?.cancel()
  } catch {
    /* ignore */
  }
}

let primed = false
let tries = 0

/**
 * iOS Safari only lets speech start from inside a tap, and every line here is triggered by a network
 * message. A silent utterance during a real tap opens the door for the rest. It is tried on the events
 * browsers count as a tap (not pointerdown), and again on later taps until one is seen to go through.
 */
function prime(): void {
  const s = synth()
  if (primed || tries >= 8 || !s) return
  tries++
  try {
    s.getVoices() // some browsers only start loading the list when asked
    if (s.speaking || s.pending) return
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    u.onstart = u.onend = () => {
      primed = true
    }
    s.speak(u)
  } catch {
    /* ignore */
  }
}

if (typeof document !== 'undefined') {
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, prime, { passive: true })
}
