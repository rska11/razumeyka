'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/Icon.jsx';
import { firstReadingCheckpointId, speedReadingPilot as pilot, speedReadingProgram } from '@/data/speed-reading-pilot.js';
import { storyVariant } from '@/data/speed-reading-stories.js';
import { countReadingWords, readingBenchmarks, readingSeconds, readingStreak, validReadingTime, wordsPerMinute } from '@/data/speed-reading-metrics.js';
import { completeReadingStep, readingProfile, saveReadingProfile } from '@/data/speed-reading-progress.js';
import { AudioButton, Button, Options } from './ReadingControls.jsx';
import { CourseGame, EventOrder, HiddenEndings, MovingMask } from './ReadingExercises.jsx';
import { FluencyResult, PaceHistory, PaceResult, Reward, Stars } from './ReadingResults.jsx';

const gradeUrl = '/api/speed-reading-pilot/grade';
const audioRoot = '/audio/speed-reading-pilot';
const earlyFinish = 'Кажется, ты нажал раньше времени. Давай прочитаем ещё раз в удобном темпе.';
const fastConfirm = 'Взрослый рядом: ребёнок правда прочитал так быстро';

function migrateLegacy(saved) {
  // Step IDs changed in v3: keep old measurements as history, but drop awards
  // for lessons that now contain steps the child has not completed yet.
  const byGrade = Object.fromEntries(Object.entries(saved?.byGrade ?? {}).map(([grade, profile]) => {
    const awards = Object.fromEntries(Object.entries(profile?.awards ?? {}).filter(([lessonId]) => {
      const lesson = pilot.lessons.find(({ id }) => id === lessonId);
      return lesson?.steps.every(({ id }) => profile.steps?.[id]);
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

function useNarrator() {
  const player = useRef(null);
  const [playing, setPlaying] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => () => player.current?.pause(), []);

  function stop() {
    player.current?.pause();
    player.current = null;
    setPlaying('');
    setUnavailable(false);
  }

  function play(clip) {
    const active = playing === clip;
    stop();
    if (active) return;

    const audio = new Audio(`${audioRoot}/${clip}.mp3?v=3`);
    player.current = audio;
    setPlaying(clip);
    audio.onended = () => {
      if (player.current === audio) stop();
    };
    audio.play().catch(() => {
      if (player.current !== audio) return;
      stop();
      setUnavailable(true);
    });
  }

  return { play, stop, playing, unavailable };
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

function FluencyPractice({ story, step, grade, narrator, onComplete }) {
  const [started, setStarted] = useState(null);
  const [passes, setPasses] = useState([]);
  const [tooSoon, setTooSoon] = useState(0);
  const [fastPass, setFastPass] = useState(null);
  const [confirmedFast, setConfirmedFast] = useState(false);
  const finished = passes.length === step.passCount;
  const paragraph = story.paragraphs[step.paragraphIndex];
  const wordCount = countReadingWords([paragraph]);

  function recordPass() {
    if (started === null) {
      setFastPass(null);
      narrator.stop();
      setStarted(performance.now());
      return;
    }

    const seconds = readingSeconds(started);
    setStarted(null);
    if (!validReadingTime(wordCount, seconds, grade, confirmedFast)) {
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
      {tooSoon > 0 && started === null && <p className="srp-check-tip" role="status">{earlyFinish}</p>}
      {tooSoon > 1 && fastPass !== null && started === null && !finished &&
        <div className="srp-actions"><Button secondary onClick={confirmFast}>{fastConfirm}</Button></div>}
      {started === null && passes.length === 1 &&
        <AudioButton narrator={narrator} clip={`${story.id}-p${step.paragraphIndex + 1}`} label="Послушать пример Марины" />}
      {finished ? (
        <>
          <FluencyResult passes={passes} wordCount={wordCount} />
          <div className="srp-actions"><Button onClick={() => onComplete({ passes, wordCount, confirmedFast })}>Сохранить тренировку</Button></div>
        </>
      ) : (
        <div className="srp-actions">
          <Button onClick={recordPass}>
            {started !== null ? 'Я закончил чтение' : ['Начать первое чтение', 'Начать второе чтение', 'Начать третье чтение'][passes.length]}
          </Button>
          {started !== null && <Button secondary onClick={() => setStarted(null)}>Сбросить таймер</Button>}
        </div>
      )}
    </div>
  );
}

function ReadingLab({ step, record, narrator, onComplete, onNext }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [firstTry, setFirstTry] = useState(0);
  const round = step.rounds[index];
  const solved = feedback === 'correct' || feedback === 'review';

  function toggle(option) {
    setPicked((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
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
    if (index + 1 === step.rounds.length) {
      onComplete({ status: 'lab', correct: firstTry });
      return;
    }
    setIndex(index + 1);
    setPicked([]);
    setAttempts(0);
    setFeedback(null);
  }

  function pickButton(option, label, accessibleName) {
    return (
      <button
        type="button"
        key={option}
        className="srp-lab-pick"
        aria-label={accessibleName}
        aria-pressed={picked.includes(option)}
        disabled={solved}
        onClick={() => toggle(option)}
      >{label}</button>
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
          <p className="srp-task-prompt" role="status">Самостоятельно с первой попытки: {record.correct} из {step.rounds.length}.</p>
          <div className="srp-actions"><Button onClick={onNext}>Дальше <Icon name="arrow" className="h-5 w-5" /></Button></div>
        </>
      ) : (
        <>
          <p className="srp-task-prompt">{step.prompt}</p>
          <p className="srp-question">{index + 1} из {step.rounds.length}. {round.title}</p>
          <div className={`srp-lab-parts${step.pauses ? ' srp-lab-phrase' : ''}`}>
            {round.parts.map((part, option) => step.pauses ? (
              <span key={part}>
                {part}{option < round.parts.length - 1 && pickButton(option, '|', `Пауза после «${part}»`)}
              </span>
            ) : pickButton(option, part))}
          </div>
          {feedback && (
            <p role="status" className="srp-lab-feedback">
              {feedback === 'correct' ? (step.pauses ? 'Подходящие паузы отмечены. Теперь прочитай всё предложение.' : 'Верно!') : round.hint}
            </p>
          )}
          <div className="srp-actions">
            {solved
              ? <Button onClick={nextRound}>{index + 1 === step.rounds.length ? 'Завершить практикум' : 'Следующий раунд'}</Button>
              : <Button onClick={check} disabled={!picked.length}>Проверить выбор</Button>}
          </div>
        </>
      )}
    </>
  );
}

function ReadingCheckpoint({ step, record, story, grade, repeated, narrator, onComplete, onNext }) {
  const [started, setStarted] = useState(null);
  const [seconds, setSeconds] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [selected, setSelected] = useState('');
  const [tooSoon, setTooSoon] = useState(0);
  const [fastTime, setFastTime] = useState(null);
  const [confirmedFast, setConfirmedFast] = useState(false);
  const questionRef = useRef(null);
  const timedTextRef = useRef(null);
  const question = step.questions[answers.length];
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
    if (next.length === step.questions.length) {
      const correct = step.questions.filter((item, index) => item.correct === next[index]).length;
      onComplete({ status: 'checkpoint', seconds, correct, answers: next, wordCount, reread: tooSoon > 0 || confirmedFast, confirmedFast });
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
        {started === null && !record && !repeated && <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />}
      </div>
      {!record && seconds === null && <div className="srp-cover srp-check-cover" data-cover={story.cover}>
        <Image alt={story.alt ?? ''} src={`/images/speed-reading-pilot/${story.cover}.webp`} fill sizes="(max-width: 760px) 100vw, 750px" loading="eager" />
      </div>}
      {record ? (
        <>
          <PaceResult record={record} total={step.questions.length} />
          {record.personalBest && <p className="srp-record" role="status">Личный рекорд на этом тексте!</p>}
          <details className="srp-check-review">
            <summary>Посмотреть разбор</summary>
            <ol>{step.questions.map(({ text, note, correct }, index) =>
              <li key={text}><strong>{text}</strong><p>{record.answers?.[index] === correct ? 'Верно. ' : ''}{note}</p></li>)}</ol>
            {story.cover && <div className="srp-cover srp-review-cover">
              <Image alt={story.alt ?? ''} src={`/images/speed-reading-pilot/${story.cover}.webp`} fill sizes="(max-width: 760px) 100vw, 750px" />
            </div>}
            <div className="srp-fluency-text srp-check-text">
              <h3>{story.title}</h3>
              {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </details>
          <div className="srp-actions"><Button onClick={onNext}>Получить улику <Icon name="arrow" className="h-5 w-5" /></Button></div>
        </>
      ) : seconds !== null && question ? (
        <>
          <p className="srp-task-prompt">По памяти · вопрос {answers.length + 1} из {step.questions.length}</p>
          <p className="srp-question" tabIndex={-1} ref={questionRef}>{question.text}</p>
          <Options options={question.options.map((text, index) => ({ text, id: String(index) }))} selected={selected} onPick={setSelected} />
          <div className="srp-actions"><Button disabled={selected === ''} onClick={confirmAnswer}>{answers.length + 1 === step.questions.length ? 'Показать результат' : 'Следующий вопрос'}</Button></div>
        </>
      ) : started !== null ? (
        <>
          <div className="srp-fluency-text srp-check-text">
            <h3 tabIndex={-1} ref={timedTextRef}>{story.title}</h3>
            {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <div className="srp-actions">
            <Button onClick={finishReading}>Я дочитал · к вопросам</Button>
            <Button secondary onClick={() => setStarted(null)}>Сбросить таймер</Button>
          </div>
        </>
      ) : (
        <>
          <p className="srp-task-prompt">{repeated ? 'Прочитай знакомый текст вслух. После чтения ещё раз ответь на три вопроса по памяти.' : step.prompt}</p>
          <p className="srp-check-tip"><Icon name="clock" className="h-5 w-5" /> Таймер запустится, как только откроется текст.</p>
          {tooSoon > 0 && <p className="srp-check-tip" role="status">{earlyFinish}</p>}
          <div className="srp-actions">
            <Button onClick={() => { setFastTime(null); narrator.stop(); setStarted(performance.now()); }}>{tooSoon || repeated ? 'Повторить замер' : 'Открыть новый текст'}</Button>
            {tooSoon > 1 && fastTime !== null && <Button secondary onClick={confirmFast}>{fastConfirm}</Button>}
          </div>
        </>
      )}
    </>
  );
}

function Activity({
  step, record, technique, grade, evidence, clearEvidence, onComplete, onNext, onAnchor, onStory,
  nextLabel, narrator, aiMode, modelAvailable, onMode, onModelUnavailable, story,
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

  useEffect(() => () => request.current?.abort(), []);

  const isRead = step.type === 'read';
  const isReason = step.type === 'reason';
  const isFluency = step.type === 'fluency';
  const isMemory = step.type === 'memory';
  const isEvidence = step.type === 'evidence';
  const mustTryFirst = isMemory && attempts === 0;
  const reveal = attempts >= 2;
  const writing = isReason && mode === 'free' && aiMode && modelAvailable;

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
          {isFluency && <FluencyResult passes={record.passes} wordCount={record.wordCount} />}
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
            <Button onClick={() => { finish('read'); onNext(); }}>К заданиям <Icon name="arrow" className="h-5 w-5" /></Button>
          </div>
        </>
      ) : isFluency ? (
        <FluencyPractice story={story} step={step} grade={grade} narrator={narrator} onComplete={(metrics) => finish('practice', false, metrics)} />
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
        <div className="srp-message srp-guidance" data-tone="review" role="status">
          <Icon name={reveal ? 'book' : 'spark'} className="h-5 w-5" />
          <div>
            <p className="srp-message-title">{reveal ? 'Разберём вместе' : hint.source === 'model' ? 'Подсказка ИИ' : 'Подсказка'}</p>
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

function allFirstMeasurements(measurements) {
  // Includes measurements from earlier course versions, ordered by course position, then by time.
  const order = pilot.lessons.flatMap(({ steps }) => steps.map(({ id }) => id));
  const position = (id) => (order.includes(id) ? order.indexOf(id) : -1);
  return Object.entries(measurements)
    .filter(([, item]) => item?.first)
    .sort(([a, first], [b, second]) => (first.first.completedAt ?? 0) - (second.first.completedAt ?? 0) || position(a) - position(b))
    .map(([, item]) => item.first);
}

function reportStatus(step, record) {
  if (!record) return 'Ещё не пройдено';
  if (step.type === 'read') return 'Прочитано';
  if (step.type === 'fluency') return `${record.passes.map((seconds) => wordsPerMinute(record.wordCount, seconds)).join(' → ')} слов/мин`;
  if (step.type === 'checkpoint') return `${wordsPerMinute(record.wordCount, record.seconds)} слов/мин · ${record.correct}/${step.questions.length}`;
  if (step.type === 'reading-lab') return `${record.correct}/${step.rounds.length} с первой попытки`;
  if (step.type === 'game') return `${record.total} из ${record.total} раундов`;
  if (step.type === 'mask') return record.firstTry ? 'Верный ответ по памяти' : 'Ответ разобран';
  if (step.type === 'endings') return 'Окончания сверены';
  if (record.sawExplanation) return 'После разбора';
  return record.firstTry && !record.usedHint ? 'Самостоятельно' : 'С подсказкой';
}

function Report({ profile, grade, openLesson, streak }) {
  const { steps, awards, measurements, bonuses } = profile;
  const assessment = pilot.lessons.flatMap(({ steps }) => steps).filter(({ type }) => ['memory', 'order', 'evidence', 'reason', 'mask'].includes(type));
  const completed = assessment.filter(({ id }) => steps[id]);
  const independent = completed.filter(({ id }) => steps[id].firstTry && !steps[id].usedHint);
  const firstMeasurements = allFirstMeasurements(measurements);

  return (
    <section className="srp-report" aria-labelledby="srp-report-title" tabIndex={-1}>
      <p className="srp-eyebrow">{grade}-й класс{streak > 0 && ` · Дней подряд — ${streak}`}</p>
      <div className="srp-report-heading">
        <Icon name="book" className="h-7 w-7" />
        <h2 id="srp-report-title">Дневник сыщика</h2>
      </div>
      {completed.length > 0 && <p>Самостоятельно решены {independent.length} из {completed.length} заданий на понимание текста.</p>}
      {firstMeasurements.length === 0 && <p>Темп и ответы появятся здесь после первого замера.</p>}
      <PaceHistory measurements={firstMeasurements} grade={grade} />
      <div className="srp-report-grid">
        {pilot.lessons.map((lesson, index) => {
          const award = awards[lesson.id];
          const measured = measurements[lesson.steps.at(-1).id];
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

function CourseProgram({ openLesson }) {
  const lessonCount = speedReadingProgram.reduce((total, week) =>
    total + (week.freeLessonIds?.length ?? 0) + week.lockedLessons.length, 0);

  return (
    <section id="programma" className="srp-program" aria-labelledby="srp-program-title">
      <div className="srp-program-heading">
        <div>
          <h2 id="srp-program-title">Программа курса на месяц</h2>
          <p className="srp-program-intro">От чтения целыми фразами до самостоятельного выбора темпа на новом тексте.</p>
        </div>
        <dl className="srp-program-stats">
          <div><dt>Недели</dt><dd>{speedReadingProgram.length}</dd></div>
          <div><dt>Уроки</dt><dd>{lessonCount}</dd></div>
          <div><dt>Бесплатно</dt><dd>{pilot.lessons.length}</dd></div>
        </dl>
      </div>
      <div className="srp-program-overview">
        <section>
          <h3>Как проходит занятие</h3>
          <p>Разминка, новый эпизод истории, упражнение на технику, задания на понимание и замер на незнакомом тексте.</p>
        </section>
        <section>
          <h3>Как измеряем прогресс</h3>
          <p>Первый замер есть в бесплатном уроке. Дневник хранит темп чтения, ответы на понимание и найденные улики.</p>
        </section>
      </div>
      <nav className="srp-week-nav" aria-label="Недели курса">
        {speedReadingProgram.map((week, index) => (
          <a key={week.title} href={`#reading-week-${index + 1}`}>Неделя {index + 1}</a>
        ))}
      </nav>
      <div className="srp-weeks">
        {speedReadingProgram.map((week, index) => {
          const free = (week.freeLessonIds ?? []).map((id) => {
            const lessonIndex = pilot.lessons.findIndex((lesson) => lesson.id === id);
            const lesson = pilot.lessons[lessonIndex];
            return { title: lesson.title, description: lesson.program, steps: lesson.steps.map(({ title }) => title), lessonIndex };
          });
          const lessons = [...free, ...week.lockedLessons.map(([title, description, steps]) => ({ title, description, steps }))];
          const previousLessons = speedReadingProgram.slice(0, index).reduce((total, item) =>
            total + (item.freeLessonIds?.length ?? 0) + item.lockedLessons.length, 0);
          return (
            <section className="srp-week" id={`reading-week-${index + 1}`} key={week.title} aria-labelledby={`reading-week-title-${index + 1}`}>
              <div className="srp-week-intro">
                {week.cover && (
                  <div className="srp-week-cover">
                    <Image src={`/images/speed-reading-pilot/${week.cover}.webp`} alt="" fill sizes="(max-width: 760px) 100vw, 350px" />
                  </div>
                )}
                <div className="srp-week-copy">
                  <p className="srp-week-kicker">Неделя {index + 1} · {lessons.length} уроков</p>
                  <h3 id={`reading-week-title-${index + 1}`}>{week.title}</h3>
                  <p>{week.summary}</p>
                  <p className="srp-week-outcome">{week.outcome}</p>
                </div>
              </div>
              <ol className="srp-week-lessons" start={previousLessons + 1}>
                {lessons.map(({ title, description, steps, lessonIndex }, lessonOffset) => {
                  const isFree = lessonIndex !== undefined;
                  return (
                    <li key={title} className={isFree ? 'srp-program-lesson' : 'srp-program-lesson srp-program-locked'}>
                      <span className="srp-program-number" aria-hidden="true">{String(previousLessons + lessonOffset + 1).padStart(2, '0')}</span>
                      <div className="srp-program-lesson-body">
                        <div className="srp-program-lesson-head">
                          <h4>{title}</h4>
                          <span className={isFree ? 'srp-program-free' : 'srp-program-access'}>
                            {isFree ? 'Бесплатно' : <><span aria-hidden="true">🔒 </span>В полном курсе</>}
                          </span>
                        </div>
                        <p>{description}</p>
                        <details className="srp-lesson-outline">
                          <summary>Что внутри · {steps.length} {steps.length >= 5 ? 'шагов' : 'шага'}</summary>
                          <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
                        </details>
                        {isFree && <a href="#uroki" onClick={() => openLesson(lessonIndex)}>Открыть урок <Icon name="arrow" className="h-4 w-4" /></a>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
      <p className="srp-program-intro">Сейчас уже можно пройти три бесплатных урока. Остальные занятия готовятся.</p>
    </section>
  );
}

export function SpeedReadingPilot() {
  const [progress, setProgress] = useState({});
  const progressRef = useRef({});
  const [lessonIndex, setLessonIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [view, setView] = useState('lesson');
  const [anchor, setAnchor] = useState('');
  const [evidence, setEvidence] = useState('');
  const [modelAvailable, setModelAvailable] = useState(false);
  const lessonArea = useRef(null);
  const storyRef = useRef(null);
  const taskRef = useRef(null);
  const narrator = useNarrator();
  const grade = progress.grade;
  const profile = readingProfile(progress, grade);
  const lesson = pilot.lessons[lessonIndex];
  const step = lesson.steps[stepIndex];
  const record = profile.steps[step.id];
  const isRead = step.type === 'read';
  const isCheckpoint = step.type === 'checkpoint';
  const showStory = ['read', 'evidence', 'reason'].includes(step.type);
  const story = storyVariant(step.story ?? lesson.story, grade);
  const lastLesson = lessonIndex === pilot.lessons.length - 1;
  const streak = readingStreak(profile.days);
  const firstMeasurement = profile.measurements[firstReadingCheckpointId]?.first ?? allFirstMeasurements(profile.measurements)[0];
  const firstPace = firstMeasurement && wordsPerMinute(firstMeasurement.wordCount, firstMeasurement.seconds);
  const maskPace = Math.round((firstPace || readingBenchmarks[grade]) * 1.1);

  useEffect(() => {
    const saved = savedProgress();
    progressRef.current = saved;
    setProgress(saved);
    if (!saved.grade) return;
    const { steps } = readingProfile(saved, saved.grade);
    const resume = pilot.lessons.findIndex((item) => item.steps.some(({ id }) => !steps[id]));
    if (resume === -1) {
      setView('report');
    } else {
      setLessonIndex(resume);
      setStepIndex(resumeStep(pilot.lessons[resume], steps));
    }
  }, []);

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

  function earnBonus() {
    save((current) => {
      const profile = readingProfile(current, grade);
      return saveReadingProfile(current, grade, { ...profile, bonuses: { ...profile.bonuses, [lesson.id]: true } });
    });
  }

  function focusTask(showReader = false) {
    requestAnimationFrame(() => {
      const target = (showReader ? storyRef.current : taskRef.current) ?? lessonArea.current?.querySelector('[tabindex="-1"]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    });
  }

  function resetTask() {
    narrator.stop();
    setAnchor('');
    setEvidence('');
  }

  function chooseGrade(nextGrade) {
    if (nextGrade === grade) return;
    resetTask();
    save((current) => ({ ...current, grade: nextGrade }));
    const { steps } = readingProfile(progressRef.current, nextGrade);
    const firstOpen = pilot.lessons.findIndex((item) => item.steps.some(({ id }) => !steps[id]));
    const nextIndex = grade ? Math.max(firstOpen, 0) : lessonIndex;
    setLessonIndex(nextIndex);
    setStepIndex(resumeStep(pilot.lessons[nextIndex], steps));
    setView(firstOpen < 0 ? 'report' : 'lesson');
  }

  function openLesson(index, repeat = false, focus = false) {
    const nextLesson = pilot.lessons[index];
    resetTask();
    setLessonIndex(index);
    setView('lesson');
    if (repeat && grade) {
      save((current) => {
        const currentProfile = readingProfile(current, grade);
        const ids = new Set(nextLesson.steps.map(({ id }) => id));
        const retainedSteps = Object.fromEntries(Object.entries(currentProfile.steps).filter(([id]) => !ids.has(id)));
        return saveReadingProfile(current, grade, { ...currentProfile, steps: retainedSteps });
      });
      setStepIndex(0);
    } else {
      setStepIndex(resumeStep(nextLesson, profile.steps));
    }
    if (focus) focusTask();
  }

  function next() {
    resetTask();
    if (isCheckpoint) setView('reward');
    else setStepIndex(stepIndex + 1);
    focusTask(!isCheckpoint && lesson.steps[stepIndex + 1]?.type === 'read');
  }

  function previous() {
    resetTask();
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
          <h2>Бесплатные уроки</h2>
          {grade && view === 'report' && <button type="button" className="srp-top-link" onClick={() => openLesson(lessonIndex, false, true)}>Вернуться к урокам</button>}
          {grade && view !== 'report' && <button type="button" className="srp-top-link" onClick={openReport}>Дневник и итог для родителей</button>}
        </div>
        <fieldset className="srp-grade">
          <legend>{grade ? 'Твой класс' : 'Выбери свой класс'}</legend>
          <div>
            {[1, 2, 3].map((value) => (
              <button type="button" aria-pressed={grade === value} key={value} onClick={() => chooseGrade(value)}>{value}-й класс</button>
            ))}
          </div>
          <p>{grade ? 'Прогресс хранится отдельно для каждого класса.' : 'Длина текстов и разминка подстроятся под твой класс.'}</p>
        </fieldset>
        {grade && (
          <nav className="srp-lessons" aria-label="Уроки курса">
            {pilot.lessons.map((item, index) => {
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
        <div ref={lessonArea}>
          {grade && view === 'report' && <Report profile={profile} grade={grade} openLesson={openLesson} streak={streak} />}
          {grade && view === 'reward' && <Reward
            lesson={lesson} award={profile.awards[lesson.id]} checkpoint={step} record={record} streak={streak} lastLesson={lastLesson}
            bonusEarned={Boolean(profile.bonuses[lesson.id])} onBonus={earnBonus}
            onContinue={lastLesson ? openReport : () => openLesson(lessonIndex + 1, false, true)} onReport={openReport}
          />}
          {grade && view === 'lesson' && (
            <div className="srp-workspace" data-read={isRead} data-checkpoint={!showStory}>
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
                <div className="srp-step-meter">
                  <span className="srp-step-nav">
                    <button type="button" className="srp-back" onClick={previous} aria-label="Предыдущий шаг" disabled={stepIndex === 0}>
                      <Icon name="arrow" className="h-5 w-5 rotate-180" />
                    </button>
                    Шаг {stepIndex + 1} из {lesson.steps.length}
                  </span>
                  <div aria-hidden="true">{lesson.steps.map(({ id }, index) => <i key={id} data-done={Boolean(profile.steps[id])} data-current={stepIndex === index} />)}</div>
                </div>
                <div className="srp-step-content" key={`${grade}-${step.id}`}>
                  {isCheckpoint ? <ReadingCheckpoint step={step} record={record} story={story} grade={grade} repeated={Boolean(profile.measurements[step.id])} narrator={narrator} onComplete={complete} onNext={next} />
                    : step.type === 'reading-lab' ? <ReadingLab step={step} record={record} narrator={narrator} onComplete={complete} onNext={next} />
                    : special ? <>
                      <div className="srp-task-heading">
                        <h2 id="srp-task-title">{step.title}</h2>
                        {!record && <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />}
                      </div>
                      {record ? <>
                        <p className="srp-task-prompt" role="status">{record.sawExplanation ? 'Разбор пройден.' : 'Готово!'}</p>
                        <div className="srp-actions"><Button onClick={next}>Дальше <Icon name="arrow" className="h-5 w-5" /></Button></div>
                      </> : <>
                        <p className="srp-task-prompt">{step.prompt}</p>
                        {step.type === 'game' && <CourseGame game={step.game} grade={grade} wordItems={step.wordItems} onComplete={complete} />}
                        {step.type === 'mask' && <MovingMask step={step} pace={maskPace} narrator={narrator} onComplete={complete} />}
                        {step.type === 'endings' && <HiddenEndings parts={step.parts} onComplete={complete} />}
                        {step.type === 'order' && <EventOrder step={step} onComplete={complete} />}
                      </>}
                    </> : <Activity
                      step={activeStep} story={story} grade={grade} record={record} technique={lesson.technique} evidence={evidence}
                      clearEvidence={() => setEvidence('')} onComplete={complete} onNext={next} onAnchor={setAnchor} onStory={scrollToStory}
                      nextLabel="Дальше" narrator={narrator} aiMode={progress.aiMode !== false} modelAvailable={modelAvailable}
                      onMode={(aiMode) => save((current) => ({ ...current, aiMode }))} onModelUnavailable={() => setModelAvailable(false)}
                    />}
                  {narrator.unavailable && <p className="srp-audio-notice" role="status">Не получилось включить звук. Весь текст есть на экране.</p>}
                </div>
              </section>
            </div>
          )}
        </div>
        <CourseProgram openLesson={openLesson} />
      </div>
    </main>
  );
}
