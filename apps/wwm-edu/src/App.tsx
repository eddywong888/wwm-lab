import { useEffect, useState } from 'react';
import './App.css';
import './components/Icon.css';
import Home from './screens/Home';
import Exercise from './screens/Exercise';
import Results from './screens/Results';
import Leaderboard from './screens/Leaderboard';
import Badges from './screens/Badges';
import Admin from './screens/Admin';
import Assessment from './screens/Assessment';
import { getDueReviewSkills, getEnglishServedIds, loadState, updateState, recordSession, recordDailyResult, recordAssessmentProgress, recordEnglishServedIds, recordReviewProgress } from './store/local';
import type { AnswerRecord, Difficulty, Lang, Question, Subject } from './engine/types';
import { unlockAudio } from './audio/sfx';
import { CHINESE_MIXED_TOPIC_ID, DAILY_TOPIC_ID, dailySubject, dailyTopicFor, ENGLISH_MIXED_TOPIC_ID, generateReviewSession, isDailyTopic, MIXED_TOPIC_ID, mixedTopicFor, REVIEW_TOPIC_ID, scoredSessionAnswers, todayDateString } from './engine/session';
import { pushProgress, pushLeaderboard } from './store/sync';
import { signIn, signOut } from './store/account';
import { ensureAllLanguageContent, ensureSubjectContent, isChineseTopic, isEnglishTopic, refreshEnglishContent } from './engine/english';
import { computeBadges, newlyEarnedBadges, type EarnedBadge } from './engine/badges';
import { t, UI_STRINGS } from './engine/i18n';
import { constructedSubject, ensureConstructedContent, isConstructedTopic } from './engine/constructed';
import { assessmentSourceId } from './engine/assessment';

type Screen = 'home' | 'exercise' | 'assessment' | 'results' | 'leaderboard' | 'admin' | 'badges';

