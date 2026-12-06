import './Results.css';
import './Badges.css';
import type { Lang } from '../engine/types';
import type { EduState } from '../store/local';
import { computeBadges, BADGE_DEFS, type BadgeTier } from '../engine/badges';
import { t, UI_STRINGS } from '../engine/i18n';
import Icon from '../components/Icon';

interface BadgesProps {
  lang: Lang;
  state: EduState;
  onBackHome: () => void;
}

const TIER_LABEL: Record<BadgeTier, keyof typeof UI_STRINGS> = { bronze: 'badgeTierBronze', silver: 'badgeTierSilver', gold: 'badgeTierGold' };
const TIER_POINTS: Record<BadgeTier, number> = { bronze: 1, silver: 2, gold: 3 };

/** The sticker page at the back of the book. */
export default function Badges({ lang, state, onBackHome }: BadgesProps) {
  const earned = computeBadges(state);
  const collected = earned.reduce((sum, badge) => sum + (badge.tier ? TIER_POINTS[badge.tier] : 0), 0);

  return (
    <div className="sheet">
      <button type="button" className="btn sheet__back" onClick={onBackHome}>← {t(UI_STRINGS.backHome, lang)}</button>
      <div className="page sheet__page">
        <h1 className="sheet__title">{t(UI_STRINGS.badges, lang)}</h1>
        <p className="sheet__sub">{collected}/{BADGE_DEFS.length * 3} {t(UI_STRINGS.badgesEarnedCount, lang)}</p>

        <ul className="stickers">
          {earned.map((badge) => {
            const maxed = badge.tier === 'gold';
            return (
              <li key={badge.def.id} className="stickers__item">
                <div className={`sticker ${badge.tier ? `sticker--${badge.tier}` : 'sticker--empty'}`}>
                  <span className="sticker__disc"><Icon name={badge.def.icon} /></span>
                </div>
                <div className="stickers__copy">
                  <h2>{t(badge.def.name, lang)}</h2>
                  <p>{t(badge.def.description, lang)}</p>
                  <p className="stickers__progress">
                    <strong>{t(badge.tier ? UI_STRINGS[TIER_LABEL[badge.tier]] : UI_STRINGS.badgeLocked, lang)}</strong>
                    {maxed
                      ? <span>{t(UI_STRINGS.badgeMax, lang)}</span>
                      : <span className="pencil">{Math.floor(badge.value)}/{badge.next}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
