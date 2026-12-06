'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/Icon.jsx';
import {
  firstReadingCheckpointId, lessonOutline, lessonStageDefinitions, lessonStageFor, lessonStages,
  lockedLessonStages, speedReadingPilot as pilot, speedReadingProgram,
} from '@/data/speed-reading-pilot.js';
import { storyVariant } from '@/data/speed-reading-stories.js';
import { readingLessonPlans } from '@/data/speed-reading-missions.js';
import { countReadingWords, readingBenchmarks, readingSeconds, readingStreak, validReadingTime, wordsPerMinute } from '@/data/speed-reading-metrics.js';
import { completeReadingStep, readingProfile, saveReadingProfile } from '@/data/speed-reading-progress.js';
import { AudioButton, Button, ContinueExercise, Options, ReadingTimer, ReadingTimerActions, useNarrator } from './ReadingControls.jsx';
import { CourseGame, EventOrder, HiddenEndings, MovingMask } from './ReadingExercises.jsx';
import { FluencyResult, PaceHistory, PaceResult, Reward, Stars } from './ReadingResults.jsx';
import { ReadingMission } from './ReadingMission.jsx';
import { ReviewBonus, ReviewStep } from './WeekOneActivities.jsx';

const gradeUrl = '/api/speed-reading-pilot/grade';
const earlyFinish = 'Кажется, ты нажал раньше времени. Давай прочитаем ещё раз в удобном темпе.';
const fastConfirm = 'Взрослый рядом: ребёнок правда прочитал так быстро';

function migrateLegacy(saved) {
  // Step IDs changed in v3: keep old measurements as history, but drop awards
  // for lessons that now contain steps the child has not completed yet.
  const byGrade = Object.fromEntries(Object.entries(saved?.byGrade ?? {}).map(([grade, profile]) => {
    const awards = Object.fromEntries(Object.entries(profile?.awards ?? {}).filter(([lessonId]) => {
      const lesson = pilot.lessons.find(({ id }) => id === lessonId);
      return lesson?.steps.filter(({ type }) => type !== 'mission').every(({ id }) => profile.steps?.[id]);
    }));
    return [grade, { ...profile, awards }];
  }));
  return { ...saved, byGrade };
}

function savedProgress() {
  try {
    const current = localStorage.getItem(pilot.storageKey);
    const saved = current ? JSON.parse(current) : migrateLegacy(JSON.parse(localStorage.getItem(pilot.legacyStorageKey)));
    return { ...saved, grade: [1, 2, 3].includes(saved?.grade) ? saved.grade : null };
  } catch {
    return {};
  }
}

function restorePreviewProgress(progress, continuation) {
  if (progress.reviewImported) return progress;
  let old;
  try { old = JSON.parse(localStorage.getItem('speed-reading-week-one-review-v1')); } catch { return progress; }
  if (![1, 2, 3].includes(old?.grade)) return progress;
  let next = { ...progress, grade: progress.grade ?? old.grade, reviewImported: true };
  for (const grade of [1, 2, 3]) {
    const reviewer = old.byGrade?.[grade];
    if (!reviewer) continue;
    let profile = readingProfile(next, grade);
    for (const lesson of continuation) {
      const entry = reviewer.entries?.[lesson.id];
      if (!entry || lesson.steps.some(({ id }) => profile.steps[id])) continue;
      const checkpoint = lesson.steps.find(({ type }) => type === 'checkpoint');
      const measurement = entry.records?.[checkpoint.id];
      const migratedMeasurement = measurement && {
        first: { ...measurement, stepId: checkpoint.id, title: lesson.title, total: checkpoint.questions.length },
      };
      profile = {
        ...profile,
        steps: { ...profile.steps, ...entry.records },
        measurements: migratedMeasurement ? { ...profile.measurements, [checkpoint.id]: migratedMeasurement } : profile.measurements,
        openedCheckpoints: { ...profile.openedCheckpoints, [checkpoint.id]: Boolean(entry.measurementOpened || entry.lastMeasurement || measurement) },
        bonuses: { ...profile.bonuses, [lesson.id]: Boolean(entry.bonus) },
        awards: entry.done ? { ...profile.awards, [lesson.id]: { stars: 1 + Number(measurement?.correct >= 2) + Number(measurement?.correct === 3) } } : profile.awards,
        cursor: !profile.cursor && reviewer.lesson === lesson.id ? { lessonId: lesson.id, stepId: entry.cursor } : profile.cursor,
      };
    }
    next = saveReadingProfile(next, grade, profile);
  }
  return next;
}

function ReadingTip({ children, className = '' }) {
  return <div className={`srp-technique ${className}`}><Icon name="spark" className="h-5 w-5" /><p>{children}</p></div>;
}

