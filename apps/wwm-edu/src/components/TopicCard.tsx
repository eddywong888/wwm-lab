import './TopicCard.css';
import type { IconName, Lang } from '../engine/types';
import { t, UI_STRINGS } from '../engine/i18n';
import Icon from './Icon';

interface TopicCardProps {
  icon: IconName;
  name: { en: string; zh: string };
  bestStreak: number;
  stars: number;
  onClick: () => void;
  lang: Lang;
}

export default function TopicCard({ icon, name, bestStreak, stars, onClick, lang }: TopicCardProps) {
  return (
    <button type="button" className="topic-card" onClick={onClick}>
      <span className="topic-card__icon"><Icon name={icon} /></span>
      <span className="topic-card__copy">
        <span className="topic-card__name">{t(name, lang)}</span>
        <span className="topic-card__progress">
          {/* Three slots on the chart: a star sticker fills each one as it is earned. */}
          <span className="topic-card__stars" role="img" aria-label={stars === 0 ? t(UI_STRINGS.newTopic, lang) : `${stars} ${t(UI_STRINGS.stars, lang)}${stars === 3 ? ` · ${t(UI_STRINGS.mastered, lang)}` : ''}`}>
            {[0, 1, 2].map((item) => <Icon key={item} name="star" className={item < stars ? 'topic-card__star--filled' : ''} />)}
          </span>
          {bestStreak > 0 && <span className="topic-card__streak" aria-label={`${t(UI_STRINGS.bestStreak, lang)}: ${bestStreak}`}><Icon name="flame" /> {bestStreak}</span>}
        </span>
      </span>
    </button>
  );
}
