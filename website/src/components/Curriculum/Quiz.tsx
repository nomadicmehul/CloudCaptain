import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useLocation} from '@docusaurus/router';
import {useLessonFrontMatter} from './useLesson';
import {readQuizRecord, writeQuizRecord} from './storage';
import {choiceOrder} from './shuffle';
import type {QuizQuestion, QuizStage} from './types';
import styles from './styles.module.css';

const LABELS: Record<QuizStage, {title: string; hint: string}> = {
  pre: {title: 'Before you start', hint: 'One question to find out what you already know. No score pressure.'},
  check: {title: 'Check your understanding', hint: 'Three questions on what you just built and used.'},
  post: {title: 'Lock it in', hint: 'Two questions that connect this lesson to the next one. Both right marks the lesson complete.'},
};

type Props = {stage?: QuizStage; questions?: QuizQuestion[]};

export default function Quiz({stage = 'check', questions: explicit}: Props): React.JSX.Element | null {
  const {quiz} = useLessonFrontMatter();
  const {pathname} = useLocation();
  const questions = useMemo(
    () => (explicit || quiz?.questions || []).filter((q) => q.stage === stage),
    [explicit, quiz, stage],
  );
  // Choices are shown shuffled, but every radio keeps its original index as
  // its value, so scoring and saved answers are unaffected.
  const seedBase = quiz?.lesson ?? pathname;
  const orders = useMemo(
    () => Object.fromEntries(questions.map((q) => [q.id, choiceOrder(q.choices, `${seedBase}:${q.id}`)])),
    [questions, seedBase],
  );
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const moveFocus = useRef<'score' | 'first' | null>(null);

  // Runs after every render: move focus once a check or retry has committed.
  useEffect(() => {
    if (moveFocus.current === 'score') scoreRef.current?.focus();
    if (moveFocus.current === 'first') firstInput.current?.focus();
    moveFocus.current = null;
  });

  useEffect(() => {
    const record = readQuizRecord(pathname);
    if (record && record.scores[stage]) {
      const previous: Record<string, number> = {};
      for (const q of questions) if (q.id in record.answers) previous[q.id] = record.answers[q.id];
      setPicked(previous);
      setSubmitted(Object.keys(previous).length === questions.length && questions.length > 0);
    }
  }, [pathname, stage, questions]);

  if (questions.length === 0) return null;

  const correct = questions.filter((q) => picked[q.id] === q.answer).length;
  const answered = questions.every((q) => picked[q.id] !== undefined);

  const submit = () => {
    moveFocus.current = 'score';
    setSubmitted(true);
    const previous = readQuizRecord(pathname) || {answers: {}, scores: {}, attempts: 0, lastUpdated: 0};
    const perfect = correct === questions.length;
    writeQuizRecord(pathname, {
      ...previous,
      answers: {...previous.answers, ...picked},
      scores: {...previous.scores, [stage]: [correct, questions.length]},
      attempts: previous.attempts + 1,
      lastUpdated: Date.now(),
      passedAt: stage === 'post' && perfect ? Date.now() : previous.passedAt,
    });
  };

  const retry = () => {
    moveFocus.current = 'first';
    setPicked({});
    setSubmitted(false);
  };

  return (
    <section className={styles.quiz} data-stage={stage} aria-label={LABELS[stage].title}>
      <header className={styles.quizHeader}>
        <span className={styles.quizKicker}>Quiz · {stage}</span>
        <h4 className={styles.quizTitle}>{LABELS[stage].title}</h4>
        <p className={styles.quizHint}>{LABELS[stage].hint}</p>
      </header>

      {questions.map((q, qi) => {
        const chosen = picked[q.id];
        const isRight = chosen === q.answer;
        return (
          <fieldset key={q.id} className={styles.question} disabled={submitted}>
            <legend className={styles.prompt}>
              <span className={styles.qNumber}>{qi + 1}</span> {q.prompt}
            </legend>
            {orders[q.id].map((ci, oi) => {
              const choice = q.choices[ci];
              const state = !submitted ? '' : ci === q.answer ? 'right' : ci === chosen ? 'wrong' : '';
              return (
                <label key={ci} className={styles.choice} data-state={state}>
                  <input
                    ref={qi === 0 && oi === 0 ? firstInput : undefined}
                    type="radio"
                    name={`${pathname}-${q.id}`}
                    value={ci}
                    checked={chosen === ci}
                    onChange={() => setPicked((p) => ({...p, [q.id]: ci}))}
                  />
                  <span>{choice}</span>
                  {state === 'right' && <span className={styles.choiceMark}>✓ correct answer</span>}
                  {state === 'wrong' && <span className={styles.choiceMark}>✗ your answer</span>}
                </label>
              );
            })}
            {submitted && (
              <p className={styles.explanation} data-state={isRight ? 'right' : 'wrong'}>
                <strong>{isRight ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
              </p>
            )}
          </fieldset>
        );
      })}

      <footer className={styles.quizFooter}>
        {!submitted ? (
          <button type="button" className="button button--primary button--sm" disabled={!answered} onClick={submit}>
            Check answer{questions.length > 1 ? 's' : ''}
          </button>
        ) : (
          <>
            <span
              ref={scoreRef}
              tabIndex={-1}
              className={styles.score}
              data-state={correct === questions.length ? 'right' : 'wrong'}
              aria-live="polite"
            >
              {correct} / {questions.length} correct
            </span>
            <button type="button" className="button button--secondary button--sm" onClick={retry}>
              Try again
            </button>
          </>
        )}
      </footer>
    </section>
  );
}
