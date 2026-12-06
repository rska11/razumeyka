'use client';

import { useEffect, useRef, useState } from 'react';
import { FieldOfVision } from '@/components/games/FieldOfVision.jsx';
import { SchulteTable } from '@/components/games/SchulteTable.jsx';
import { WordPyramid } from '@/components/games/WordPyramid.jsx';
import { countReadingWords, readingSeconds } from '@/data/speed-reading-metrics.js';
import { AudioButton, Button, ContinueExercise, Options, ReadingTimer, ReadingTimerActions } from './ReadingControls.jsx';

export function CourseGame({ game, grade, wordItems, record, nextStory, nextStep, onFinish, onWithoutResult, onContinue }) {
  const [results, setResults] = useState([]);
  const isSchulte = game === 'schulte';
  const target = isSchulte ? 2 : grade === 3 ? 5 : 3;
  const done = results.length >= target;
  const seconds = record?.roundSeconds ?? results.map((result) => result.seconds);
  const gain = isSchulte && seconds.length === 2 ? Number((seconds[0] - seconds[1]).toFixed(1)) : 0;
  const continueRef = useRef(null);

  useEffect(() => {
    if (!done || record) return;
    continueRef.current?.focus({ preventScroll: true });
    continueRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [done, record]);

  function onRound(correct, seconds) {
    setResults((current) => current.length < target ? [...current, { correct, seconds }] : current);
  }

  if (isSchulte && (done || record)) {
    return (
      <section className="srp-warmup-result" aria-labelledby="srp-warmup-complete">
        <h3 id="srp-warmup-complete">Разминка пройдена</h3>
        {seconds.length === 2 && <p>{gain > 0
          ? `Во втором раунде ты справился на ${gain.toLocaleString('ru-RU')} с быстрее!`
          : `Первый раунд — ${seconds[0].toLocaleString('ru-RU')} с, второй — ${seconds[1].toLocaleString('ru-RU')} с.`}</p>}
        <p>Дальше читаем рассказ «{nextStory}».</p>
        <ContinueExercise label="Перейти к рассказу" buttonRef={continueRef}
          onContinue={record ? onContinue : () => onFinish({ status: 'game', correct: target, total: target, roundSeconds: seconds, improved: gain > 0 })}
          onWithoutResult={record ? undefined : onWithoutResult}
        />
      </section>
    );
  }

  return (
    <>
      {done && <section className="srp-warmup-result" aria-labelledby="srp-game-complete">
        <h3 id="srp-game-complete">Все раунды пройдены</h3>
        {nextStep && <p>Следующий шаг урока — «{nextStep.title}».</p>}
        <ContinueExercise label={nextStep?.type === 'fluency' ? 'К чтению вслух' : 'К следующему заданию'} buttonRef={continueRef}
          onWithoutResult={onWithoutResult} onContinue={() => onFinish({
            status: 'game', correct: results.filter(({ correct }) => correct).length, total: target,
          })}
        />
      </section>}
      <div className="srp-embedded-game" data-done={done}>
        {isSchulte && <SchulteTable size={grade === 1 ? 3 : 4} onRound={onRound} />}
        {game === 'flash' && <FieldOfVision initialTier={['easy', 'medium', 'hard'][grade - 1]} wordItems={wordItems} onRound={onRound} />}
        {game === 'pyramid' && <WordPyramid onRound={onRound} />}
      </div>
      {!done && <p className="srp-task-prompt" role="status">Пройдено раундов {results.length} из {target}.</p>}
    </>
  );
}

export function MovingMask({ step, pace, narrator, onFinish, onWithoutResult }) {
  const { lines } = step;
  const [lineIndex, setLineIndex] = useState(-1);
  const [automatic, setAutomatic] = useState(false);
  const [switched, setSwitched] = useState(false);
  const [picked, setPicked] = useState('');
  const [checked, setChecked] = useState(false);
  const started = lineIndex >= 0;
  const finished = lineIndex >= lines.length;
  const hiddenLines = Math.max(0, lineIndex);

  useEffect(() => {
    if (!automatic || !started || finished) return;
    const duration = Math.max(1400, 60_000 * countReadingWords([lines[lineIndex]]) / pace);
    const timer = setTimeout(() => setLineIndex((index) => index + 1), duration);
    return () => clearTimeout(timer);
  }, [automatic, started, finished, lineIndex, lines, pace]);

  function begin(auto) {
    setAutomatic(auto);
    setSwitched(false);
    setLineIndex(0);
    setPicked('');
    setChecked(false);
  }

  return (
    <>
      {started && !finished && (
        <div className="srp-mask">
          <span className="srp-mask-count" aria-live={automatic ? 'off' : 'polite'}>Строка {lineIndex + 1} из {lines.length}</span>
          <div className="srp-mask-lines" style={{ '--srp-mask-hidden': `${100 * hiddenLines / lines.length}%` }}>
            {lines.map((line, index) => (
              <p key={line} data-covered={index < hiddenLines} data-active={index === lineIndex}>{line}</p>
            ))}
            <div className="srp-mask-shadow" aria-hidden="true" />
          </div>
        </div>
      )}
      {!started && <div className="srp-actions">
        <Button onClick={() => begin(true)}>Начать в ритме · {pace} слов/мин</Button>
        <Button secondary onClick={() => begin(false)}>Читать в своём темпе</Button>
      </div>}
      {started && !finished && <div className="srp-actions">
        {automatic ? <Button secondary onClick={() => { setAutomatic(false); setSwitched(true); }}>Перейти на ручной режим</Button>
          : <Button onClick={() => setLineIndex((index) => index + 1)}>{lineIndex === lines.length - 1 ? 'Я дочитал' : 'Следующая строка'}</Button>}
        <Button secondary onClick={() => begin(automatic)}>С начала</Button>
      </div>}
      {finished && <>
        <p className="srp-question" role="status">{step.question}</p>
        {!checked && <Options options={step.options} selected={picked} onPick={setPicked} />}
        {checked && <p className="srp-lab-feedback" data-tone={picked === step.correct ? undefined : 'error'} role="status">
          <strong>{picked === step.correct ? 'Верно.' : 'Ответ неверный.'}</strong> {step.explanation}
        </p>}
        {checked
          ? <ContinueExercise onWithoutResult={onWithoutResult} onContinue={() => onFinish({ status: 'mask', usedMask: automatic && !switched, firstTry: picked === step.correct, sawExplanation: picked !== step.correct })}>
            <AudioButton narrator={narrator} clip={`${step.id}-explanation`} label="Послушать разбор" />
          </ContinueExercise>
          : <div className="srp-actions"><Button disabled={!picked} onClick={() => setChecked(true)}>Проверить ответ</Button></div>}
      </>}
    </>
  );
}

export function HiddenEndings({ parts, onFinish, onWithoutResult }) {
  const [started, setStarted] = useState(null);
  const [seconds, setSeconds] = useState(null);

  return (
    <>
      {(started !== null || seconds !== null) && <p className="srp-fluency-text">
        {parts.map((part, index) => Array.isArray(part) ? <span key={index}>
          {part[0]}{seconds === null
            ? <span className="srp-hidden-ending" aria-label="окончание закрыто">□□</span>
            : <mark className="srp-revealed-ending">{part[1]}</mark>}
        </span> : part)}
      </p>}
      {seconds !== null && <p className="srp-task-prompt" role="status">Время чтения — {seconds.toLocaleString('ru-RU')} с. Сверь выделенные окончания с тем, что ты прочитал.</p>}
      <ReadingTimer started={seconds === null ? started : null} seconds={seconds}>
        {seconds !== null
          ? <ContinueExercise onWithoutResult={onWithoutResult} onContinue={() => onFinish({ status: 'endings', seconds })} />
          : <ReadingTimerActions running={started !== null} onStart={() => setStarted(performance.now())}
            onFinish={() => setSeconds(readingSeconds(started))} onCancel={() => setStarted(null)}
            finishLabel="Я дочитал · открыть окончания"
          />}
      </ReadingTimer>
    </>
  );
}

export function EventOrder({ step, onFinish, onWithoutResult }) {
  const [order, setOrder] = useState([]);
  const [checked, setChecked] = useState(false);
  const correct = step.correct.every((id, index) => order[index] === id);
  const ids = checked ? step.correct : order;
  const events = ids.map((id) => step.events.find((event) => event.id === id));
  const remaining = step.events.filter(({ id }) => !order.includes(id));

  return (
    <>
      <ol className="srp-event-order" aria-label={checked ? 'Правильный ход событий' : 'Твой порядок событий'}>
        {step.correct.map((id, index) => (
          <li key={id}>
            <span>{index + 1}</span>
            {events[index]?.text ?? 'Выбери событие'}
          </li>
        ))}
      </ol>
      {!checked && (
        <div className="srp-event-bank">
          {remaining.map((event) => <Button key={event.id} secondary disabled={order.length >= step.correct.length} onClick={() => setOrder([...order, event.id])}>{event.text}</Button>)}
        </div>
      )}
      {checked && <p className="srp-lab-feedback" data-tone={correct ? undefined : 'error'} role="status">
        <strong>{correct ? 'Порядок верный.' : 'В порядке была ошибка.'}</strong>{' '}
        {correct ? step.excludedNote : 'Прочитай правильный порядок сверху вниз. ' + step.excludedNote}
      </p>}
      {checked
          ? <ContinueExercise onWithoutResult={onWithoutResult} onContinue={() => onFinish({ status: correct ? 'correct' : 'reviewed', firstTry: correct, sawExplanation: !correct })} />
          : <div className="srp-actions">
            <Button disabled={order.length !== step.correct.length} onClick={() => setChecked(true)}>Проверить порядок</Button>
            <Button secondary disabled={!order.length} onClick={() => setOrder(order.slice(0, -1))}>Отменить последний выбор</Button>
          </div>}
    </>
  );
}
