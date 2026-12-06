import { useMemo, useRef, useState } from 'react';
import './Exercise.css';
import type { AnswerRecord, Difficulty, Lang, Question } from '../engine/types';
import { generateSession } from '../engine/session';
import { t, UI_STRINGS } from '../engine/i18n';
import { topicDetails } from '../engine/topic-meta';
import QuestionCard from '../components/QuestionCard';
import MarginMarks from '../components/MarginMarks';
import { playButtonTap, playCorrectDing, playWrongBuzz } from '../audio/sfx';

interface ExerciseProps {
  topicId: string;
  difficulty: Difficulty;
  lang: Lang;
  onFinish: (answers: AnswerRecord[], bestStreak: number) => void;
  onBackHome: () => void;
  sessionKey: number;
  questionsOverride?: Question[];
}

export default function Exercise({ topicId, difficulty, lang, onFinish, onBackHome, sessionKey, questionsOverride }: ExerciseProps) {
  const [seedBase] = useState(() => Date.now());
  const questions = useMemo(
    () => questionsOverride ?? generateSession(topicId, difficulty, `${seedBase}-${sessionKey}`),
    [topicId, difficulty, seedBase, sessionKey, questionsOverride],
  );
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<(AnswerRecord | null)[]>(() => new Array(questions.length).fill(null));
  const [streak, setStreak] = useState(0);
  const bestStreakRef = useRef(0);
  const current = questions[index];
  const topic = topicDetails(topicId);

  function handleAnswer(givenAnswer: string, correct: boolean) {
    const nextResults = [...results];
    const scored = current.kind !== 'self-check';
    nextResults[index] = { question: current, givenAnswer, correct, scored, difficulty: current.difficulty ?? difficulty };
    setResults(nextResults);

    if (!scored) {
      return;
    } else if (correct) {
      playCorrectDing();
      setStreak((currentStreak) => {
        const next = currentStreak + 1;
        bestStreakRef.current = Math.max(bestStreakRef.current, next);
        return next;
      });
    } else {
      playWrongBuzz();
      setStreak(0);
    }
  }

  function handleNext() {
    if (index + 1 >= questions.length) {
      onFinish(results.filter((result): result is AnswerRecord => result !== null), bestStreakRef.current);
      return;
    }
    setIndex((currentIndex) => currentIndex + 1);
  }

  const isLast = index + 1 >= questions.length;
  const position = lang === 'zh' ? `第 ${index + 1} 题，共 ${questions.length} 题` : `Question ${index + 1} of ${questions.length}`;

  return (
    <div className="exercise">
      <header className="exercise__header">
        <button type="button" className="btn btn--icon" onClick={() => { playButtonTap(); onBackHome(); }} aria-label={t(UI_STRINGS.leavePractice, lang)}>←</button>
        <div className="exercise__title">
          <h1>{t(topic.name, lang)}</h1>
          <p>{position}</p>
        </div>
        {streak >= 2 && <p className="exercise__streak pencil" key={streak}>{streak} {t(UI_STRINGS.inARow, lang)}</p>}
      </header>
      <MarginMarks
        total={questions.length}
        current={index}
        results={results.map((result) => result?.scored === false ? null : result?.correct ?? null)}
        label={position}
      />

      {current && (
        <QuestionCard
          key={current.id}
          question={current}
          lang={lang}
          onAnswer={handleAnswer}
          onNext={handleNext}
          nextLabel={isLast ? t(UI_STRINGS.finish, lang) : t(UI_STRINGS.next, lang)}
        />
      )}
    </div>
  );
}
