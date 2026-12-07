import { useState } from 'react';
import './Home.css';
import type { Difficulty, Lang, Subject } from '../engine/types';
import { MATH_GENERATORS } from '../engine/math';
import { ENGLISH_TOPICS, CHINESE_TOPICS } from '../engine/english';
import { DAILY_TOPIC_ID, dailyResultKey, MIXED_TOPIC_ID, QUESTIONS_PER_SESSION, todayDateString } from '../engine/session';
import { t, UI_STRINGS } from '../engine/i18n';
import TopicCard from '../components/TopicCard';
import AccountModal from '../components/AccountModal';
import BadgeShelf from '../components/BadgeShelf';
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
  /** Weak areas waiting in each subject, shown on its tab so none is forgotten. */
  dueReviewBySubject: Record<Subject, number>;
  onPracticeWeakAreas: () => void;
  onStartAssessment: () => void;
}

function starsForScore(score: number): number {
  if (score >= 9) return 3;
  if (score >= 7) return 2;
  if (score >= 5) return 1;
  return 0;
}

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
  const termOneGenerators = MATH_GENERATORS.filter((generator) => generator.meta.term !== 2);
  const termTwoGenerators = MATH_GENERATORS.filter((generator) => generator.meta.term === 2);
  const constructedForSubject = CONSTRUCTED_TOPICS.filter((topic) => topic.subject === subject);
  const today = todayDateString();
  const todayResult = state.dailyResults?.[dailyResultKey(today, subject)];
  const dailyBooks = ([['math', UI_STRINGS.math], ['english', UI_STRINGS.englishSection], ['chinese', UI_STRINGS.chineseSection]] as const)
    .map(([id, name]) => ({ id, name, result: state.dailyResults?.[dailyResultKey(today, id)] }));
  const earnedBadges = computeBadges(state).filter((badge) => badge.tier !== null).length;

  function handleToggleMute() {
    const next = toggleMuted();
    onMuteChange(next);
  }

  function dueBadge(tab: Subject) {
    const due = dueReviewBySubject[tab];
    if (due === 0) return null;
    return <span className="home__subject-due" aria-label={`${t(UI_STRINGS.practiceWeakAreas, lang)}: ${due}`}>{due}</span>;
  }

  function chooseSubject(next: Subject) {
    playButtonTap();
    onChangeSubject(next);
  }

  return (
    <div className="home">
      <header className="home__header">
        <div className="home__brand">
          <a className="home__site-back" href="/" aria-label={t(UI_STRINGS.backToLab, lang)} title={t(UI_STRINGS.backToLab, lang)}>←</a>
          <span className="home__mascot"><Icon name="owl" /></span>
          <div>
            <h1 className="home__title">{t(UI_STRINGS.appTitle, lang)}</h1>
            <p className="home__tagline">{t(UI_STRINGS.tagline, lang)}</p>
          </div>
        </div>

        <button
          type="button"
          className="home__profile-toggle"
          onClick={() => { playButtonTap(); setShowAccountModal(true); }}
          aria-label={t(UI_STRINGS.profile, lang)}
        >
          <span className="home__profile-avatar">{account ? account.nickname.charAt(0).toUpperCase() : <Icon name="user" />}</span>
          <span className="home__profile-copy">
            <strong>{account?.nickname ?? t(UI_STRINGS.profile, lang)}</strong>
            <small>{earnedBadges} {t(UI_STRINGS.badgeShelfCount, lang)}</small>
          </span>
        </button>

        <div className="home__controls">
          <button type="button" className="home__icon-toggle" onClick={() => { playButtonTap(); onOpenLeaderboard(); }} aria-label={t(UI_STRINGS.leaderboard, lang)}><Icon name="trophy" /></button>
          <button type="button" className="home__icon-toggle" onClick={() => { playButtonTap(); onOpenBadges(); }} aria-label={t(UI_STRINGS.badges, lang)}><Icon name="medal" /></button>
          <button type="button" className="home__icon-toggle home__lang-toggle" onClick={() => { playButtonTap(); onChangeLang(lang === 'en' ? 'zh' : 'en'); }} aria-label={lang === 'en' ? '切换到中文' : 'Switch to English'}>
            {lang === 'en' ? '中' : 'EN'}
          </button>
          <button type="button" className="home__icon-toggle" onClick={handleToggleMute} aria-label={muted ? t(UI_STRINGS.mute, lang) : t(UI_STRINGS.unmute, lang)}>
            <Icon name={muted ? 'volume-off' : 'volume'} />
          </button>
        </div>
      </header>

      {showAccountModal && (
        <AccountModal
          lang={lang}
          account={account}
          onSignIn={onSignIn}
          onSignOut={onSignOut}
          onClose={() => setShowAccountModal(false)}
        />
      )}

      <main className="home__main">
        <section className="home__welcome">
          <p className="home__eyebrow"><Icon name="sparkles" /> {t(UI_STRINGS.learningSpace, lang)}</p>
          <h2>{t(UI_STRINGS.welcomeTitle, lang)}</h2>
          <p className="home__welcome-copy">{t(UI_STRINGS.welcomeBody, lang)}</p>
          <div className="home__welcome-actions">
            <button type="button" className="home__welcome-action" onClick={() => { playButtonTap(); onSelectTopic(MIXED_TOPIC_ID); }}>
              <Icon name="shuffle" /> {t(UI_STRINGS.mixedPractice, lang)} <span aria-hidden="true">→</span>
            </button>
            {dueReviewCount > 0 && (
              <button type="button" className="home__review-action" onClick={() => { playButtonTap(); onPracticeWeakAreas(); }}>
                <Icon name="brain" /> {t(UI_STRINGS.practiceWeakAreas, lang)} <span>{dueReviewCount}</span>
              </button>
            )}
          </div>
          <span className="home__welcome-orbit"><Icon name="star" /></span>
        </section>

        <div className="home__quick-stack">
          <button type="button" className="home__daily-card" onClick={() => { playButtonTap(); onSelectTopic(DAILY_TOPIC_ID); }}>
            <span className={`home__daily-ring ${todayResult ? 'home__daily-ring--done' : ''}`}><span><Icon name="calendar" /></span></span>
            <span className="home__daily-copy">
              <small>{today}</small>
              <strong>{t(UI_STRINGS.dailyChallenge, lang)}</strong>
              <span className="home__daily-status">
                {todayResult
                  ? <>{t(UI_STRINGS.playedToday, lang)}: {todayResult.score}/{QUESTIONS_PER_SESSION} <span className="home__daily-stars" aria-label={`${starsForScore(todayResult.score)} ${t(UI_STRINGS.stars, lang)}`}>{Array.from({ length: starsForScore(todayResult.score) }, (_, item) => <Icon name="star" key={item} />)}</span></>
                  : `${QUESTIONS_PER_SESSION} ${t(UI_STRINGS.questionsToday, lang)} · ${t(UI_STRINGS.start, lang)} →`}
              </span>
              {/* Each subject has its own daily page: show which are done today. */}
              <span className="home__daily-books">
                {dailyBooks.map((book) => (
                  <span key={book.id} className={book.result ? 'home__daily-book home__daily-book--done' : 'home__daily-book'}>
                    {t(book.name, lang)} {book.result ? `${book.result.score}/${QUESTIONS_PER_SESSION}` : '–'}
                  </span>
                ))}
              </span>
            </span>
          </button>

          <button type="button" className="home__assessment-card" onClick={() => { playButtonTap(); onStartAssessment(); }}>
            <span className="home__assessment-icon"><Icon name="clipboard" /></span>
            <span className="home__assessment-copy">
              <small>{subject === 'math' ? t(UI_STRINGS.math, lang) : subject === 'english' ? t(UI_STRINGS.englishSection, lang) : t(UI_STRINGS.chineseSection, lang)} · {t(UI_STRINGS[difficulty], lang)}</small>
              <strong>{lang === 'zh' ? '学习评估练习' : 'Assessment Practice'}</strong>
              <span>{lang === 'zh' ? '20 题 · 交卷后查看答案与讲解' : '20 questions · answers and explanations after submission'}</span>
              <em>{lang === 'zh' ? '内部练习格式，并非官方试卷。' : 'Internal practice format; not an official paper.'}</em>
            </span>
          </button>

          <BadgeShelf lang={lang} state={state} onOpenBadges={onOpenBadges} />
        </div>

        <section className="home__topics">
          <div className="home__topics-head">
            <div>
              <p className="home__eyebrow home__eyebrow--ink">{t(UI_STRINGS.practiceByTopic, lang)}</p>
              <h2>{t(UI_STRINGS.chooseTopic, lang)}</h2>
            </div>
            <div className="home__difficulty" role="group" aria-label={t(UI_STRINGS.difficulty, lang)}>
              <button type="button" aria-pressed={difficulty === 'standard'} onClick={() => { playButtonTap(); onChangeDifficulty('standard'); }}>
                {t(UI_STRINGS.standard, lang)}
              </button>
              <button type="button" aria-pressed={difficulty === 'advanced'} onClick={() => { playButtonTap(); onChangeDifficulty('advanced'); }}>
                {t(UI_STRINGS.advanced, lang)}
              </button>
            </div>
          </div>

          <div className="home__subject-tabs" role="group" aria-label={t(UI_STRINGS.subject, lang)}>
            <button type="button" aria-pressed={subject === 'math'} onClick={() => chooseSubject('math')}><Icon name="calculator" /> {t(UI_STRINGS.math, lang)}{dueBadge('math')}</button>
            <button type="button" aria-pressed={subject === 'english'} onClick={() => chooseSubject('english')}><Icon name="book" /> {t(UI_STRINGS.englishSection, lang)}{dueBadge('english')}</button>
            <button type="button" aria-pressed={subject === 'chinese'} onClick={() => chooseSubject('chinese')}><Icon name="book-text" /> {t(UI_STRINGS.chineseSection, lang)}{dueBadge('chinese')}</button>
          </div>

          {subject === 'math' ? (
            <div className="home__subject-panel edu-pop-in" key="math">
              <h3 className="home__section-heading">{t(UI_STRINGS.termOne, lang)}</h3>
              <div className="home__grid">
                {termOneGenerators.map((generator) => (
                  <TopicCard
                    key={generator.meta.id}
                    icon={generator.meta.icon}
                    name={generator.meta.name}
                    bestStreak={perTopic[generator.meta.id]?.bestStreak ?? 0}
                    stars={perTopic[generator.meta.id]?.stars ?? 0}
                    onClick={() => onSelectTopic(generator.meta.id)}
                    lang={lang}
                  />
                ))}
              </div>

              <h3 className="home__section-heading">{t(UI_STRINGS.termTwo, lang)}</h3>
              <div className="home__grid">
                {termTwoGenerators.map((generator) => (
                  <TopicCard
                    key={generator.meta.id}
                    icon={generator.meta.icon}
                    name={generator.meta.name}
                    bestStreak={perTopic[generator.meta.id]?.bestStreak ?? 0}
                    stars={perTopic[generator.meta.id]?.stars ?? 0}
                    onClick={() => onSelectTopic(generator.meta.id)}
                    lang={lang}
                  />
                ))}
                {constructedForSubject.map((topic) => (
                  <TopicCard key={topic.id} icon={topic.icon} name={topic.name} bestStreak={perTopic[topic.id]?.bestStreak ?? 0} stars={perTopic[topic.id]?.stars ?? 0} onClick={() => onSelectTopic(topic.id)} lang={lang} />
                ))}
              </div>
            </div>
          ) : (
            <div className="home__subject-panel edu-pop-in" key={subject}>
              <div className="home__grid">
                {(subject === 'chinese' ? CHINESE_TOPICS : ENGLISH_TOPICS).map((topic) => (
                  <TopicCard
                    key={topic.id}
                    icon={topic.icon}
                    name={topic.name}
                    bestStreak={perTopic[topic.id]?.bestStreak ?? 0}
                    stars={perTopic[topic.id]?.stars ?? 0}
                    onClick={() => onSelectTopic(topic.id)}
                    lang={lang}
                  />
                ))}
                {constructedForSubject.map((topic) => (
                  <TopicCard key={topic.id} icon={topic.icon} name={topic.name} bestStreak={perTopic[topic.id]?.bestStreak ?? 0} stars={perTopic[topic.id]?.stars ?? 0} onClick={() => onSelectTopic(topic.id)} lang={lang} />
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
