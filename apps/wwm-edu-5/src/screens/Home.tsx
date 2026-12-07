import { useState } from 'react';
import './Home.css';
import type { Difficulty, GeneratorMeta, Lang, Subject } from '../engine/types';
import { MATH_GENERATORS } from '../engine/math';
import { GRADE } from '../grades';
import { ENGLISH_TOPICS, CHINESE_TOPICS } from '../engine/english';
import { DAILY_TOPIC_ID, dailyResultKey, MIXED_TOPIC_ID, QUESTIONS_PER_SESSION, todayDateString } from '../engine/session';
import { t, UI_STRINGS } from '../engine/i18n';
import AccountModal from '../components/AccountModal';
import Mark, { TickRow } from '../components/Mark';
import type { EduState } from '../store/local';
import { computeBadges } from '../engine/badges';
import { playButtonTap, toggleMuted } from '../audio/sfx';
import { CONSTRUCTED_TOPICS } from '../engine/constructed';
import Icon from '../components/Icon';

interface HomeProps {
  state: EduState;
  onChangeLang: (lang: Lang) => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  onChangeSubject: (subject: Subject) => void;
  onSelectTopic: (topicId: string) => void;
  onMuteChange: (muted: boolean) => void;
  onSignIn: (nickname: string, pin: string) => Promise<void>;
  onSignOut: () => void;
  onOpenLeaderboard: () => void;
  onOpenBadges: () => void;
  dueReviewCount: number;
  /** Weak areas waiting in each book, shown on its cover so none is forgotten. */
  dueReviewBySubject: Record<Subject, number>;
  onPracticeWeakAreas: () => void;
  onStartAssessment: () => void;
}

const SUBJECTS: { id: Subject; name: 'math' | 'englishSection' | 'chineseSection' }[] = [
  { id: 'math', name: 'math' },
  { id: 'english', name: 'englishSection' },
  { id: 'chinese', name: 'chineseSection' },
];

