import { useEffect, useState } from 'react';
import './Leaderboard.css';
import type { Lang } from '../engine/types';
import type { Account } from '../store/local';
import { fetchLeaderboard, type LeaderboardEntry } from '../store/sync';
import { t, UI_STRINGS } from '../engine/i18n';
import { GRADE } from '../grades';

interface LeaderboardProps {
  lang: Lang;
  account?: Account;
  onBackHome: () => void;
}

type LoadState = 'loading' | 'ok' | 'error';

/** The weekly class ranking sheet for Today's page. */
/** Days with a score. A day can hold one score per subject, keyed `date:subject`. */
function daysPlayed(days: Record<string, number>): number {
  return new Set(Object.keys(days).map((key) => key.slice(0, 10))).size;
}

export default function Leaderboard({ lang, account, onBackHome }: LeaderboardProps) {
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [week, setWeek] = useState<string>('');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard().then((res) => {
      if (cancelled) return;
      if (!res) {
        setLoadState('error');
        return;
      }
      setWeek(res.week);
      setEntries(res.entries);
      setLoadState('ok');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="sheet">
      <button type="button" className="btn sheet__back" onClick={onBackHome}>← {t(UI_STRINGS.backHome, lang)}</button>
      <div className="page sheet__page">
        <h1 className="sheet__title">{t(UI_STRINGS.leaderboard, lang)}</h1>
        <p className="sheet__sub">{t(GRADE.label, lang)}, {t(UI_STRINGS.thisWeek, lang)}{week ? ` (${week})` : ''}</p>
        <p className="ranking__how">{t(UI_STRINGS.rankingHowScored, lang)}</p>

        {loadState === 'loading' && <p className="ranking__status" role="status">{t(UI_STRINGS.leaderboardLoading, lang)}</p>}
        {loadState === 'error' && <p className="ranking__status" role="alert">{t(UI_STRINGS.leaderboardOffline, lang)}</p>}
        {loadState === 'ok' && entries.length === 0 && <p className="ranking__status">{t(UI_STRINGS.leaderboardEmpty, lang)}</p>}

        {loadState === 'ok' && entries.length > 0 && (
          <table className="ranking">
            <thead>
              <tr>
                <th scope="col">{t(UI_STRINGS.rank, lang)}</th>
                <th scope="col">{t(UI_STRINGS.nameLabel, lang)}</th>
                <th scope="col">{t(UI_STRINGS.daysPlayed, lang)}</th>
                <th scope="col">{t(UI_STRINGS.points, lang)}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const isMe = !!account && entry.nickname === account.nickname;
                return (
                  <tr key={`${entry.nickname}-${index}`} className={isMe ? 'ranking__me' : undefined}>
                    <td>{index + 1}</td>
                    <th scope="row" className="pencil">{entry.nickname}</th>
                    <td>{daysPlayed(entry.days)}</td>
                    <td className="red-note">{entry.total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {!account && loadState === 'ok' && entries.length > 0 && <p className="ranking__status">{t(UI_STRINGS.leaderboardSignInHint, lang)}</p>}
      </div>
    </div>
  );
}
