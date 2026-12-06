import { useEffect, useState } from 'react';
import './AccountModal.css';
import type { Lang } from '../engine/types';
import type { Account } from '../store/local';
import { validateNickname, validatePin } from '../store/account';
import { t, UI_STRINGS } from '../engine/i18n';
import { playButtonTap } from '../audio/sfx';

interface AccountModalProps {
  lang: Lang;
  account?: Account;
  onSignIn: (nickname: string, pin: string) => Promise<void>;
  onSignOut: () => void;
  onClose: () => void;
}

/** The name label on the cover of the book: nickname plus a secret number. */
export default function AccountModal({ lang, account, onSignIn, onSignOut, onClose }: AccountModalProps) {
  const [nickname, setNickname] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleSubmit() {
    playButtonTap();
    if (!validateNickname(nickname)) {
      setError(t(UI_STRINGS.invalidNickname, lang));
      return;
    }
    if (!validatePin(pin)) {
      setError(t(UI_STRINGS.invalidPin, lang));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSignIn(nickname, pin);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="name-label__overlay" onClick={onClose}>
      <div className="name-label" role="dialog" aria-modal="true" aria-labelledby="name-label-title" onClick={(event) => event.stopPropagation()}>
        <div className="name-label__head">
          <h2 id="name-label-title">{t(UI_STRINGS.profile, lang)}</h2>
          <button type="button" className="btn btn--icon" onClick={onClose} aria-label={t(UI_STRINGS.close, lang)}>×</button>
        </div>

        {account ? (
          <div className="name-label__body">
            <p>{t(UI_STRINGS.signedInAs, lang)}</p>
            <p className="name-label__name pencil">{account.nickname}</p>
            <button type="button" className="btn" onClick={() => { playButtonTap(); onSignOut(); onClose(); }}>{t(UI_STRINGS.signOut, lang)}</button>
          </div>
        ) : (
          <form className="name-label__body" onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}>
            <p className="name-label__intro">{t(UI_STRINGS.signInSubtitle, lang)}</p>
            <label className="name-label__field">
              <span>{t(UI_STRINGS.nickname, lang)}</span>
              <input className="pencil" type="text" value={nickname} maxLength={16} autoComplete="nickname" onChange={(event) => setNickname(event.target.value)} placeholder={t(UI_STRINGS.nicknamePlaceholder, lang)} />
              <small>{t(UI_STRINGS.nicknameHint, lang)}</small>
            </label>
            <label className="name-label__field">
              <span>{t(UI_STRINGS.pin, lang)}</span>
              <input className="pencil" type="password" inputMode="numeric" pattern="\d*" autoComplete="off" value={pin} maxLength={6} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} />
              <small>{t(UI_STRINGS.pinHint, lang)}</small>
            </label>
            {error && <p className="name-label__error red-note" role="alert">{error}</p>}
            <button type="submit" className="btn btn--ink" disabled={busy}>{t(UI_STRINGS.signIn, lang)}</button>
          </form>
        )}
      </div>
    </div>
  );
}