const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  zh: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function Home({
  state,
  onChangeLang,
  onChangeDifficulty,
  onChangeSubject,
  onSelectTopic,
  onMuteChange,
  onSignIn,
  onSignOut,
  onOpenLeaderboard,
  onOpenBadges,
  dueReviewCount,
  dueReviewBySubject,
  onPracticeWeakAreas,
  onStartAssessment,
}: HomeProps) {
  const { lang, subject, difficulty, perTopic, muted, account } = state;
  const [showAccountModal, setShowAccountModal] = useState(false);
  const now = new Date();
  const todayResult = state.dailyResults?.[dailyResultKey(todayDateString(now), subject)];
  const earnedBadges = computeBadges(state).filter((badge) => badge.tier !== null).length;

  const topicsBySubject: Record<Subject, GeneratorMeta[]> = {
    math: MATH_GENERATORS.map((generator) => generator.meta),
    english: ENGLISH_TOPICS,
    chinese: CHINESE_TOPICS,
  };
  const studios = CONSTRUCTED_TOPICS.filter((topic) => topic.subject === subject);
  const groups: { heading: string | null; topics: GeneratorMeta[] }[] = subject === 'math'
    ? [
      { heading: t(GRADE.termLabels[0], lang), topics: topicsBySubject.math.filter((topic) => topic.term !== 2) },
      { heading: t(GRADE.termLabels[1], lang), topics: topicsBySubject.math.filter((topic) => topic.term === 2) },
    ]
    : [{ heading: null, topics: topicsBySubject[subject] }];
  // Line numbers run on through the groups, as in a printed contents page.
  const lineNumbers = new Map([...groups.flatMap((group) => group.topics), ...studios].map((topic, index) => [topic.id, index + 1]));

  function tap(action: () => void) {
    playButtonTap();
    action();
  }

  function line(topic: GeneratorMeta) {
    const progress = perTopic[topic.id];
    const ticks = progress?.stars ?? 0;
    return (
      <li key={topic.id}>
        <button type="button" className="contents__line" onClick={() => onSelectTopic(topic.id)}>
          <span className="contents__no">{lineNumbers.get(topic.id)}</span>
          <span className="contents__name">{t(topic.name, lang)}</span>
          {progress && progress.bestStreak > 1 && <span className="contents__run pencil">{t(UI_STRINGS.bestStreak, lang)} {progress.bestStreak}</span>}
          <TickRow count={ticks} label={progress ? `${ticks} ${t(UI_STRINGS.stars, lang)}` : t(UI_STRINGS.newTopic, lang)} />
        </button>
      </li>
    );
  }

  return (
    <div className="desk">
      <header className="desk__top">
        <a className="btn btn--icon" href="/" aria-label={t(UI_STRINGS.backToLab, lang)} title={t(UI_STRINGS.backToLab, lang)}>←</a>
        <div className="desk__brand">
          <h1>{t(GRADE.label, lang)}</h1>
          <p>{t(UI_STRINGS.appTitle, lang)}</p>
        </div>
        <button type="button" className="btn desk__lang" onClick={() => tap(() => onChangeLang(lang === 'en' ? 'zh' : 'en'))} aria-label={t(UI_STRINGS.switchLanguage, lang)} lang={lang === 'en' ? 'zh-Hans' : 'en'}>
          {lang === 'en' ? '中文' : 'EN'}
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onMuteChange(toggleMuted())} aria-label={t(muted ? UI_STRINGS.soundOn : UI_STRINGS.soundOff, lang)}>
          <Icon name={muted ? 'volume-off' : 'volume'} />
        </button>
      </header>

      <button type="button" className="desk__name" onClick={() => tap(() => setShowAccountModal(true))}>
        <span>{t(UI_STRINGS.nameLabel, lang)}</span>
        <strong className="pencil">{account?.nickname ?? ''}</strong>
        {!account && <em>{t(UI_STRINGS.writeYourName, lang)}</em>}
      </button>

      {showAccountModal && (
        <AccountModal lang={lang} account={account} onSignIn={onSignIn} onSignOut={onSignOut} onClose={() => setShowAccountModal(false)} />
      )}

      <button type="button" className="today" onClick={() => tap(() => onSelectTopic(DAILY_TOPIC_ID))}>
        <span className="today__date" aria-hidden="true">
          <small>{lang === 'zh' ? `${now.getMonth() + 1}月` : MONTHS[now.getMonth()]}</small>
          <strong>{now.getDate()}</strong>
          <small>{WEEKDAYS[lang][now.getDay()]}</small>
        </span>
        <span className="today__copy">
          <strong>{t(UI_STRINGS.dailyChallenge, lang)}</strong>
          <span>{t(UI_STRINGS.dailyHint, lang)}</span>
          <span className="today__action">{t(todayResult ? UI_STRINGS.doAgain : UI_STRINGS.start, lang)}</span>
        </span>
        {todayResult && (
          <span className="today__score red-note" aria-label={`${t(UI_STRINGS.doneToday, lang)}: ${todayResult.score}/${QUESTIONS_PER_SESSION}`}>
            <span aria-hidden="true">{todayResult.score}/{QUESTIONS_PER_SESSION}</span>
          </span>
        )}
      </button>

      <div className="books" role="group" aria-label={t(UI_STRINGS.subject, lang)}>
        {SUBJECTS.map((book) => {
          const topics = topicsBySubject[book.id];
          const ticked = topics.filter((topic) => (perTopic[topic.id]?.stars ?? 0) > 0).length;
          const name = t(UI_STRINGS[book.name], lang);
          const page = state.dailyResults?.[dailyResultKey(todayDateString(now), book.id)];
          return (
            <button key={book.id} type="button" className={`book book--${book.id}`} aria-pressed={subject === book.id} onClick={() => tap(() => onChangeSubject(book.id))}>
              <span className="book__label">
                <strong>{name}</strong>
                <span lang={lang === 'en' ? 'zh-Hans' : 'en'}>{t(UI_STRINGS[book.name], lang === 'en' ? 'zh' : 'en')}</span>
                <small>{ticked}/{topics.length} <Mark kind="tick" /></small>
                {/* Today's page for this book: its score, or a reminder that it is waiting. */}
                <small className={`book__today${page ? ' book__today--done red-note' : ''}`}>{t(UI_STRINGS.todayShort, lang)}{page ? `${page.score}/${QUESTIONS_PER_SESSION}` : t(UI_STRINGS.notDoneYet, lang)}</small>
              </span>
              {dueReviewBySubject[book.id] > 0 && (
                <span className="book__due red-note">{dueReviewBySubject[book.id]} {t(UI_STRINGS.toPractise, lang)}</span>
              )}
            </button>
          );
        })}
      </div>

      <section className={`page page--${subject} contents`} aria-labelledby="contents-title">
        <div className="contents__head">
          <h2 id="contents-title">{t(UI_STRINGS[SUBJECTS.find((book) => book.id === subject)!.name], lang)}: {t(UI_STRINGS.contents, lang)}</h2>
          <div className="contents__level" role="group" aria-label={t(UI_STRINGS.difficulty, lang)}>
            <span aria-hidden="true">{t(UI_STRINGS.difficulty, lang)}</span>
            {(['standard', 'advanced'] as const).map((level) => (
              <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => tap(() => onChangeDifficulty(level))}>{t(UI_STRINGS[level], lang)}</button>
            ))}
          </div>
        </div>

        {groups.map((group) => (
          <div key={group.heading ?? 'all'}>
            {group.heading && <h3 className="contents__group">{group.heading}</h3>}
            <ol className="contents__list">{group.topics.map(line)}</ol>
          </div>
        ))}

        <h3 className="contents__group">{t(UI_STRINGS.moreInThisBook, lang)}</h3>
        <ol className="contents__list">
          {studios.map(line)}
          <li>
            <button type="button" className="contents__line contents__line--test" onClick={() => tap(onStartAssessment)}>
              <span className="contents__no"><Icon name="clipboard" /></span>
              <span className="contents__name">{t(UI_STRINGS.testPaper, lang)}<small>{t(UI_STRINGS.testPaperHint, lang)}</small></span>
            </button>
          </li>
        </ol>
      </section>

      <nav className="tray" aria-label={t(UI_STRINGS.practiceByTopic, lang)}>
        <button type="button" className="btn" onClick={() => tap(() => onSelectTopic(MIXED_TOPIC_ID))}><Icon name="shuffle" /> {t(UI_STRINGS.mixedPractice, lang)}</button>
        {dueReviewCount > 0 && (
          <button type="button" className="btn" onClick={() => tap(onPracticeWeakAreas)}><Icon name="brain" /> {t(UI_STRINGS.practiceWeakAreas, lang)} <span className="tray__count red-note">{dueReviewCount}</span></button>
        )}
        <button type="button" className="btn" onClick={() => tap(onOpenBadges)}><Icon name="medal" /> {t(UI_STRINGS.badges, lang)} <span className="tray__count pencil">{earnedBadges}</span></button>
        <button type="button" className="btn" onClick={() => tap(onOpenLeaderboard)}><Icon name="trophy" /> {t(UI_STRINGS.leaderboard, lang)}</button>
      </nav>
    </div>
  );
}
