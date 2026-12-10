import { FIB_MAX } from './types.ts'

/** Tidies what a player typed: no control characters, single spaces, no full stop at the end. */
export function cleanFib(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  let out = ''
  for (const ch of raw) {
    const code = ch.codePointAt(0) as number
    if (code < 32 || (code >= 127 && code <= 159)) out += ' '
    else out += ch
  }
  out = out.replace(/\s+/g, ' ').trim()
  out = Array.from(out).slice(0, FIB_MAX).join('').trim()
  return out.replace(/[.!?,;:]+$/u, '').trim()
}

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12',
}

/**
 * The form two answers are compared in, in any script. Capital letters, punctuation, "a" and "the", a plural "s"
 * and "three" against "3" do not make two answers different.
 */
export function answerKey(text: string): string {
  const words = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .split(' ')
    .filter((w) => w && w !== 'a' && w !== 'an' && w !== 'the')
    .map((w) => NUMBER_WORDS[w] ?? w)
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
  // "A" or "the" on its own, or an answer in symbols only, still has to be told apart from others.
  return words.join(' ') || text.toLowerCase().replace(/\s+/g, ' ').trim()
}

// Words a family game should not show. Matched as whole words, after the usual letter swaps are undone.
const BLOCKED = [
  'fuck', 'fucker', 'fucking', 'fuk', 'shit', 'shite', 'bitch', 'bastard', 'asshole', 'arsehole', 'dick', 'cock', 'pussy',
  'cunt', 'wank', 'wanker', 'slut', 'whore', 'porn', 'porno', 'sex', 'sexy', 'penis', 'vagina', 'boob', 'boobs', 'tits',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'rape', 'rapist', 'piss', 'bollocks', 'twat',
  'pukimak', 'puki', 'bodoh', 'sial', 'lancau', 'kanina', 'cibai', 'chibai', 'pantat', 'butoh', 'celaka',
]

const SWAPS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }

/** True when the text holds a word that should not be shown at a family table. */
export function isRude(text: string): boolean {
  const plain = Array.from(text.toLowerCase())
    .map((ch) => SWAPS[ch] ?? ch)
    .join('')
    .replace(/[^a-z ]+/g, ' ')
  const words = plain.split(' ').filter(Boolean)
  // "f u c k" typed with spaces between the letters
  const joined = words.every((w) => w.length === 1) ? [words.join('')] : []
  for (const w of [...words, ...joined]) {
    const single = w.replace(/(.)\1+/g, '$1') // "shiiit"
    if (BLOCKED.includes(w) || BLOCKED.includes(single)) return true
  }
  return false
}

export type FibProblem = 'empty' | 'rude'

/** What is wrong with a fib, or null when it can be used. */
export function fibProblem(text: string): FibProblem | null {
  if (cleanFib(text).length === 0) return 'empty'
  if (isRude(text)) return 'rude'
  return null
}
