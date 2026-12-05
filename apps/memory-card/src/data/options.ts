// Which picture sets offer what, shared by the setup screen and the dealer.
import type { GameTheme, MatchStyle } from '../App';
import type { NameLang } from '../utils/speech';

/** Sets with a third way to pair: the picture goes with a fact about it, not its name. */
export const ALT_STYLES: Partial<Record<GameTheme, { label: string; hint: string }>> = {
  flags: { label: 'Flag to capital', hint: 'one card shows the flag, its pair shows the capital city.' },
  emojis: { label: 'Animal to baby', hint: 'one card shows the animal, its pair shows what its young is called.' },
};

/** Sets whose names come in Malay and Chinese as well as English. */
const LANG_THEMES: GameTheme[] = ['flags', 'emojis', 'food', 'vehicles', 'numbers', 'places'];

export const NAME_LANGS: { value: NameLang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ms', label: 'Bahasa Melayu' },
  { value: 'zh', label: '中文' },
];

/** The style actually played: a set without a third style falls back to picture to name. */
export function styleFor(theme: GameTheme, style: MatchStyle): MatchStyle {
  return style === 'alt' && !ALT_STYLES[theme] ? 'name' : style;
}

export function hasLanguages(theme: GameTheme, style: MatchStyle): boolean {
  return LANG_THEMES.includes(theme) && styleFor(theme, style) !== 'alt';
}

/** The language actually used: capitals, baby names and some sets are English only. */
export function langFor(theme: GameTheme, style: MatchStyle, lang: NameLang): NameLang {
  return hasLanguages(theme, style) ? lang : 'en';
}

export function nameIn(item: { name: string; ms?: string; zh?: string }, lang: NameLang): string {
  return (lang === 'en' ? item.name : item[lang]) || item.name;
}