function Story({ story, cover, narrator, storyRef, anchor, evidence, onPickSentence, readingTip }) {
  return (
    <section className="srp-reader" aria-labelledby="srp-story-title" tabIndex={-1} ref={storyRef}>
      {cover && (
        <div className="srp-cover" data-cover={cover}>
          <Image src={`/images/speed-reading-pilot/${cover}.webp`} alt={story.alt ?? ''} fill sizes="(max-width: 760px) 100vw, 640px" />
        </div>
      )}
      <div className="srp-paper">
        <div className="srp-story-heading">
          <h2 id="srp-story-title">{story.title}</h2>
          <AudioButton narrator={narrator} clip={story.id} label="Послушать историю" />
        </div>
        {readingTip && <ReadingTip className="srp-mobile-tip">{readingTip}</ReadingTip>}
        {story.paragraphs.map((paragraph, index) => {
          const start = anchor ? paragraph.indexOf(anchor) : -1;
          const clip = `${story.id}-p${index + 1}`;
          return (
            <div className={`srp-paragraph${start >= 0 ? ' srp-paragraph-marked' : ''}`} key={index} data-playing={narrator.playing === clip}>
              {onPickSentence ? (
                <div className="srp-sentences">
                  {paragraph.match(/[^.!?]+[.!?]+|[^.!?]+$/gu).map((part) => {
                    const sentence = part.trim();
                    return (
                      <button type="button" key={sentence} aria-pressed={evidence === sentence} onClick={() => onPickSentence(sentence)}>
                        {sentence === anchor ? <mark>{sentence}</mark> : sentence}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p>
                  {start < 0 ? paragraph : <>
                    {paragraph.slice(0, start)}<mark>{anchor}</mark>{paragraph.slice(start + anchor.length)}
                  </>}
                </p>
              )}
              <AudioButton
                compact
                narrator={narrator}
                clip={clip}
                label={`Послушать абзац ${index + 1}`}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FluencyPractice({ story, step, grade, narrator, onFinish, onWithoutResult }) {
  const [started, setStarted] = useState(null);
  const [passes, setPasses] = useState([]);
  const [tooSoon, setTooSoon] = useState(0);
  const [rejectedSeconds, setRejectedSeconds] = useState(null);
  const [fastPass, setFastPass] = useState(null);
  const [confirmedFast, setConfirmedFast] = useState(false);
  const [meaningClear, setMeaningClear] = useState(false);
  const retryNotice = useRef(null);
  const finished = passes.length === step.passCount;
  const retrying = started === null && tooSoon > 0;
  const paragraph = story.paragraphs[step.paragraphIndex];
  const wordCount = countReadingWords([paragraph]);

  useEffect(() => {
    if (!retrying) return;
    retryNotice.current?.focus({ preventScroll: true });
    retryNotice.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [retrying, tooSoon]);

  function startPass() {
    setFastPass(null);
    narrator.stop();
    setStarted(performance.now());
  }

  function finishPass() {
    const seconds = readingSeconds(started);
    setStarted(null);
    if (!validReadingTime(wordCount, seconds, grade, confirmedFast)) {
      setRejectedSeconds(seconds);
      setTooSoon((count) => count + 1);
      setFastPass(validReadingTime(wordCount, seconds, grade, true) ? seconds : null);
      return;
    }
    setTooSoon(0);
    setPasses((previous) => [...previous, seconds]);
  }

  function confirmFast() {
    setConfirmedFast(true);
    setTooSoon(0);
    setPasses((previous) => [...previous, fastPass]);
    setFastPass(null);
  }

  return (
    <div className="srp-fluency">
      <p className="srp-fluency-text">{paragraph}</p>
      {started === null && passes.length === 1 &&
        <AudioButton narrator={narrator} clip={`${story.id}-p${step.paragraphIndex + 1}`} label="Послушать пример Марины" />}
      {finished && <FluencyResult passes={passes} wordCount={wordCount} meaningClear={meaningClear} />}
      <ReadingTimer started={started} seconds={finished ? passes.at(-1) : null}
        attempt={finished ? undefined : `Чтение ${passes.length + 1} из ${step.passCount}`}
        readyHint={retrying ? 'Эту попытку можно повторить.' : passes.length
          ? `Предыдущее чтение заняло ${passes.at(-1).toLocaleString('ru-RU')} с. Начни следующую попытку, когда будешь готов.`
          : undefined}
      >
        {retrying && <div className="srp-reading-retry" role="alert" tabIndex={-1} ref={retryNotice}>
          <strong>Чтение {passes.length + 1} из {step.passCount} пока не засчитано</strong>
          <p>Прошло всего {rejectedSeconds.toLocaleString('ru-RU')} с. Попробуй ещё раз или перейди дальше без записи результата.</p>
        </div>}
        {finished ? (
          <>
            <p>Представь, что друг слушает тебя. По последнему чтению он понял бы, где это случилось и что произошло?</p>
            <label className="srp-fluency-check"><input type="checkbox" checked={meaningClear} onChange={(event) => setMeaningClear(event.target.checked)} /> Да, я прочитал так, чтобы это было понятно</label>
            <ContinueExercise onWithoutResult={onWithoutResult} onContinue={() => onFinish({ passes, wordCount, confirmedFast, meaningClear })} />
          </>
        ) : (
          <ReadingTimerActions running={started !== null} onStart={startPass} onFinish={finishPass} onCancel={() => setStarted(null)}
            startLabel={retrying ? 'Повторить попытку' : ['Начать первое чтение', 'Начать второе чтение', 'Начать третье чтение'][passes.length]}
          />
        )}
        {retrying && <button type="button" className="srp-reading-cancel" onClick={onWithoutResult}>Дальше без записи результата</button>}
        {retrying && tooSoon > 1 && fastPass !== null &&
          <div className="srp-actions"><Button secondary onClick={confirmFast}>{fastConfirm}</Button></div>}
      </ReadingTimer>
    </div>
  );
}

function PauseSentence({ phrases }) {
  return (
    <p className="srp-pause-sentence">
      {phrases.map((phrase, index) => (
        <span className="srp-pause-segment" key={index}>
          {phrase}{index < phrases.length - 1 && <span className="srp-pause-marker"><Icon name="pause" className="h-4 w-4" />Пауза</span>}
        </span>
      ))}
    </p>
  );
}

function ReadingLab({ step, record, narrator, onFinish, onNext, onWithoutResult }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [firstTry, setFirstTry] = useState(0);
  const round = step.rounds[index];
  const solved = feedback === 'correct' || feedback === 'review';
  const lastRound = index === step.rounds.length - 1;
  const readbackRef = useRef(null);
  const pauseErrorRef = useRef(null);
  const pauseCount = step.pauses ? round.correct.length : 0;
  const pauseError = step.pauses && feedback === 'hint';
  const wrongPauses = pauseError ? picked.filter((option) => !round.correct.includes(option)) : [];
  const wrongBoundary = wrongPauses[0];
  const wrongPair = wrongPauses.length === 1
    ? `${round.parts[wrongBoundary].split(' ').at(-1)} ${round.parts[wrongBoundary + 1].split(' ')[0].replace(/[.!?,;:]$/u, '')}`
    : '';

  useEffect(() => {
    if (!step.pauses || !solved) return;
    readbackRef.current?.focus({ preventScroll: true });
    readbackRef.current?.scrollIntoView({ block: 'nearest' });
  }, [step.pauses, solved]);

  useEffect(() => {
    if (pauseError) pauseErrorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [pauseError]);

  function toggle(option) {
    setPicked((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
    if (pauseError) setFeedback(null);
  }

  function check() {
    if (picked.length === round.correct.length && round.correct.every((option) => picked.includes(option))) {
      if (attempts === 0) setFirstTry(firstTry + 1);
      setFeedback('correct');
    } else if (attempts > 0) {
      setPicked(round.correct);
      setFeedback('review');
    } else {
      setAttempts(1);
      setFeedback('hint');
    }
  }

  function nextRound() {
    setIndex(index + 1);
    setPicked([]);
    setAttempts(0);
    setFeedback(null);
  }

  function pickButton(option, label, accessibleName) {
    const mistake = wrongPauses.includes(option);
    return (
      <button
        type="button"
        key={option}
        className="srp-lab-pick"
        data-mistake={mistake || undefined}
        aria-label={mistake ? `${accessibleName} — ошибка` : accessibleName}
        aria-pressed={picked.includes(option)}
        disabled={solved}
        onClick={() => toggle(option)}
      >{mistake ? 'Ошибка' : label}</button>
    );
  }

  return (
    <>
      <div className="srp-task-heading">
        <h2 id="srp-task-title">{step.title}</h2>
        <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />
      </div>
      {record ? (
        <>
          <p className="srp-task-prompt" role="status">{record.status === 'without-result'
            ? 'Пройдено без записи результата.'
            : `Самостоятельно с первой попытки: ${record.correct} из ${step.rounds.length}.`}</p>
          <div className="srp-actions"><Button onClick={onNext}>Дальше <Icon name="arrow" className="h-5 w-5" /></Button></div>
        </>
      ) : (
        <>
          <p className="srp-task-prompt">{step.pauses
            ? 'Прочитай предложение про себя. Нажми «Пауза» между словами там, где удобно ненадолго остановиться.'
            : step.prompt}</p>
          {step.pauses && index === 0 && !solved && (
            <div className="srp-pause-example">
              <p><strong>Пример.</strong> Произнеси «После уроков», чуть помолчи, потом скажи «мы пошли домой».</p>
              <PauseSentence phrases={['После уроков', 'мы пошли домой.']} />
            </div>
          )}
          <p className="srp-question">{index + 1} из {step.rounds.length}. {step.pauses
            ? (solved ? 'Прочитай вслух' : pauseCount === 1 ? 'Отметь одну паузу' : 'Отметь две паузы')
            : round.title}</p>
          {step.pauses && solved ? (
            <div className="srp-pause-readback" tabIndex={-1} ref={readbackRef}>
              <p>{feedback === 'correct' ? 'Верно.' : 'В ответе была ошибка. Посмотри на отмеченные паузы.'} Прочитай фразу целиком. На отметке «Пауза» остановись на мгновение.</p>
              <PauseSentence phrases={round.parts.reduce((phrases, part, partIndex) => {
                if (partIndex === 0 || round.correct.includes(partIndex - 1)) phrases.push(part);
                else phrases[phrases.length - 1] += ` ${part}`;
                return phrases;
              }, [])} />
            </div>
          ) : (
            <div className={`srp-lab-parts${step.pauses ? ' srp-lab-phrase' : ''}`} role="group" aria-label={step.pauses ? 'Места для пауз' : 'Варианты ответа'}>
              {round.parts.map((part, option) => step.pauses ? (
                <span className="srp-pause-segment" key={part}>
                  {part}{option < round.parts.length - 1 && pickButton(option, 'Пауза', `Пауза после «${part}»`)}
                </span>
              ) : pickButton(option, part))}
            </div>
          )}
          {pauseError && (
            <div className="srp-lab-feedback srp-pause-error" role="alert" ref={pauseErrorRef}>
              <p><strong>Пауза не на месте.</strong> Нажми на отметку «Ошибка», чтобы её убрать, и выбери другое место.</p>
              {wrongPair && <p>Здесь слова «{wrongPair}» читаются вместе.</p>}
              <p>{round.hint}</p>
            </div>
          )}
          {step.pauses && !solved && !pauseError && (
            <p className="srp-pause-count" role="status">
              Отмечено {picked.length} из {pauseCount}. {picked.length > pauseCount
                ? 'Нажми на лишнюю отметку, чтобы её убрать.'
                : 'Чтобы убрать отметку, нажми на неё ещё раз.'}
            </p>
          )}
          {feedback && !step.pauses && (
            <p role="status" className="srp-lab-feedback" data-tone={feedback === 'hint' ? 'error' : undefined}>
              {feedback === 'correct' ? 'Верно!' : <>
                <strong>{feedback === 'hint' ? 'Пока неверно. Попробуй ещё раз.' : 'Вот подходящие ответы.'}</strong> {round.hint}
              </>}
            </p>
          )}
          {solved && lastRound ? <>
            <p className="srp-task-prompt">Самостоятельно с первой попытки: {firstTry} из {step.rounds.length}.</p>
            <ContinueExercise label={step.pauses ? 'Я прочитал · дальше' : undefined} onWithoutResult={onWithoutResult}
              onContinue={() => onFinish({ status: 'lab', correct: firstTry })} />
          </> : (
            <div className="srp-actions">
              {solved ? <Button onClick={nextRound}>{step.pauses ? 'Я прочитал · следующее предложение' : 'Следующий раунд'}</Button>
                : <Button onClick={check} disabled={step.pauses ? picked.length !== pauseCount : !picked.length}>{step.pauses ? 'Проверить паузы' : 'Проверить выбор'}</Button>}
            </div>
          )}
        </>
      )}
    </>
  );
}

function ReadingCheckpoint({ step, record, grade, opened, narrator, onOpen, onComplete, onNext, nextLabel }) {
  const [started, setStarted] = useState(null);
  const [seconds, setSeconds] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [selected, setSelected] = useState('');
  const [tooSoon, setTooSoon] = useState(0);
  const [fastTime, setFastTime] = useState(null);
  const [confirmedFast, setConfirmedFast] = useState(false);
  const [reread, setReread] = useState(false);
  const [useAlternate, setUseAlternate] = useState(false);
  const questionRef = useRef(null);
  const timedTextRef = useRef(null);
  const textKey = step.alternate && (record ? record.textKey === step.alternate.story.id : useAlternate)
    ? step.alternate.story.id : step.id;
  const current = textKey === step.id ? step : step.alternate;
  const story = storyVariant(current.story, grade);
  const questions = current.questions;
  const alreadyOpened = Boolean(opened[textKey]);
  const question = questions[answers.length];
  const wordCount = countReadingWords(story.paragraphs);

  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
  }, [question, seconds]);

  useEffect(() => {
    if (started === null) return;
    timedTextRef.current?.focus({ preventScroll: true });
    timedTextRef.current?.scrollIntoView({ block: 'nearest' });
  }, [started]);

  function confirmAnswer() {
    const next = [...answers, Number(selected)];
    if (next.length === questions.length) {
      const correct = questions.filter((item, index) => item.correct === next[index]).length;
      onComplete({ status: 'checkpoint', seconds, correct, answers: next, wordCount, reread, confirmedFast, textKey });
    }
    setAnswers(next);
    setSelected('');
  }

  function finishReading() {
    const elapsed = readingSeconds(started);
    if (validReadingTime(wordCount, elapsed, grade)) {
      setSeconds(elapsed);
    } else {
      setStarted(null);
      setTooSoon((count) => count + 1);
      setFastTime(validReadingTime(wordCount, elapsed, grade, true) ? elapsed : null);
    }
  }

  function confirmFast() {
    setConfirmedFast(true);
    setSeconds(fastTime);
  }

  return (
    <>
      <div className="srp-task-heading">
        <h2 id="srp-task-title">{step.title}</h2>
        {started === null && !record && !alreadyOpened && <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />}
      </div>
      {!record && seconds === null && <div className="srp-cover srp-check-cover" data-cover={story.cover}>
        <Image alt={story.alt ?? ''} src={`/images/speed-reading-pilot/${story.cover}.webp`} fill sizes="(max-width: 760px) 100vw, 750px" loading="eager" />
      </div>}
      {record ? (
        <>
          <PaceResult record={record} total={questions.length} />
          {record.personalBest && <p className="srp-record" role="status">Личный рекорд на этом тексте!</p>}
          <details className="srp-check-review">
            <summary>Посмотреть разбор</summary>
            <ol>{questions.map(({ text, note, correct, options }, index) => {
              const picked = record.answers?.[index];
              return <li key={text}>
                <strong>{text}</strong>
                {picked === correct && <p className="srp-review-correct">Верно.</p>}
                {Number.isInteger(picked) && picked !== correct && <>
                  <p className="srp-review-error">Твой ответ — {options[picked]}</p>
                  <p>Верный ответ — {options[correct]}</p>
                </>}
                <p>{note}</p>
              </li>;
            })}</ol>
            {story.cover && <div className="srp-cover srp-review-cover">
              <Image alt={story.alt ?? ''} src={`/images/speed-reading-pilot/${story.cover}.webp`} fill sizes="(max-width: 760px) 100vw, 750px" />
            </div>}
            <div className="srp-fluency-text srp-check-text">
              <h3>{story.title}</h3>
              {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </details>
          <div className="srp-actions"><Button onClick={onNext}>{nextLabel} <Icon name="arrow" className="h-5 w-5" /></Button></div>
        </>
      ) : seconds !== null && question ? (
        <>
          <p className="srp-task-prompt">По памяти · вопрос {answers.length + 1} из {questions.length}</p>
          <p className="srp-question" tabIndex={-1} ref={questionRef}>{question.text}</p>
          <Options options={question.options.map((text, index) => ({ text, id: String(index) }))} selected={selected} onPick={setSelected} />
          <ReadingTimer seconds={seconds}>
            <div className="srp-actions"><Button disabled={selected === ''} onClick={confirmAnswer}>{answers.length + 1 === questions.length ? 'Показать результат' : 'Следующий вопрос'}</Button></div>
          </ReadingTimer>
        </>
      ) : started !== null ? (
        <div className="srp-timed-reading" tabIndex={-1} ref={timedTextRef}>
          <div className="srp-fluency-text srp-check-text">
            <h3>{story.title}</h3>
            {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <ReadingTimer started={started}>
            <ReadingTimerActions running onFinish={finishReading} onCancel={() => setStarted(null)} finishLabel="Я дочитал · к вопросам" />
          </ReadingTimer>
        </div>
      ) : (
        <>
          <p className="srp-task-prompt">{alreadyOpened ? 'Этот текст уже открывался. Прочитай его вслух и ответь на три вопроса по памяти.' : step.prompt}</p>
          <ReadingTimer readyHint="Секундомер запустится, когда ты откроешь текст.">
            {tooSoon > 0 && <p className="srp-check-tip" role="status">{earlyFinish}</p>}
            <ReadingTimerActions startLabel={alreadyOpened ? 'Повторить замер' : 'Открыть новый текст и начать'}
              onStart={() => {
                setReread(alreadyOpened);
                onOpen(textKey);
                setFastTime(null);
                narrator.stop();
                setStarted(performance.now());
              }}
            />
            {step.alternate && opened[step.id] && <div className="srp-actions">
              <Button secondary onClick={() => {
                setUseAlternate(!useAlternate);
                setTooSoon(0);
                setFastTime(null);
                setConfirmedFast(false);
              }}>{useAlternate ? 'Вернуться к первому тексту' : opened[step.alternate.story.id] ? 'Выбрать запасной текст' : 'Выбрать новый текст для замера'}</Button>
            </div>}
            {tooSoon > 1 && fastTime !== null && <div className="srp-actions"><Button secondary onClick={confirmFast}>{fastConfirm}</Button></div>}
          </ReadingTimer>
        </>
      )}
    </>
  );
}

function Activity({
  step, record, technique, grade, evidence, clearEvidence, onComplete, onNext, onWithoutResult, onAnchor, onStory,
  nextLabel, readNextLabel, narrator, aiMode, modelAvailable, onMode, onModelUnavailable, story,
}) {
  const [answer, setAnswer] = useState('');
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState(aiMode ? 'free' : 'choice');
  const [attempts, setAttempts] = useState(0);
  const [hint, setHint] = useState(null);
  const [sawHint, setSawHint] = useState(false);
  const [usedModel, setUsedModel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modelFallback, setModelFallback] = useState(false);
  const request = useRef(null);
  const guidanceRef = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  const isRead = step.type === 'read';
  const isReason = step.type === 'reason';
  const isFluency = step.type === 'fluency';
  const isMemory = step.type === 'memory';
  const isEvidence = step.type === 'evidence';
  const mustTryFirst = isMemory && attempts === 0;
  const reveal = attempts >= 2;
  const writing = isReason && mode === 'free' && aiMode && modelAvailable;

  useEffect(() => {
    if (attempts > 0 && !record) guidanceRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [attempts, record]);

  function finish(status, aiUsed = usedModel, metrics = {}) {
    onComplete({
      status,
      firstTry: status === 'correct' && attempts === 0 && !sawHint,
      usedHint: sawHint,
      sawExplanation: status === 'reviewed',
      aiUsed,
      ...metrics,
    });
  }

  function showHint(id, source = 'lesson') {
    setSawHint(true);
    setHint({ id, source });
  }

  function checkAnswer() {
    const correct = isEvidence ? evidence === step.anchorSentence : selected === step.correct;

    if (correct) {
      finish('correct');
      return;
    }

    setAttempts((count) => count + 1);
    setSelected('');
    if (isEvidence) clearEvidence();
    showHint(step.errorOptionIds?.[selected] ?? 'hint');
  }

  function changeAiMode(enabled) {
    onMode(enabled);
    setMode(enabled && modelAvailable ? 'free' : 'choice');
    setModelFallback(false);
  }

  async function checkWriting() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch(gradeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stepId: step.id, grade, answer: answer.trim() }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (result.source !== 'model') throw new Error('model unavailable');

      setUsedModel(true);
      if (result.status === 'correct') {
        finish('correct', true);
      } else {
        setAttempts((count) => count + 1);
        showHint(result.status === 'partial' ? 'partial' : (result.hintId || 'hint'), 'model');
      }
    } catch {
      if (controller.signal.aborted) return;
      setModelFallback(true);
      setMode('choice');
      onModelUnavailable();
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const hintText = hint && ({
    anchor: step.anchorHint,
    partial: step.partialHint,
    ...Object.fromEntries(Object.entries(step.errorHints ?? {}).map(([id, item]) => [id, item.hint])),
  }[hint.id] || step.hint);
  const hintAnchor = (hint?.id === 'partial' ? step.partialAnchorSentence : step.errorHints?.[hint?.id]?.anchorSentence)
    ?? step.anchorSentence;
  const checkDisabled = !(isEvidence ? evidence : selected);
  const reviewed = record?.sawExplanation;

  return (
    <>
      <div className="srp-task-heading">
        <h2 id="srp-task-title">{step.title}</h2>
        <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />
      </div>
      {(!record || isRead) && <p className="srp-task-prompt">{step.prompt}</p>}
      {!record && !isRead && !isFluency && !isMemory && <button type="button" className="srp-text-link" onClick={() => onStory()}><Icon name="book" className="h-5 w-5" /> Вернуться к тексту</button>}
      {step.question && step.question !== step.title && !record && <p className="srp-question">{step.question}</p>}

      {record ? (
        <>
          {isFluency && (record.status === 'without-result'
            ? <p className="srp-task-prompt">Пройдено без записи результата.</p>
            : <FluencyResult passes={record.passes} wordCount={record.wordCount} meaningClear={record.meaningClear} />)}
          {(!isRead && !isFluency) && (
            <div className="srp-message" data-tone={reviewed ? 'review' : 'success'} role="status">
              <Icon name={reviewed ? 'book' : 'check'} className="h-5 w-5" />
              <span>{reviewed ? 'Разбор пройден. Можно двигаться дальше.' : step.feedback}</span>
            </div>
          )}
          <div className="srp-actions">
            <Button onClick={onNext}>{nextLabel}<Icon name="arrow" className="h-5 w-5" /></Button>
          </div>
        </>
      ) : isRead ? (
        <>
          <ReadingTip className="srp-desktop-tip">{technique}</ReadingTip>
          <div className="srp-actions">
            <Button onClick={() => { finish('read'); onNext(); }}>{readNextLabel} <Icon name="arrow" className="h-5 w-5" /></Button>
          </div>
        </>
      ) : isFluency ? (
        <FluencyPractice story={story} step={step} grade={grade} narrator={narrator} onWithoutResult={onWithoutResult}
          onFinish={(metrics) => { finish('practice', false, metrics); onNext(); }}
        />
      ) : (
        <>
          {isReason && !reveal && (
            <div className="srp-helper-settings">
              <div role="group" aria-label="Как ответить" className="srp-switch">
                <button type="button" disabled={busy || !modelAvailable} aria-pressed={writing} onClick={() => changeAiMode(true)}>Своими словами</button>
                <button type="button" disabled={busy} aria-pressed={!writing} onClick={() => changeAiMode(false)}>Выбрать ответ</button>
              </div>
              {writing && <span className="srp-ai-label"><Icon name="spark" className="h-4 w-4" /> ИИ-помощник</span>}
              {modelFallback && <p role="status">Помощник сейчас недоступен. Выбери ответ, чтобы продолжить.</p>}
            </div>
          )}

          {!reveal && (writing ? (
            <>
              <label className="srp-input-label" htmlFor="srp-answer">Твой ответ</label>
              <textarea id="srp-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} rows={3} maxLength={250} placeholder={step.answerPlaceholder} disabled={busy} />
              <div className="srp-actions">
                <Button onClick={checkWriting} disabled={!answer.trim() || busy}>{busy ? 'Помощник читает ответ…' : 'Проверить ответ'}</Button>
                {!hint && <Button secondary onClick={() => showHint('hint')} disabled={busy}>Подсказка</Button>}
              </div>
            </>
          ) : (
            <>
              {isEvidence ? (
                <p className="srp-evidence" aria-live="polite">
                  {evidence ? `Выбрано: «${evidence}»` : 'Выбранное предложение появится здесь.'}
                </p>
              ) : (
                <Options options={step.options} selected={selected} onPick={setSelected} />
              )}
              <div className="srp-actions">
                <Button onClick={checkAnswer} disabled={checkDisabled}>Проверить ответ</Button>
                {!mustTryFirst && !hint && <Button secondary onClick={() => showHint('hint')}>Подсказка</Button>}
              </div>
            </>
          ))}
        </>
      )}

      {!record && (reveal || hintText) && (
        <div className="srp-message srp-guidance" ref={guidanceRef} data-tone={attempts && !reveal ? 'error' : 'review'} role="status">
          <Icon name={reveal ? 'book' : 'spark'} className="h-5 w-5" />
          <div>
            <p className="srp-message-title">
              {reveal ? 'Посмотри разбор ответа'
                : attempts ? hint.id === 'partial' ? 'Уточни ответ' : 'Пока неверно. Попробуй ещё раз.'
                : hint.source === 'model' ? 'Подсказка ИИ' : 'Подсказка'}
            </p>
            <p>{reveal ? step.explanation : hintText}</p>
            <div className="srp-hint-actions">
              <AudioButton narrator={narrator} clip={`${step.id}-${reveal ? 'explanation' : hint.id}`} label={reveal ? 'Послушать разбор' : 'Послушать подсказку'} />
              {hintAnchor && !isMemory && (
                <button type="button" className="srp-text-link" onClick={() => { onAnchor(hintAnchor); onStory(true); }}>Найти место в тексте</button>
              )}
            </div>
          </div>
        </div>
      )}
      {!record && reveal && <div className="srp-actions"><Button onClick={() => finish('reviewed')}>Продолжить после разбора <Icon name="arrow" className="h-5 w-5" /></Button></div>}
    </>
  );
}

function allFirstMeasurements(measurements, lessons) {
  // Includes measurements from earlier course versions, ordered by course position, then by time.
  const order = lessons.flatMap(({ steps }) => steps.map(({ id }) => id));
  const position = (id) => (order.includes(id) ? order.indexOf(id) : -1);
  return Object.entries(measurements)
    .filter(([id, item]) => item?.first && (order.includes(id) || !id.startsWith('case-week1-')))
    .sort(([a, first], [b, second]) => ((first.firstUnseen ?? first.first).completedAt ?? 0)
      - ((second.firstUnseen ?? second.first).completedAt ?? 0) || position(a) - position(b))
    .map(([, item]) => item.firstUnseen ?? item.first);
}

function reportStatus(step, record) {
  if (!record) return 'Ещё не пройдено';
  if (record.status === 'without-result') return 'Без записи результата';
  if (step.type === 'read') return 'Прочитано';
  if (step.type === 'fluency') return `${record.passes.map((seconds) => wordsPerMinute(record.wordCount, seconds)).join(' → ')} слов/мин`;
  if (step.type === 'checkpoint') return `${wordsPerMinute(record.wordCount, record.seconds)} слов/мин · ${record.correct}/${step.questions.length}`;
  if (step.type === 'mission') return record.firstTry ? 'Решение найдено самостоятельно' : 'Решение найдено после подсказки';
  if (record.independent !== undefined) return `${record.independent}/${record.total} с первой попытки`;
  if (step.id.startsWith('case-week1-')) return 'Пройдено';
  if (step.type === 'reading-lab') return `${record.correct}/${step.rounds.length} с первой попытки`;
  if (step.type === 'game') return `${record.total} из ${record.total} раундов`;
  if (step.type === 'mask') return record.firstTry ? 'Верный ответ по памяти' : 'Ответ разобран';
  if (step.type === 'endings') return 'Окончания сверены';
  if (record.sawExplanation) return 'После разбора';
  return record.firstTry && !record.usedHint ? 'Самостоятельно' : 'С подсказкой';
}

function Report({ profile, grade, openLesson, streak, lessons }) {
  const { steps, awards, measurements, bonuses } = profile;
  const assessment = pilot.lessons.flatMap(({ steps }) => steps).filter(({ type }) => ['memory', 'order', 'evidence', 'reason', 'mask'].includes(type));
  const completed = assessment.filter(({ id }) => steps[id] && steps[id].status !== 'without-result');
  const independent = completed.filter(({ id }) => steps[id].firstTry && !steps[id].usedHint);
  const firstMeasurements = allFirstMeasurements(measurements, lessons);
  const missions = lessons.flatMap(({ steps }) => steps.filter(({ type, id }) => type === 'mission' && profile.steps[id]));
  const done = lessons.filter(({ id }) => awards[id]).length;
  const latest = [...missions].sort((a, b) => steps[b.id].completedAt - steps[a.id].completedAt)[0];

  return (
    <section className="srp-report" aria-labelledby="srp-report-title" tabIndex={-1}>
      <p className="srp-eyebrow">{grade}-й класс{streak > 0 && ` · Дней подряд — ${streak}`}</p>
      <div className="srp-report-heading">
        <Icon name="book" className="h-7 w-7" />
        <h2 id="srp-report-title">{done === 5 ? 'Итог первой недели' : 'Дневник сыщика'}</h2>
      </div>
      <p>Пройдено дел {done} из {lessons.length}.</p>
      {latest && <div className="srp-mission-source">
        <h3>Родителю после занятия</h3>
        <p>На задании «{latest.title}» ребёнок {steps[latest.id].firstTry ? 'нашёл решение самостоятельно' : 'нашёл решение после подсказки'}.</p>
        {steps[latest.id].helpedRound && <p>Подсказка понадобилась на вопросе «{steps[latest.id].helpedRound}»</p>}
        <p>{latest.home}</p>
        <p>Устный рассказ можно обсудить дома. Курс фиксирует ответы на экране.</p>
      </div>}
      {done === 5 && <ul className="srp-week-skills">{missions.map((mission) => <li key={mission.id}>
        {mission.title} · {steps[mission.id].firstTry ? 'самостоятельно' : 'после подсказки'}
      </li>)}</ul>}
      {completed.length > 0 && <p>Самостоятельно решены {independent.length} из {completed.length} заданий на понимание текста.</p>}
      {firstMeasurements.length === 0 && <p>Темп и ответы появятся здесь после первого замера.</p>}
      <PaceHistory measurements={firstMeasurements} grade={grade} />
      <div className="srp-report-grid">
        {lessons.map((lesson, index) => {
          const award = awards[lesson.id];
          const measured = measurements[lesson.steps.find(({ type }) => type === 'checkpoint')?.id];
          return (
            <section key={lesson.id}>
              <h3>{lesson.title}</h3>
              {award && <>
                <Stars count={award.stars} />
                <p className="srp-report-clue">{lesson.reward.clue}</p>
                {award.badge && <p>Значок «{lesson.reward.badge}»</p>}
                {award.techniqueStar && <p className="srp-technique-star">★ Звезда за технику</p>}
                {measured?.hasRecord && <p>Рекорд на тексте урока — {measured.best} слов/мин.</p>}
                {bonuses[lesson.id] && <p>Бонусная улика «{lesson.bonus.clue}»</p>}
              </>}
              <details>
                <summary>Результаты по шагам</summary>
                <ul>
                  {lesson.steps.map((step) => <li key={step.id}><span>{step.title}</span><strong>{reportStatus(step, steps[step.id])}</strong></li>)}
                </ul>
              </details>
              <Button secondary onClick={() => openLesson(index, Boolean(award), true)}>{award ? 'Повторить дело' : 'Открыть дело'}</Button>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function resumeStep(lesson, steps) {
  const index = lesson.steps.findIndex((step) => !steps[step.id]);
  return index >= 0 ? index : lesson.steps.length - 1;
}

function readingPosition(profile, lessons) {
  const savedLesson = lessons.findIndex(({ id }) => id === profile.cursor?.lessonId);
  if (savedLesson >= 0) {
    const steps = lessons[savedLesson].steps;
    const savedStep = steps.findIndex(({ id }) => id === profile.cursor.stepId);
    if (savedStep >= 0) return { lessonIndex: savedLesson, stepIndex: savedStep };
    return { lessonIndex: savedLesson, stepIndex: resumeStep(lessons[savedLesson], profile.steps) };
  }
  const firstOpen = lessons.findIndex((lesson) => !profile.awards[lesson.id]);
  return firstOpen < 0 ? null : { lessonIndex: firstOpen, stepIndex: resumeStep(lessons[firstOpen], profile.steps) };
}

const russianCount = new Intl.PluralRules('ru-RU');

function programCount(count, one, few, many) {
  return `${count} ${{ one, few, many }[russianCount.select(count)]}`;
}

function availableProgramEntry(lesson, lessonIndex) {
  const activities = lesson.steps.filter(({ type }) => type !== 'read');
  const texts = Number(Boolean(lesson.story)) + lesson.steps.filter(({ story }) => Boolean(story)).length;
  return {
    id: lesson.id,
    title: lesson.title,
    description: lesson.program ?? lesson.goal,
    lessonIndex,
    free: lesson.number <= pilot.lessons.length,
    clue: lesson.reward?.clue,
    stages: lessonStages(lesson),
    outline: lessonOutline(lesson).map(({ label }) => label),
    time: lesson.number <= pilot.lessons.length ? `ориентир ${lesson.minutes} мин` : lesson.minutes,
    counts: [
      programCount(activities.length, 'задание', 'задания', 'заданий'),
      `${programCount(texts, 'текст', 'текста', 'текстов')}${lesson.bonus ? ' + бонус' : ''}`,
    ],
    hasCheckpoint: activities.some(({ type }) => type === 'checkpoint'),
  };
}

function lockedProgramEntry([title, description, points, time = '≈15 мин']) {
  const stages = lockedLessonStages(points);
  return {
    id: title,
    title,
    description,
    stages,
    outline: stages.map(({ highlights }) => highlights[0]),
    time,
    counts: [programCount(stages.length, 'этап', 'этапа', 'этапов')],
    hasCheckpoint: points.some((point) => /замер/iu.test(point)),
  };
}

function ProgramStageLabel({ stage }) {
  return (
    <span className="srp-program-stage-label">
      <span className="srp-stage-icon"><Icon name={stage.icon} className="h-4 w-4" /></span>
      <span>{stage.title}</span>
    </span>
  );
}

function ProgramLesson({ entry, number, award, openLesson }) {
  const available = entry.lessonIndex !== undefined;
  const headingId = `srp-program-lesson-${number}`;

  return (
    <li>
      <article className="srp-program-lesson" aria-labelledby={headingId} data-access={available ? 'free' : 'locked'}>
        <header className="srp-program-lesson-head">
          <span className="srp-program-number" aria-hidden="true">{String(number).padStart(2, '0')}</span>
          <div className="srp-program-lesson-copy">
            <h4 id={headingId}><span className="sr-only">Урок {number}. </span>{entry.title}</h4>
            <p>{entry.description}</p>
          </div>
          <span className="srp-program-access">
            {!available && <span className="srp-program-lock" aria-hidden="true" />}
            {entry.free ? 'Бесплатно' : available ? 'Доступно' : 'В полном курсе'}
          </span>
        </header>
        <ul className="srp-program-chips" aria-label="Время и содержание">
          <li><Icon name="clock" className="h-4 w-4" />{entry.time}</li>
          {entry.counts.map((label) => <li key={label}>{label}</li>)}
          {entry.hasCheckpoint && <li>Замер темпа</li>}
          {entry.clue && <li><Icon name="spark" className="h-4 w-4" />Улика</li>}
        </ul>
        <ol className="srp-program-stages" aria-label="Пять этапов урока">
          {entry.stages.map((stage) => (
            <li key={stage.id} data-stage={stage.id}>
              <ProgramStageLabel stage={stage} />
              <ul className="srp-program-stage-copy">
                {stage.highlights.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </li>
          ))}
        </ol>
        <div className="srp-program-lesson-footer">
          <details className="srp-lesson-outline">
            <summary aria-label={`Все шаги урока «${entry.title}»`}>Все шаги урока <Icon name="chevronDown" className="h-4 w-4" /></summary>
            <ol>{entry.outline.map((label, index) => <li key={index}>{label}</li>)}</ol>
          </details>
          {award && <div className="srp-program-earned">
            <Stars count={award.stars} />
            <span>Улика: {entry.clue}</span>
          </div>}
          {available && (
            <a className="srp-program-open" href={`?lesson=${entry.lessonIndex + 1}#uroki`} aria-label={`Открыть урок «${entry.title}»`} onClick={(event) => openLesson(event, entry.lessonIndex)}>
              Открыть урок <Icon name="arrow" className="h-4 w-4" />
            </a>
          )}
        </div>
      </article>
    </li>
  );
}

function CourseProgram({ openLesson, awards, lessons }) {
  const programWeeks = speedReadingProgram.map((week, index) => ({
    ...week,
    lessons: index === 0 && lessons.length > pilot.lessons.length ? lessons.map(availableProgramEntry) : [
      ...(week.freeLessonIds ?? []).map((id) => {
        const index = lessons.findIndex((lesson) => lesson.id === id);
        return availableProgramEntry(lessons[index], index);
      }),
      ...week.lockedLessons.map(lockedProgramEntry),
    ],
  }));
  const lessonCount = programWeeks.reduce((total, week) => total + week.lessons.length, 0);
  const stageCount = lessonStageDefinitions.length;

  return (
    <section id="programma" className="srp-program" aria-labelledby="srp-program-title">
      <div className="srp-program-heading">
        <div>
          <h2 id="srp-program-title">Программа курса на месяц</h2>
          <p className="srp-program-intro">От чтения целыми фразами до выбора темпа на новом тексте.</p>
        </div>
        <dl className="srp-program-stats">
          <div><dt>Недели</dt><dd>{programWeeks.length}</dd></div>
          <div><dt>Уроки</dt><dd>{lessonCount}</dd></div>
          <div><dt>Бесплатно</dt><dd>{pilot.lessons.length}</dd></div>
        </dl>
      </div>
      <div className="srp-program-format">
        <div className="srp-program-format-copy">
          <h3>{stageCount} этапов в каждом уроке</h3>
        </div>
        <ol className="srp-program-legend" aria-label="Этапы урока по порядку">
          {lessonStageDefinitions.map((stage) => (
            <li key={stage.id} data-stage={stage.id}><ProgramStageLabel stage={stage} /></li>
          ))}
        </ol>
      </div>
      <nav className="srp-week-nav" aria-label="Недели курса">
        {programWeeks.map((week, index) => (
          <a key={week.title} href={`#reading-week-${index + 1}`} aria-label={`Неделя ${index + 1}. ${week.title}`}>Неделя {index + 1}</a>
        ))}
      </nav>
      <div className="srp-weeks">
        {programWeeks.map((week, index) => {
          const weekNumber = index + 1;
          const firstLesson = 1 + programWeeks.slice(0, index).reduce((total, item) => total + item.lessons.length, 0);
          return (
            <section className="srp-week" id={`reading-week-${weekNumber}`} key={week.title} aria-labelledby={`reading-week-title-${weekNumber}`}>
              <div className="srp-week-intro" data-cover={week.cover}>
                {week.cover && (
                  <div className="srp-week-cover">
                    <Image src={`/images/speed-reading-pilot/${week.cover}.webp`} alt="" fill sizes="(max-width: 760px) 100vw, 1100px" />
                  </div>
                )}
                <div className="srp-week-copy">
                  <p className="srp-week-kicker">Неделя {weekNumber} · {programCount(week.lessons.length, 'урок', 'урока', 'уроков')}</p>
                  <h3 id={`reading-week-title-${weekNumber}`}>{week.title}</h3>
                  <p>{week.summary}</p>
                  <p className="srp-week-outcome">{week.outcome}</p>
                </div>
              </div>
              <ol className="srp-week-lessons" start={firstLesson}>
                {week.lessons.map((entry, offset) => (
                  <ProgramLesson key={entry.id} entry={entry} number={firstLesson + offset} award={awards[entry.id]} openLesson={openLesson} />
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </section>
  );
}

const emptyContinuation = [];

function clearReadingEntry() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('lesson') && !url.searchParams.has('grade')) return;
  url.searchParams.delete('lesson');
  url.searchParams.delete('grade');
  window.history.replaceState(window.history.state, '', url);
}

export function SpeedReadingPilot({ continuation = emptyContinuation, preview = false, signedIn = false, entry }) {
  const requestedLesson = typeof entry?.lesson === 'string' && /^[1-5]$/.test(entry.lesson)
    && Number(entry.lesson) <= pilot.lessons.length + continuation.length ? Number(entry.lesson) - 1 : null;
  const requestedGrade = ['1', '2', '3'].includes(entry?.grade) ? Number(entry.grade) : undefined;
  const [progress, setProgress] = useState({ grade: requestedGrade });
  const progressRef = useRef({});
  const [lessonIndex, setLessonIndex] = useState(requestedLesson ?? 0);
  const [stepIndex, setStepIndex] = useState(0);
  const [view, setView] = useState(requestedLesson !== null && !requestedGrade ? 'choose-grade' : 'lesson');
  const [anchor, setAnchor] = useState('');
  const [evidence, setEvidence] = useState('');
  const [modelAvailable, setModelAvailable] = useState(false);
  const gradePickerRef = useRef(null);
  const lessonArea = useRef(null);
  const storyRef = useRef(null);
  const taskRef = useRef(null);
  const lessons = useMemo(() => [...pilot.lessons, ...continuation], [continuation]);
  const grade = progress.grade;
  const profile = readingProfile(progress, grade);
  const lesson = lessons[lessonIndex];
  const step = lesson.steps[stepIndex];
  const isContinuation = lessonIndex >= pilot.lessons.length;
  const narrator = useNarrator(isContinuation ? '/speed-reading-pilot/review/audio' : undefined);
  const nextStep = lesson.steps[stepIndex + 1];
  const stage = lessonStageFor(step.type);
  const record = profile.steps[step.id];
  const isRead = step.type === 'read';
  const isCheckpoint = step.type === 'checkpoint';
  const checkpoint = lesson.steps.find(({ type }) => type === 'checkpoint');
  const checkpointRecord = profile.steps[checkpoint.id];
  const lessonAward = profile.awards[lesson.id];
  const showStory = !isContinuation && ['read', 'evidence', 'reason'].includes(step.type);
  const story = (step.story ?? lesson.story) && storyVariant(step.story ?? lesson.story, grade);
  const lastLesson = lessonIndex === lessons.length - 1;
  const endOfLesson = stepIndex === lesson.steps.length - 1;
  const plan = readingLessonPlans[lessonIndex] ?? lesson;
  const priorMission = lessons.slice(0, lessonIndex).flatMap(({ steps }) => steps.filter(({ type }) => type === 'mission'))
    .reverse().map(({ id }) => profile.steps[id]).find(Boolean);
  const streak = readingStreak(profile.days);
  const startMeasurement = profile.measurements[firstReadingCheckpointId];
  const initialMeasurement = startMeasurement?.firstUnseen ?? startMeasurement?.first;
  const firstMeasurement = initialMeasurement?.reread !== true && initialMeasurement
    ? initialMeasurement : allFirstMeasurements(profile.measurements, lessons).find(({ reread }) => reread !== true);
  const firstPace = firstMeasurement && wordsPerMinute(firstMeasurement.wordCount, firstMeasurement.seconds);
  const maskPace = Math.round((firstPace || readingBenchmarks[grade]) * 1.1);

  useEffect(() => {
    const previous = savedProgress();
    const saved = preview ? restorePreviewProgress(previous, continuation) : previous;
    const activeGrade = requestedGrade ?? saved.grade;
    progressRef.current = saved;
    setProgress(saved);
    if (!activeGrade) return;
    const activeProfile = readingProfile(saved, activeGrade);
    const selectedLesson = requestedLesson === null ? undefined : lessons[requestedLesson];
    const savedStep = selectedLesson?.id === activeProfile.cursor?.lessonId
      ? selectedLesson?.steps.findIndex(({ id }) => id === activeProfile.cursor.stepId) ?? -1 : -1;
    const position = selectedLesson
      ? { lessonIndex: requestedLesson, stepIndex: savedStep >= 0 ? savedStep : resumeStep(selectedLesson, activeProfile.steps) }
      : readingPosition(activeProfile, lessons);
    if (selectedLesson || requestedGrade) {
      const next = position
        ? saveReadingProfile({ ...saved, grade: activeGrade }, activeGrade, {
          ...activeProfile, cursor: { lessonId: lessons[position.lessonIndex].id, stepId: lessons[position.lessonIndex].steps[position.stepIndex].id },
        })
        : { ...saved, grade: activeGrade };
      progressRef.current = next;
      setProgress(next);
      try { localStorage.setItem(pilot.storageKey, JSON.stringify(next)); } catch {}
      clearReadingEntry();
    }
    if (!position) {
      setView('report');
    } else {
      setLessonIndex(position.lessonIndex);
      setStepIndex(position.stepIndex);
      setView('lesson');
    }
  }, [continuation, lessons, preview, requestedGrade, requestedLesson]);

  useEffect(() => {
    if (step.type !== 'reason') return;
    const controller = new AbortController();
    fetch(gradeUrl, { signal: controller.signal })
      .then((response) => response.json())
      .then(({ available }) => setModelAvailable(available === true))
      .catch(() => {});
    return () => controller.abort();
  }, [step.type]);

  function save(update) {
    const next = update(progressRef.current);
    progressRef.current = next;
    setProgress(next);
    try {
      localStorage.setItem(pilot.storageKey, JSON.stringify(next));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }

  function complete(result) {
    save((current) => completeReadingStep(current, grade, lesson, step, result));
  }

  function markCheckpointOpened(textKey) {
    if (profile.openedCheckpoints[textKey]) return;
    save((current) => {
      const profile = readingProfile(current, grade);
      return saveReadingProfile(current, grade, {
        ...profile, openedCheckpoints: { ...profile.openedCheckpoints, [textKey]: true },
      });
    });
  }

  function earnBonus() {
    save((current) => {
      const profile = readingProfile(current, grade);
      return saveReadingProfile(current, grade, { ...profile, bonuses: { ...profile.bonuses, [lesson.id]: true } });
    });
  }

  function focusTask(showReader = false, block = 'nearest') {
    requestAnimationFrame(() => {
      const target = (showReader ? storyRef.current : taskRef.current) ?? lessonArea.current?.querySelector('[tabindex="-1"]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block, behavior: block === 'start' ? 'instant' : 'auto' });
    });
  }

  function resetTask() {
    narrator.stop();
    setAnchor('');
    setEvidence('');
  }

  function rememberPosition(grade, lesson, step, profileUpdate = (profile) => profile) {
    save((current) => {
      const profile = profileUpdate(readingProfile(current, grade));
      return saveReadingProfile({ ...current, grade }, grade, {
        ...profile, cursor: { lessonId: lesson.id, stepId: step.id },
      });
    });
  }

  function chooseGrade(nextGrade) {
    if (nextGrade === grade) return;
    resetTask();
    const nextProfile = readingProfile(progressRef.current, nextGrade);
    const position = view === 'choose-grade'
      ? { lessonIndex, stepIndex: resumeStep(lesson, nextProfile.steps) }
      : readingPosition(nextProfile, lessons);
    if (position) {
      const nextLesson = lessons[position.lessonIndex];
      rememberPosition(nextGrade, nextLesson, nextLesson.steps[position.stepIndex]);
      setLessonIndex(position.lessonIndex);
      setStepIndex(position.stepIndex);
      setView('lesson');
    } else {
      save((current) => ({ ...current, grade: nextGrade }));
      setLessonIndex(0);
      setStepIndex(0);
      setView('report');
    }
    if (view === 'choose-grade' || !grade) {
      clearReadingEntry();
      focusTask(false, 'start');
    }
  }

  function openLesson(index, repeat = false, focus = false) {
    const nextLesson = lessons[index];
    resetTask();
    setLessonIndex(index);
    setView('lesson');
    const savedStep = nextLesson.id === profile.cursor?.lessonId
      ? nextLesson.steps.findIndex(({ id }) => id === profile.cursor.stepId) : -1;
    const nextIndex = repeat ? 0 : savedStep >= 0 ? savedStep : resumeStep(nextLesson, profile.steps);
    setStepIndex(nextIndex);
    if (grade && repeat) {
      rememberPosition(grade, nextLesson, nextLesson.steps[nextIndex], (currentProfile) => {
        const ids = new Set(nextLesson.steps.map(({ id }) => id));
        const retainedSteps = Object.fromEntries(Object.entries(currentProfile.steps).filter(([id]) => !ids.has(id)));
        return { ...currentProfile, steps: retainedSteps };
      });
    } else if (grade) {
      rememberPosition(grade, nextLesson, nextLesson.steps[nextIndex]);
    }
    if (focus) focusTask();
  }

  function openProgramLesson(event, index) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openLesson(index);
    if (grade) {
      focusTask(false, 'start');
      return;
    }
    setView('choose-grade');
    requestAnimationFrame(() => {
      gradePickerRef.current?.querySelector('button')?.focus({ preventScroll: true });
      gradePickerRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }

  function next() {
    resetTask();
    if (endOfLesson) setView('reward');
    else {
      rememberPosition(grade, lesson, nextStep);
      setStepIndex(stepIndex + 1);
    }
    focusTask(!endOfLesson && nextStep?.type === 'read');
  }

  function finishExercise(result) {
    complete(result);
    next();
  }

  function continueWithoutResult() {
    finishExercise({ status: 'without-result' });
  }

  function previous() {
    resetTask();
    rememberPosition(grade, lesson, lesson.steps[stepIndex - 1]);
    setStepIndex(stepIndex - 1);
    focusTask(lesson.steps[stepIndex - 1]?.type === 'read');
  }

  function openReport() {
    resetTask();
    setView('report');
    focusTask();
  }

  function scrollToStory(marked = false) {
    requestAnimationFrame(() => {
      const target = marked ? (storyRef.current?.querySelector('mark') ?? storyRef.current) : storyRef.current;
      target?.scrollIntoView({ block: 'nearest' });
      storyRef.current?.focus({ preventScroll: true });
    });
  }

  const special = ['game', 'mask', 'order', 'endings'].includes(step.type);
  const activeStep = step.anchorByGrade ? { ...step, anchorSentence: step.anchorByGrade[grade - 1] } : step;

  return (
    <main className="srp">
      <div className="srp-wrap">
        <section className="srp-hero" aria-labelledby="srp-course-title">
          <Image className="srp-hero-image" src="/images/speed-reading-pilot/agency.webp" alt="" fill sizes="(max-width: 760px) 100vw, 1160px" priority />
          <div className="srp-hero-copy">
            <p className="srp-kicker">Агентство юных сыщиков · {pilot.audience}</p>
            <h1 id="srp-course-title">{pilot.title}</h1>
            <p>Помоги Ане, Егору и коту Шороху раскрыть дело. Тренируй беглость, ищи улики в тексте и узнай свой темп чтения.</p>
            <div className="srp-actions">
              <a className="srp-primary" href="#uroki">Начать бесплатно <Icon name="arrow" className="h-5 w-5" /></a>
              <a className="srp-hero-link" href="#programma">Программа курса</a>
            </div>
          </div>
        </section>
        <div id="uroki" className="srp-section-title">
          <h2>{continuation.length ? 'Первая неделя' : 'Бесплатные уроки'}</h2>
          {grade && view === 'report' && <button type="button" className="srp-top-link" onClick={() => openLesson(lessonIndex, false, true)}>Вернуться к уроку «{lesson.title}»</button>}
          {grade && view !== 'report' && <button type="button" className="srp-top-link" onClick={openReport}>Дневник и итог для родителей</button>}
        </div>
        <fieldset className="srp-grade" ref={gradePickerRef} aria-describedby="srp-grade-help">
          <legend>{grade ? 'Твой класс' : 'Выбери свой класс'}</legend>
          <form action={preview ? '/speed-reading-pilot/review#reading-task' : '/speed-reading-pilot#reading-task'}>
            {(view === 'choose-grade' || grade) && <input type="hidden" name="lesson" value={lessonIndex + 1} />}
            {[1, 2, 3].map((value) => (
              <button type="submit" name="grade" value={value} aria-pressed={grade === value} key={value} onClick={(event) => {
                event.preventDefault();
                chooseGrade(value);
              }}>{value}-й класс</button>
            ))}
          </form>
          <p id="srp-grade-help" role={view === 'choose-grade' ? 'status' : undefined}>
            {grade ? 'Прогресс хранится отдельно для каждого класса.'
              : `Чтобы открыть урок «${lesson.title}», выбери класс.`}
          </p>
        </fieldset>
        {grade && view !== 'reward' && <div className="srp-lesson-plan">
          <div><strong>{lesson.title}</strong><p>{plan.goal} {plan.pause}</p></div>
          <Button secondary onClick={() => openLesson(lessonIndex, false, true)}>
            {stepIndex ? `Продолжить · ${step.title}` : 'К первому заданию'}
          </Button>
        </div>}
        {grade && (
          <nav className="srp-lessons" aria-label="Уроки курса">
            {lessons.map((item, index) => {
              const award = profile.awards[item.id];
              const current = view !== 'report' && lesson.id === item.id;
              return (
                <button key={item.id} type="button" aria-current={current ? 'step' : undefined} onClick={() => openLesson(index, false, true)}>
                  <span className="srp-lesson-number">{award ? <Icon name="check" className="h-5 w-5" /> : item.number}</span>
                  <span><strong>{item.title}</strong><small>{item.skill}</small></span>
                  {award && <Stars count={award.stars} />}
                </button>
              );
            })}
          </nav>
        )}
        <div id="reading-task" ref={lessonArea}>
          {grade && view === 'report' && <Report profile={profile} grade={grade} openLesson={openLesson} streak={streak} lessons={lessons} />}
          {grade && view === 'reward' && lessonAward && <Reward
            lesson={lesson} award={lessonAward} checkpoint={checkpoint} record={checkpointRecord} streak={streak} lastLesson={lastLesson}
            freeLessonsComplete={pilot.lessons.every(({ id }) => profile.awards[id])}
            weekComplete={lessons.length === 5 && lessons.every(({ id }) => profile.awards[id])}
            bonusContent={isContinuation && <ReviewBonus bonus={{ ...lesson.bonus, id: `case-week1-l${lesson.number}-bonus` }}
              narrator={narrator} earned={Boolean(profile.bonuses[lesson.id])} onEarn={earnBonus} />}
            bonusEarned={Boolean(profile.bonuses[lesson.id])} onBonus={earnBonus}
            onContinue={lastLesson ? openReport : () => openLesson(lessonIndex + 1, false, true)} onReport={openReport}
          />}
          {grade && view === 'lesson' && (
            <div className={isContinuation ? 'srp-workspace srp-continuation' : 'srp-workspace'} data-read={isRead} data-checkpoint={!showStory}>
              {showStory && <Story
                story={story}
                cover={story.cover}
                narrator={narrator}
                storyRef={storyRef}
                anchor={anchor}
                evidence={evidence}
                readingTip={isRead && !record ? lesson.technique : null}
                onPickSentence={step.type === 'evidence' && !record ? (sentence) => {
                  setEvidence(sentence);
                  if (window.matchMedia('(max-width: 760px)').matches) focusTask();
                } : null}
              />}
              <section className="srp-task" aria-labelledby="srp-task-title" ref={taskRef} tabIndex={-1}>
                <p className="srp-playing-lesson">Урок {lesson.number} · {lesson.title}</p>
                <div className="srp-step-meter">
                  <span className="srp-step-nav">
                    <button type="button" className="srp-back" onClick={previous} aria-label="Предыдущий шаг" disabled={stepIndex === 0}>
                      <Icon name="arrow" className="h-5 w-5 rotate-180" />
                    </button>
                    <span className="srp-step-label">
                      Шаг {stepIndex + 1} из {lesson.steps.length}
                      {stage && <><span aria-hidden="true"> · </span><span className="srp-step-stage" data-stage={stage.id}>{stage.title}</span></>}
                    </span>
                  </span>
                  <div className="srp-step-track" aria-hidden="true">
                    {lesson.steps.map(({ id, type }, index) => (
                      <i key={id} data-stage={lessonStageFor(type)?.id} data-done={Boolean(profile.steps[id])} data-current={stepIndex === index} />
                    ))}
                  </div>
                </div>
                <div className="srp-step-content" key={`${grade}-${step.id}`}>
                  {isCheckpoint ? <ReadingCheckpoint step={step} record={record} grade={grade}
                    opened={{ [step.id]: Boolean(profile.measurements[step.id]), ...profile.openedCheckpoints }}
                    narrator={narrator} onOpen={markCheckpointOpened} onComplete={complete} onNext={next}
                    nextLabel={endOfLesson ? 'Получить улику' : 'К развязке'} />
                    : step.type === 'mission' ? <ReadingMission mission={step} grade={grade} priorMission={priorMission} record={record}
                      narrator={narrator} onFinish={finishExercise} onNext={next} />
                    : isContinuation ? <ReviewStep step={step} grade={grade} narrator={narrator} record={record} onAdvance={(result) =>
                      finishExercise(result ?? { status: 'without-result' })} />
                    : step.type === 'reading-lab' ? <ReadingLab step={step} record={record} narrator={narrator} onFinish={finishExercise} onNext={next} onWithoutResult={continueWithoutResult} />
                    : special ? <>
                      <div className="srp-task-heading">
                        <h2 id="srp-task-title">{step.title}</h2>
                        {!record && <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />}
                      </div>
                      {record && step.game !== 'schulte' ? <>
                        <p className="srp-task-prompt" role="status">{record.status === 'without-result' ? 'Пройдено без записи результата.' : record.sawExplanation ? 'Разбор пройден.' : 'Готово!'}</p>
                        <div className="srp-actions"><Button onClick={next}>Дальше <Icon name="arrow" className="h-5 w-5" /></Button></div>
                      </> : <>
                        {!record && step.game === 'schulte' && <p className="srp-warmup-context">Это разминка урока «{lesson.title}». После двух раундов начнётся рассказ.</p>}
                        {!record && step.wordItems && <p className="srp-warmup-context">Вспомни слова из рассказа про зонт. Сейчас потренируемся узнавать их целиком, а потом перечитаем отрывок вслух.</p>}
                        {!record && <p className="srp-task-prompt">{step.prompt}</p>}
                        {step.type === 'game' && <CourseGame game={step.game} grade={grade} wordItems={step.wordItems} record={record} nextStory={lesson.story.title} nextStep={nextStep} onFinish={finishExercise} onWithoutResult={continueWithoutResult} onContinue={next} />}
                        {step.type === 'mask' && <MovingMask step={step} pace={maskPace} narrator={narrator} onFinish={finishExercise} onWithoutResult={continueWithoutResult} />}
                        {step.type === 'endings' && <HiddenEndings parts={step.parts} onFinish={finishExercise} onWithoutResult={continueWithoutResult} />}
                        {step.type === 'order' && <EventOrder step={step} onFinish={finishExercise} onWithoutResult={continueWithoutResult} />}
                      </>}
                    </> : <Activity
                      step={activeStep} story={story} grade={grade} record={record} technique={lesson.technique} evidence={evidence}
                      clearEvidence={() => setEvidence('')} onComplete={complete} onNext={next} onWithoutResult={continueWithoutResult} onAnchor={setAnchor} onStory={scrollToStory}
                      nextLabel="Дальше" readNextLabel={nextStep?.wordItems ? 'К словам из рассказа' : 'К заданиям'} narrator={narrator} aiMode={progress.aiMode !== false} modelAvailable={modelAvailable}
                      onMode={(aiMode) => save((current) => ({ ...current, aiMode }))} onModelUnavailable={() => setModelAvailable(false)}
                    />}
                  {narrator.unavailable && <p className="srp-audio-notice" role="status">Не получилось включить звук. Весь текст есть на экране.</p>}
                </div>
              </section>
            </div>
          )}
        </div>
        {!continuation.length && <div className="srp-lesson-plan">
          <p>Уроки 4–5 открываются с действующим доступом к курсу скорочтения.</p>
          {!signedIn && <Link className="srp-secondary" href="/login?callbackUrl=%2Fspeed-reading-pilot%23uroki">Войти в аккаунт</Link>}
        </div>}
        <CourseProgram openLesson={openProgramLesson} awards={profile.awards} lessons={lessons} />
      </div>
    </main>
  );
}
