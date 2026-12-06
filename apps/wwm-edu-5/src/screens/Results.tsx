import { useEffect } from 'react';
import './Results.css';
import type { AnswerRecord, Lang } from '../engine/types';
import { t, UI_STRINGS } from '../engine/i18n';
import { playSessionFanfare, playBadgeUnlock } from '../audio/sfx';
import type { EarnedBadge } from '../engine/badges';
import { starsForSession, type ReviewSkillProgress } from '../store/local';
import { topicDetails, topicSubject } from '../engine/topic-meta';
import { constructedSubject } from '../engine/constructed';
import Icon from '../components/Icon';
import { TickRow } from '../components/Mark';

interface ResultsProps {
  lang: Lang;
  correctCount: number;
  totalCount: number;
  bestStreak: number;
  newBadges: EarnedBadge[];
  answers: AnswerRecord[];
  weakAreas: ReviewSkillProgress[];
  isReview: boolean;
  onPracticeWeakAreas: () => void;
  onRetry: () => void;
  onBackHome: () => void;
  retryLabel?: string;
}

const TIER_LABEL_KEY = { bronze: 'badgeTierBronze', silver: 'badgeTierSilver', gold: 'badgeTierGold' } as const;
const STAMPS = [
  { stamp: UI_STRINGS.stampTry, note: UI_STRINGS.encourageTryAgain },
  { stamp: UI_STRINGS.stampOk, note: UI_STRINGS.encourageOk },
  { stamp: UI_STRINGS.stampGood, note: UI_STRINGS.encourageGood },
  { stamp: UI_STRINGS.stampGreat, note: UI_STRINGS.encourageGreat },
];

