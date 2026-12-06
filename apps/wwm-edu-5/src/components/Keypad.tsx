import './Keypad.css';
import { playButtonTap } from '../audio/sfx';
import type { Lang } from '../engine/types';
import { t, UI_STRINGS } from '../engine/i18n';

interface KeypadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  lang: Lang;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '0', '.'];
const MAX_LENGTH = 12;

/** Pencil answers written one character per square, with the keys to write them. */
export default function Keypad({ value, onChange, onSubmit, disabled, lang }: KeypadProps) {
  function press(key: string) {
    if (disabled) return;
    playButtonTap();
    if (key === '-') {
      onChange(value.startsWith('-') ? value.slice(1) : `-${value}`);
      return;
    }
    if (key === '.' && value.includes('.')) return;
    if (value.length >= MAX_LENGTH) return;
    onChange(value + key);
  }

  function rubOut() {
    if (disabled) return;
    playButtonTap();
    onChange(value.slice(0, -1));
  }

  // Always show a few empty squares so the answer line reads as squares, not a box.
  const squares = Math.max(4, value.length + (disabled ? 0 : 1));

  return (
    <div className="keypad">
      <div className="keypad__line">
        <span className="keypad__label">{t(UI_STRINGS.answer, lang)}</span>
        <div className="keypad__squares pencil" role="status" aria-live="polite" aria-label={`${t(UI_STRINGS.yourAnswer, lang)}: ${value || '0'}`}>
          {Array.from({ length: squares }, (_, index) => (
            <span key={index} className={index === value.length && !disabled ? 'keypad__square keypad__square--next' : 'keypad__square'} aria-hidden="true">{value[index] ?? ''}</span>
          ))}
        </div>
      </div>
      {!disabled && (
        <div className="keypad__keys">
          {KEYS.map((key) => (
            <button key={key} type="button" className="keypad__key" onClick={() => press(key)}>{key}</button>
          ))}
          <button type="button" className="keypad__key keypad__key--wide" onClick={rubOut} disabled={value.length === 0}>{t(UI_STRINGS.rubOut, lang)}</button>
          <button type="button" className="keypad__key keypad__key--wide keypad__key--check" onClick={() => { playButtonTap(); onSubmit(); }} disabled={value.length === 0 || value === '-'}>{t(UI_STRINGS.check, lang)}</button>
        </div>
      )}
    </div>
  );
}
