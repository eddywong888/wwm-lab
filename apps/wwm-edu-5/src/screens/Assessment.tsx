import { useEffect, useMemo, useRef, useState } from 'react';
import './Assessment.css';
import '../components/QuestionCard.css';
import type { AnswerRecord, Difficulty, Lang, Subject } from '../engine/types';
import { generateAssessmentPaper, markAssessment } from '../engine/assessment';
import { t, UI_STRINGS } from '../engine/i18n';
import { topicDetails, topicSubject } from '../engine/topic-meta';
import QuestionVisual from '../components/QuestionVisual';
import { playButtonTap } from '../audio/sfx';

interface AssessmentProps {
  subject: Subject;
  difficulty: Difficulty;
  lang: Lang;
  sessionKey: number;
  excludeIds: readonly string[];
  onFinish: (answers: AnswerRecord[], bestStreak: number) => void;
  onBackHome: () => void;
}

const SUBJECT_NAME = { math: UI_STRINGS.math, english: UI_STRINGS.englishSection, chinese: UI_STRINGS.chineseSection };

/** A 20-question test paper: answer in any order, marked only when handed in. */
export default function Assessment({ subject, difficulty, lang, sessionKey, excludeIds, onFinish, onBackHome }: AssessmentProps) {
  const [seed] = useState(() => Date.now());
  const questions = useMemo(
    () => generateAssessmentPaper(subject, difficulty, `${seed}-${sessionKey}`, excludeIds),
    [subject, difficulty, seed, sessionKey, excludeIds],
  );
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<string[]>(() => new Array(questions.length).fill(''));
  const [reviewingSubmit, setReviewingSubmit] = useState(false);
  const [confirmingExit, setConfirmingExit] = useState(false);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const current = questions[index];
  const answeredCount = responses.filter((answer) => answer.trim()).length;
  const unansweredCount = questions.length - answeredCount;
  const uiLang = lang === 'zh' ? 'zh-Hans' : 'en';
  const paper = topicSubject(current.topic);
  const promptLang = paper === 'chinese' ? 'zh-Hans' : uiLang;
  const answerLang = paper === 'chinese' ? 'zh-Hans' : paper === 'english' ? 'en' : uiLang;

  useEffect(() => {
    promptRef.current?.focus();
  }, [index]);

  function setResponse(value: string) {
    setResponses((currentResponses) => currentResponses.map((response, item) => item === index ? value : response));
  }

  function goTo(next: number) {
    playButtonTap();
    setReviewingSubmit(false);
    setIndex(next);
  }

  function submitPaper() {
    const result = markAssessment(questions, responses, difficulty);
    onFinish(result.answers, result.bestStreak);
  }

  function requestExit() {
    playButtonTap();
    if (answeredCount === 0) onBackHome();
    else setConfirmingExit(true);
  }

  return (
    <div className="test">
      <header className="test__header">
        <button type="button" className="btn btn--icon" onClick={requestExit} aria-label={t(UI_STRINGS.leaveTest, lang)}>←</button>
        <div className="test__title">
          <h1>{t(SUBJECT_NAME[subject], lang)}: {t(UI_STRINGS.testPaper, lang)}</h1>
          <p>{t(UI_STRINGS[difficulty], lang)}, {answeredCount}/{questions.length} {t(UI_STRINGS.answered, lang)}</p>
        </div>
      </header>

      <nav className="test__nav" aria-label={t(UI_STRINGS.questions, lang)}>
        <ol>
          {questions.map((question, item) => {
            const done = !!responses[item]?.trim();
            return (
              <li key={question.id}>
                <button
                  type="button"
                  className={done ? 'test__nav-done' : undefined}
                  aria-current={item === index ? 'step' : undefined}
                  aria-label={`${lang === 'zh' ? `第 ${item + 1} 题` : `Question ${item + 1}`}${done ? `, ${t(UI_STRINGS.answered, lang)}` : ''}`}
                  onClick={() => goTo(item)}
                >{item + 1}</button>
              </li>
            );
          })}
        </ol>
        <p>{t(UI_STRINGS.answersHidden, lang)}</p>
      </nav>

      <section className={`page page--${paper} question test__paper`}>
        <p className="test__meta">{index + 1}. {t(topicDetails(current.topic).name, lang)}</p>
        <h2 className="question__prompt" lang={promptLang} ref={promptRef} tabIndex={-1}>{t(current.prompt, lang)}</h2>
        {current.visual && <QuestionVisual visual={current.visual} lang={lang} />}
        {current.kind === 'mcq' && current.choices && (
          <ol className="question__choices">
            {current.choices.map((choice, choiceIndex) => {
              const picked = responses[index] === choice;
              return (
                <li key={choice}>
                  <button type="button" className={`choice ${picked ? 'choice--picked' : ''}`} aria-pressed={picked} onClick={() => { playButtonTap(); setResponse(choice); }}>
                    <span className="choice__letter" aria-hidden="true">
                      {String.fromCharCode(65 + choiceIndex)}
                      {picked && (
                        <svg className="choice__circle" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
                          <path d="M23 4C12 3 4 11 4.5 22.5 5 33 13 40.5 23.5 40 34 39.5 40.5 31 40 21 39.5 11 32 3.5 20 5" />
                        </svg>
                      )}
                    </span>
                    <span className="choice__text" lang={answerLang}>{choice}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {current.kind === 'numeric' && (
          <label className="test__numeric">
            <span>{t(UI_STRINGS.enterAnswer, lang)}</span>
            <input className="pencil" inputMode="decimal" autoComplete="off" value={responses[index]} onChange={(event) => setResponse(event.target.value.replace(/[^0-9.-]/g, ''))} />
          </label>
        )}

        {reviewingSubmit && (
          <div className="test__submit" role="status">
            <p>{unansweredCount === 0
              ? t(UI_STRINGS.allAnswered, lang)
              : (lang === 'zh' ? `还有 ${unansweredCount} 题未作答。空白题会算作答错。` : `${unansweredCount} questions have no answer. Blank answers are marked wrong.`)}</p>
            <div className="test__actions">
              <button type="button" className="btn" onClick={() => setReviewingSubmit(false)}>{t(UI_STRINGS.keepChecking, lang)}</button>
              <button type="button" className="btn btn--ink" onClick={() => { playButtonTap(); submitPaper(); }}>{t(UI_STRINGS.submitTest, lang)}</button>
            </div>
          </div>
        )}

        <div className="test__actions">
          <button type="button" className="btn" disabled={index === 0} onClick={() => goTo(index - 1)}>{t(UI_STRINGS.previous, lang)}</button>
          {index + 1 < questions.length
            ? <button type="button" className="btn btn--ink" onClick={() => goTo(index + 1)}>{t(UI_STRINGS.next, lang)}</button>
            : <button type="button" className="btn btn--ink" onClick={() => { playButtonTap(); setReviewingSubmit(true); }}>{t(UI_STRINGS.reviewAndSubmit, lang)}</button>}
        </div>
      </section>

      {confirmingExit && (
        <div className="name-label__overlay" role="presentation">
          <div className="name-label" role="dialog" aria-modal="true" aria-labelledby="test-exit-title">
            <div className="name-label__body">
              <h2 id="test-exit-title">{t(UI_STRINGS.leaveTestTitle, lang)}</h2>
              <p>{t(UI_STRINGS.leaveTestBody, lang)}</p>
              <div className="test__actions">
                <button type="button" className="btn btn--ink" onClick={() => setConfirmingExit(false)}>{t(UI_STRINGS.keepWorking, lang)}</button>
                <button type="button" className="btn" onClick={onBackHome}>{t(UI_STRINGS.leaveTest, lang)}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