export default function Results({ lang, correctCount, totalCount, bestStreak, newBadges, answers, weakAreas, isReview, onPracticeWeakAreas, onRetry, onBackHome, retryLabel }: ResultsProps) {
  const ticks = starsForSession(correctCount, totalCount);
  const mistakes = answers.filter((answer) => answer.scored !== false && !answer.correct);
  const selfChecks = answers.filter((answer) => answer.scored === false);
  const uiLang = lang === 'zh' ? 'zh-Hans' : 'en';
  const { stamp, note } = STAMPS[ticks];

  useEffect(() => {
    playSessionFanfare();
    if (newBadges.length > 0) {
      const timer = setTimeout(() => playBadgeUnlock(), 550);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function contentLang(topic: string) {
    const subject = topicSubject(topic);
    return subject === 'chinese' ? 'zh-Hans' : subject === 'english' && !constructedSubject(topic) ? 'en' : uiLang;
  }

  return (
    <div className="sheet results">
      <div className="page sheet__page">
        <header className="results__head">
          <div>
            <h1 className="sheet__title">{t(UI_STRINGS.handedIn, lang)}</h1>
            <p className="red-note results__note">{t(note, lang)}</p>
            <p className="results__run">
              <TickRow count={ticks} label={`${ticks} ${t(UI_STRINGS.stars, lang)}`} />
              {bestStreak > 1 && <span className="pencil">{t(UI_STRINGS.bestStreak, lang)} {bestStreak}</span>}
            </p>
          </div>
          <div className="results__marks">
            <p className="results__score red-note" aria-label={`${t(UI_STRINGS.yourScore, lang)}: ${correctCount}/${totalCount}`}>
              <span aria-hidden="true">{correctCount}<i>/</i>{totalCount}</span>
            </p>
            <p className="stamp stamp--press" lang={uiLang}><strong>{t(stamp, lang)}</strong></p>
          </div>
        </header>

        {newBadges.length > 0 && (
          <section className="results__section">
            <h2>{t(UI_STRINGS.newBadgeUnlocked, lang)}</h2>
            <ul className="results__stickers">
              {newBadges.map((badge) => (
                <li key={badge.def.id} className={`sticker sticker--${badge.tier}`}>
                  <span className="sticker__disc"><Icon name={badge.def.icon} /></span>
                  <strong>{t(badge.def.name, lang)}</strong>
                  <small>{badge.tier ? t(UI_STRINGS[TIER_LABEL_KEY[badge.tier]], lang) : ''}</small>
                </li>
              ))}
            </ul>
          </section>
        )}

        {mistakes.length > 0 && (
          <section className="results__section">
            <h2>{t(UI_STRINGS.reviewMistakes, lang)}</h2>
            <p className="sheet__sub">{t(UI_STRINGS.reviewMistakesHint, lang)}</p>
            <ol className="results__corrections">
              {mistakes.map((answer, index) => (
                <li key={`${answer.question.id}-${index}`}>
                  <p className="results__topic">{t(topicDetails(answer.question.topic).name, lang)}</p>
                  <p className="results__prompt" lang={topicSubject(answer.question.topic) === 'chinese' ? 'zh-Hans' : uiLang}>{t(answer.question.prompt, lang)}</p>
                  <dl>
                    <div>
                      <dt>{t(UI_STRINGS.yourAnswer, lang)}</dt>
                      <dd className="pencil results__struck" lang={contentLang(answer.question.topic)}>{answer.givenAnswer || '?'}</dd>
                    </div>
                    <div>
                      <dt>{t(UI_STRINGS.correctAnswerWas, lang)}</dt>
                      <dd className="red-note" lang={contentLang(answer.question.topic)}>{answer.question.answer}</dd>
                    </div>
                  </dl>
                  {answer.question.explain && <p className="red-note results__explain" lang={topicSubject(answer.question.topic) === 'chinese' ? 'zh-Hans' : uiLang}>{t(answer.question.explain, lang)}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {selfChecks.length > 0 && (
          <section className="results__section">
            <h2>{t(UI_STRINGS.whatYouWrote, lang)}</h2>
            <p className="sheet__sub">{t(UI_STRINGS.whatYouWroteHint, lang)}</p>
            <ol className="results__corrections">
              {selfChecks.map((answer, index) => {
                const studio = constructedSubject(answer.question.topic);
                const responseLang = studio === 'chinese' ? 'zh-Hans' : studio === 'english' ? 'en' : uiLang;
                return (
                  <li key={`${answer.question.id}-${index}`}>
                    <p className="results__prompt" lang={responseLang}>{t(answer.question.prompt, lang)}</p>
                    <p className="pencil results__writing" lang={responseLang}>{answer.givenAnswer || t(UI_STRINGS.skipped, lang)}</p>
                    {answer.question.selfReview && (
                      <p className="red-note results__explain" lang={responseLang}><strong>{t(UI_STRINGS.exampleResponse, lang)}</strong><br />{t(answer.question.selfReview.modelAnswer, lang)}</p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {weakAreas.length > 0 && (
          <section className="results__section">
            <h2>{t(UI_STRINGS.recommendedNext, lang)}</h2>
            <ul className="results__next">
              {weakAreas.slice(0, 3).map((skill) => (
                <li key={`${skill.topicId}-${skill.difficulty}`}>{t(topicDetails(skill.topicId).name, lang)} ({t(UI_STRINGS[skill.difficulty], lang)})</li>
              ))}
            </ul>
          </section>
        )}

        <div className="results__actions">
          {weakAreas.length > 0 && <button type="button" className="btn btn--ink" onClick={onPracticeWeakAreas}>{t(UI_STRINGS.practiceWeakAreas, lang)}</button>}
          {!isReview && <button type="button" className={`btn ${weakAreas.length === 0 ? 'btn--ink' : ''}`} onClick={onRetry}>{retryLabel ?? t(UI_STRINGS.retrySameTopic, lang)}</button>}
          <button type="button" className="btn" onClick={onBackHome}>{t(UI_STRINGS.backHome, lang)}</button>
        </div>
      </div>
    </div>
  );
}
