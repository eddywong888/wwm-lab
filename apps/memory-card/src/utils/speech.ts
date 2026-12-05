// Says a card's name aloud with the browser's own voices. Off until switched on.
import { getMuteState } from './audio';

export type NameLang = 'en' | 'ms' | 'zh';

const KEY = 'memory_card_speak';

let speakOn = false;
try {
  speakOn = localStorage.getItem(KEY) === 'true';
} catch {
  // Storage blocked: the switch still works for this visit
}

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

export function getSpeakState(): boolean {
  return speakOn;
}

export function toggleSpeak(): boolean {
  speakOn = !speakOn;
  try {
    localStorage.setItem(KEY, String(speakOn));
  } catch {
    // Not remembered, that is all
  }
  if (!speakOn && canSpeak) window.speechSynthesis.cancel();
  return speakOn;
}

// Voices to look for, best first. Indonesian is close enough to stand in for Malay.
const VOICE_PREFS: Record<NameLang, string[]> = {
  en: ['en-gb', 'en'],
  ms: ['ms', 'id'],
  zh: ['zh-cn', 'cmn', 'zh-tw', 'zh'],
};
const LANG_TAG: Record<NameLang, string> = { en: 'en-GB', ms: 'ms-MY', zh: 'zh-CN' };

function voiceFor(lang: NameLang, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  for (const prefix of VOICE_PREFS[lang]) {
    const voice = voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(prefix));
    if (voice) return voice;
  }
  return null;
}

/** False only when the device has listed its voices and none fits the language. */
export function hasVoiceFor(lang: NameLang): boolean {
  if (!canSpeak) return false;
  const voices = window.speechSynthesis.getVoices();
  return voices.length === 0 || voiceFor(lang, voices) !== null;
}

/** Speaks one name. The sound switch silences it along with everything else. */
export function speak(text: string, lang: NameLang): void {
  if (!speakOn || !canSpeak || !text || getMuteState()) return;
  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const voice = voiceFor(lang, voices);
    // A voice for another language would mangle the word: better to stay quiet
    if (voices.length > 0 && !voice) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang ?? LANG_TAG[lang];
    if (voice) utterance.voice = voice;
    utterance.rate = 0.9;
    // Only the newest card is spoken; quick flips do not queue up
    synth.cancel();
    synth.speak(utterance);
  } catch {
    // Speech is an extra; the game carries on without it
  }
}
