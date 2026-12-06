import { useState } from 'react';
import './QuestionCard.css';
import type { Lang, Question } from '../engine/types';
import { t, UI_STRINGS } from '../engine/i18n';
import Keypad from './Keypad';
import Mark from './Mark';
import { playButtonTap } from '../audio/sfx';
import { topicSubject } from '../engine/topic-meta';
import { constructedSubject } from '../engine/constructed';
import QuestionVisual from './QuestionVisual';

interface QuestionCardProps {
  question: Question;
  lang: Lang;
  onAnswer: (givenAnswer: string, correct: boolean) => void;
  onNext: () => void;
  nextLabel: string;
}

type FeedbackState = 'none' | 'correct' | 'wrong' | 'review' | 'complete';

export default function QuestionCard({ question, lang, onAnswer, onNext, nextLabel }: QuestionCardProps) {
  const [feedback, setFeedback] = useState<FeedbackState>('none');
  const [selected, setSelected] = useState<string | null>(null);
  const [numericValue, setNumericValue] = useState('');
  const [draft, setDraft] = useState('');
  const [checkedCriteria, setCheckedCriteria] = useState<boolean[]>([]);

  const paper = topicSubject(question.topic);
  const uiLang = lang === 'zh' ? 'zh-Hans' : 'en';
  // Assessed language text keeps its own language whatever the interface language is.
  const studioSubject = constructedSubject(question.topic);
  const promptLang = paper === 'chinese' ? 'zh-Hans' : uiLang;
  const answerLang = studioSubject ? uiLang : paper === 'chinese' ? 'zh-Hans' : paper === 'english' ? 'en' : uiLang;
  const responseLang = studioSubject === 'chinese' ? 'zh-Hans' : studioSubject === 'english' ? 'en' : uiLang;
  const marked = feedback === 'correct' || feedback === 'wrong';

  function answersMatch(given: string, expected: string): boolean {
    if (given === expected) return true;
    if (question.kind !== 'numeric') return false;
    // "25" and "20.5" must count for answers formatted as "25.00" / "20.50"
    const g = Number(given);
    const e = Number(expected);
    return Number.isFinite(g) && Number.isFinite(e) && g === e;
  }

  function submit(givenAnswer: string) {
    if (feedback !== 'none') return;
    const isCorrect = answersMatch(givenAnswer.trim(), question.answer.trim());
    setSelected(givenAnswer);
    setFeedback(isCorrect ? 'correct' : 'wrong');
    onAnswer(givenAnswer.trim(), isCorrect);
  }

  // `skipped` lets a learner who is stuck move on: they still see the example
  // and rubric, and the item stays unscored either way.
  function revealReview(skipped = false) {
    if ((!skipped && !draft.trim()) || !question.selfReview) return;
    setCheckedCriteria(new Array(question.selfReview.criteria.length).fill(false));
    setFeedback('review');
  }

  function completeReview() {
    onAnswer(draft.trim(), false);
    setFeedback('complete');
  }

  const nextButton = (
    <button type="button" className="btn btn--ink question__next" onClick={() => { playButtonTap(); onNext(); }}>{nextLabel}</button>
  );

  return (
    <article className={`page page--${paper} question`}>
      <p className="question__prompt" lang={promptLang}>{t(question.prompt, lang)}</p>
      {question.visual && <QuestionVisual visual={question.visual} lang={lang} />}

      {question.kind === 'mcq' && question.choices && (
        <ol className="question__choices">
          {question.choices.map((choice, index) => {
            const isAnswer = marked && choice === question.answer;
            const isWrongPick = marked && choice === selected && choice !== question.answer;
            return (
              <li key={choice}>
                <button
                  type="button"
                  className={`choice ${choice === selected ? 'choice--picked' : ''}`}
                  disabled={feedback !== 'none'}
                  onClick={() => { playButtonTap(); submit(choice); }}
                >
                  <span className="choice__letter" aria-hidden="true">
                    {String.fromCharCode(65 + index)}
                    {choice === selected && (
                      <svg className="choice__circle" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
                        <path d="M23 4C12 3 4 11 4.5 22.5 5 33 13 40.5 23.5 40 34 39.5 40.5 31 40 21 39.5 11 32 3.5 20 5" />
                      </svg>
                    )}
                  </span>
                  <span className="choice__text" lang={answerLang}>{choice}</span>
                  {isAnswer && <Mark kind="tick" draw={choice === selected} label={t(UI_STRINGS.correct, lang)} className="choice__mark" />}
                  {isWrongPick && <Mark kind="cross" draw label={t(UI_STRINGS.incorrect, lang)} className="choice__mark" />}
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {question.kind === 'numeric' && (
        <div className="question__numeric">
          <Keypad value={numericValue} onChange={setNumericValue} onSubmit={() => submit(numericValue)} disabled={feedback !== 'none'} lang={lang} />
          {marked && <Mark kind={feedback === 'correct' ? 'tick' : 'cross'} draw className="question__numeric-mark" />}
        </div>
      )}

      {question.kind === 'self-check' && question.selfReview && feedback === 'none' && (
        <div className="question__draft">
          <label htmlFor={`draft-${question.id}`}>{t(UI_STRINGS.writeFirst, lang)}</label>
          <textarea id={`draft-${question.id}`} className="pencil" lang={responseLang} value={draft} onChange={(event) => setDraft(event.target.value)} rows={6} maxLength={900} />
          <small>{draft.length}/900</small>
          <div className="question__draft-actions">
            <button type="button" className="btn btn--ink" disabled={!draft.trim()} onClick={() => { playButtonTap(); revealReview(); }}>{t(UI_STRINGS.revealExample, lang)}</button>
            <button type="button" className="btn btn--plain" onClick={() => { playButtonTap(); revealReview(true); }}>{t(UI_STRINGS.skipToExample, lang)}</button>
          </div>
        </div>
      )}

      {question.kind === 'self-check' && question.selfReview && feedback === 'review' && (
        <div className="question__self-review" role="region" aria-label={t(UI_STRINGS.checkYourWork, lang)}>
          {draft.trim() && <p className="question__own pencil" lang={responseLang}>{draft.trim()}</p>}
          <div className="red-note question__model">
            <p className="question__model-label">{t(UI_STRINGS.exampleResponse, lang)}</p>
            <p lang={responseLang}>{t(question.selfReview.modelAnswer, lang)}</p>
          </div>
          <fieldset className="question__checklist">
            <legend>{t(UI_STRINGS.checkYourWork, lang)}</legend>
            {question.selfReview.criteria.map((criterion, index) => (
              <label key={criterion.en}>
                <input type="checkbox" checked={checkedCriteria[index] ?? false} onChange={() => setCheckedCriteria((values) => values.map((value, item) => item === index ? !value : value))} />
                <span lang={responseLang}>{t(criterion, lang)}</span>
              </label>
            ))}
          </fieldset>
          <p className="question__unscored">{t(UI_STRINGS.notScored, lang)}</p>
          <button type="button" className="btn btn--ink" onClick={() => { playButtonTap(); completeReview(); }}>{t(UI_STRINGS.completeSelfCheck, lang)}</button>
        </div>
      )}

      {question.kind === 'self-check' && feedback === 'complete' && (
        <div className="question__marking" role="status">
          <p className="question__unscored">{t(UI_STRINGS.selfCheckDone, lang)}</p>
          {nextButton}
        </div>
      )}

      {marked && (
        <div className="question__marking" role="status" aria-live="polite">
          <div className={`red-note question__note ${feedback === 'correct' ? 'red-note--right' : ''}`}>
            <p className="question__verdict">{t(feedback === 'correct' ? UI_STRINGS.correct : UI_STRINGS.incorrect, lang)}</p>
            {feedback === 'wrong' && <p>{t(UI_STRINGS.correctAnswerWas, lang)} <strong lang={answerLang}>{question.answer}</strong></p>}
            {question.explain && <p lang={promptLang}>{t(question.explain, lang)}</p>}
          </div>
          {nextButton}
        </div>
      )}
    </article>
  );
}