function screenFromHash(): Screen {
  return window.location.hash === '#admin' ? 'admin' : 'home';
}

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [screen, setScreen] = useState<Screen>(() => screenFromHash());
  const [topicId, setTopicId] = useState<string | null>(null);
  const [sessionKey, setSessionKey] = useState(0);
  const [lastResult, setLastResult] = useState<{ answers: AnswerRecord[]; correct: number; total: number; bestStreak: number } | null>(null);
  const [newBadges, setNewBadges] = useState<EarnedBadge[]>([]);
  const [reviewQuestions, setReviewQuestions] = useState<Question[] | null>(null);
  const [assessmentSubject, setAssessmentSubject] = useState<Subject | null>(null);
  const [assessmentHistory, setAssessmentHistory] = useState<string[]>([]);
  const [lastWasAssessment, setLastWasAssessment] = useState(false);
  const [contentStatus, setContentStatus] = useState<'idle' | 'loading' | 'error'>('idle');

  // Hash-based route for the hidden admin content-override page — never
  // linked from any UI, reachable only by visiting #admin directly.
  useEffect(() => {
    function onHashChange() {
      setScreen(screenFromHash());
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-Hans' : 'en';
  }, [state.lang]);

  useEffect(() => {
    if (state.subject !== 'math') {
      void ensureSubjectContent(state.subject).catch(() => setContentStatus('error'));
    }
  }, [state.subject]);

  // Content overrides (Phase 3 KV packs) and, if already signed in,
  // server progress — both fire-and-forget, the app works fully offline.
  useEffect(() => {
    void refreshEnglishContent().then((updated) => { if (updated) setState(loadState()); });
    const userKey = state.account?.userKey;
    if (userKey) void pushProgress(userKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeLang(lang: Lang) {
    setState(updateState({ lang }));
  }

  function changeDifficulty(difficulty: Difficulty) {
    setState(updateState({ difficulty }));
  }

  function changeSubject(subject: Subject) {
    setState(updateState({ subject }));
    if (subject !== 'math') {
      void ensureSubjectContent(subject).catch(() => setContentStatus('error'));
    }
  }

  function handleMuteChange(muted: boolean) {
    setState(updateState({ muted }));
  }

  async function handleSignIn(nickname: string, pin: string) {
    const merged = await signIn(nickname, pin);
    setState(merged);
  }

  function handleSignOut() {
    setState(signOut());
  }

  async function prepareTopicContent(id: string): Promise<boolean> {
    const needsBoth = id === MIXED_TOPIC_ID;
    const daily = dailySubject(id);
    const studio = isConstructedTopic(id);
    const studioSubject = constructedSubject(id);
    const subject = daily === 'english' || daily === 'chinese' ? daily : isEnglishTopic(id) || id === ENGLISH_MIXED_TOPIC_ID ? 'english' : isChineseTopic(id) || id === CHINESE_MIXED_TOPIC_ID ? 'chinese' : studioSubject === 'english' || studioSubject === 'chinese' ? studioSubject : null;
    if (!needsBoth && !subject && !studio) return true;
    setContentStatus('loading');
    try {
      // Studio banks are lazily chunked too — load them alongside the bank the
      // studio's seven marked questions come from.
      if (studio) await ensureConstructedContent();
      if (needsBoth) await ensureAllLanguageContent();
      else if (subject) await ensureSubjectContent(subject);
      setContentStatus('idle');
      return true;
    } catch {
      setContentStatus('error');
      return false;
    }
  }

  async function selectTopic(requested: string) {
    // Mixed practice and the daily page stay inside the open subject, like weak-area practice.
    const id = requested === MIXED_TOPIC_ID ? mixedTopicFor(state.subject) : requested === DAILY_TOPIC_ID ? dailyTopicFor(state.subject) : requested;
    if (!await prepareTopicContent(id)) return;
    unlockAudio();
    setReviewQuestions(null);
    setLastWasAssessment(false);
    setTopicId(id);
    setSessionKey((k) => k + 1);
    setScreen('exercise');
  }

  async function startAssessment() {
    const subject = state.subject;
    setContentStatus('loading');
    try {
      if (subject !== 'math') await ensureSubjectContent(subject);
      setContentStatus('idle');
    } catch {
      setContentStatus('error');
      return;
    }
    unlockAudio();
    setAssessmentSubject(subject);
    setAssessmentHistory(getEnglishServedIds());
    setLastWasAssessment(true);
    setSessionKey((key) => key + 1);
    setScreen('assessment');
  }

  function openLeaderboard() {
    setScreen('leaderboard');
  }

  function openBadges() {
    setScreen('badges');
  }

  function finishExercise(answers: AnswerRecord[], bestStreak: number) {
    const scoredAnswers = scoredSessionAnswers(answers);
    const correctCount = scoredAnswers.filter((answer) => answer.correct).length;
    const totalCount = scoredAnswers.length;
    const badgesBefore = computeBadges(state);

    const dailyBook = topicId ? dailySubject(topicId) : null;
    if (dailyBook) {
      recordDailyResult(todayDateString(), dailyBook, correctCount, bestStreak);
    } else if (topicId && topicId !== REVIEW_TOPIC_ID) {
      recordSession(topicId, correctCount, totalCount, bestStreak);
    }
    const nextState = recordReviewProgress(scoredAnswers, topicId === REVIEW_TOPIC_ID);
    setState(nextState);
    setNewBadges(newlyEarnedBadges(badgesBefore, computeBadges(nextState)));

    const account = nextState.account;
    if (account) {
      void pushProgress(account.userKey);
      if (dailyBook) {
        void pushLeaderboard({
          u: account.userKey,
          nickname: account.nickname,
          score: correctCount,
          streak: bestStreak,
          date: todayDateString(),
          book: dailyBook,
        });
      }
    }

    setLastResult({ answers, correct: correctCount, total: totalCount, bestStreak });
    setScreen('results');
  }

  function finishAssessment(answers: AnswerRecord[], bestStreak: number) {
    const correctCount = answers.filter((answer) => answer.correct).length;
    const badgesBefore = computeBadges(state);
    const nextState = recordAssessmentProgress(answers);
    if (assessmentSubject !== 'math') {
      recordEnglishServedIds(answers.map((answer) => assessmentSourceId(answer.question.id)));
    }
    const finalState = loadState();
    setState(finalState);
    setNewBadges(newlyEarnedBadges(badgesBefore, computeBadges(finalState)));
    if (nextState.account) void pushProgress(nextState.account.userKey);
    setLastResult({ answers, correct: correctCount, total: answers.length, bestStreak });
    setScreen('results');
  }

  // Weak areas stay inside the open subject: an English review must not turn
  // into Chinese or maths halfway through.
  function dueSkillsIn(subject: Subject) {
    return getDueReviewSkills(state).filter((skill) => {
      const owner = constructedSubject(skill.topicId) ?? (isChineseTopic(skill.topicId) ? 'chinese' : isEnglishTopic(skill.topicId) ? 'english' : 'math');
      return owner === subject;
    });
  }

  async function practiceWeakAreas() {
    const skills = dueSkillsIn(state.subject);
    setContentStatus('loading');
    try {
      await Promise.all([
        skills.some((skill) => isEnglishTopic(skill.topicId)) ? ensureSubjectContent('english') : Promise.resolve(),
        skills.some((skill) => isChineseTopic(skill.topicId)) ? ensureSubjectContent('chinese') : Promise.resolve(),
      ]);
      setContentStatus('idle');
    } catch {
      setContentStatus('error');
      return;
    }
    const questions = generateReviewSession(skills);
    if (questions.length === 0) return;
    unlockAudio();
    setReviewQuestions(questions);
    setTopicId(REVIEW_TOPIC_ID);
    setSessionKey((key) => key + 1);
    setScreen('exercise');
  }

  function retrySameTopic() {
    if (lastWasAssessment) {
      void startAssessment();
      return;
    }
    if (topicId === REVIEW_TOPIC_ID) {
      void practiceWeakAreas();
      return;
    }
    setSessionKey((k) => k + 1);
    setScreen('exercise');
  }

  function backHome() {
    setTopicId(null);
    setReviewQuestions(null);
    setAssessmentSubject(null);
    setAssessmentHistory([]);
    setLastWasAssessment(false);
    if (window.location.hash === '#admin') window.location.hash = '';
    setScreen('home');
  }

  return (
    <main className="app" onPointerDownCapture={unlockAudio} aria-busy={contentStatus === 'loading'}>
      {contentStatus !== 'idle' && (
        <div className={`app__content-status app__content-status--${contentStatus}`} role={contentStatus === 'error' ? 'alert' : 'status'}>
          {t(contentStatus === 'loading' ? UI_STRINGS.loadingPractice : UI_STRINGS.loadingPracticeError, state.lang)}
        </div>
      )}
      {screen === 'home' && (
        <Home
          state={state}
          onChangeLang={changeLang}
          onChangeDifficulty={changeDifficulty}
          onChangeSubject={changeSubject}
          onSelectTopic={selectTopic}
          onMuteChange={handleMuteChange}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onOpenLeaderboard={openLeaderboard}
          onOpenBadges={openBadges}
          dueReviewCount={dueSkillsIn(state.subject).length}
          dueReviewBySubject={{ math: dueSkillsIn('math').length, english: dueSkillsIn('english').length, chinese: dueSkillsIn('chinese').length }}
          onPracticeWeakAreas={practiceWeakAreas}
          onStartAssessment={startAssessment}
        />
      )}
      {screen === 'exercise' && topicId && (
        <Exercise
          topicId={topicId}
          difficulty={isDailyTopic(topicId) ? 'standard' : state.difficulty}
          lang={state.lang}
          onFinish={finishExercise}
          onBackHome={backHome}
          sessionKey={sessionKey}
          questionsOverride={topicId === REVIEW_TOPIC_ID ? reviewQuestions ?? undefined : undefined}
        />
      )}
      {screen === 'assessment' && assessmentSubject && (
        <Assessment
          subject={assessmentSubject}
          difficulty={state.difficulty}
          lang={state.lang}
          sessionKey={sessionKey}
          excludeIds={assessmentHistory}
          onFinish={finishAssessment}
          onBackHome={backHome}
        />
      )}
      {screen === 'results' && lastResult && (
        <Results
          lang={state.lang}
          correctCount={lastResult.correct}
          totalCount={lastResult.total}
          bestStreak={lastResult.bestStreak}
          newBadges={newBadges}
          answers={lastResult.answers}
          weakAreas={dueSkillsIn(state.subject)}
          isReview={topicId === REVIEW_TOPIC_ID}
          onPracticeWeakAreas={practiceWeakAreas}
          onRetry={retrySameTopic}
          onBackHome={backHome}
          retryLabel={lastWasAssessment ? (state.lang === 'zh' ? '再做一份评估' : 'New assessment paper') : undefined}
        />
      )}
      {screen === 'leaderboard' && (
        <Leaderboard lang={state.lang} account={state.account} onBackHome={backHome} />
      )}
      {screen === 'badges' && (
        <Badges lang={state.lang} state={state} onBackHome={backHome} />
      )}
      {screen === 'admin' && <Admin onBackHome={backHome} />}
    </main>
  );
}
