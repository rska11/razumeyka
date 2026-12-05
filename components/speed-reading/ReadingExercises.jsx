'use client';

import { useEffect, useState } from 'react';
import { FieldOfVision } from '@/components/games/FieldOfVision.jsx';
import { SchulteTable } from '@/components/games/SchulteTable.jsx';
import { WordPyramid } from '@/components/games/WordPyramid.jsx';
import { countReadingWords, readingSeconds } from '@/data/speed-reading-metrics.js';
import { AudioButton, Button, Options } from './ReadingControls.jsx';

export function CourseGame({ game, grade, wordItems, onComplete }) {
  const [results, setResults] = useState([]);
  const target = game === 'schulte' ? 2 : grade === 3 ? 5 : 3;
  const done = results.length >= target;
  const seconds = results.map((result) => result.seconds);
  const gain = game === 'schulte' && done ? Number((seconds[0] - seconds[1]).toFixed(1)) : 0;

  function onRound(correct, seconds) {
    setResults((current) => current.length < target ? [...current, { correct, seconds }] : current);
  }

  return (
    <>
      <div className="srp-embedded-game" data-done={done}>
        {game === 'schulte' && <SchulteTable size={grade === 1 ? 3 : 4} finished={done} onRound={onRound} />}
        {game === 'flash' && <FieldOfVision initialTier={['easy', 'medium', 'hard'][grade - 1]} wordItems={wordItems} onRound={onRound} />}
        {game === 'pyramid' && <WordPyramid onRound={onRound} />}
      </div>
      <p className="srp-task-prompt" role="status">Раунды {results.length} из {target}</p>
      {game === 'schulte' && done && <p className="srp-record" role="status">
        {gain > 0 ? `Во втором раунде ты справился на ${gain.toLocaleString('ru-RU')} с быстрее!` : `Первый раунд — ${seconds[0].toLocaleString('ru-RU')} с, второй — ${seconds[1].toLocaleString('ru-RU')} с.`}
      </p>}
      {done && <div className="srp-actions"><Button onClick={() => onComplete({
        status: 'game', correct: results.filter(({ correct }) => correct).length, total: target,
        ...(game === 'schulte' && { roundSeconds: seconds, improved: gain > 0 }),
      })}>Сохранить тренировку</Button></div>}
    </>
  );
}

export function MovingMask({ step, pace, narrator, onComplete }) {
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
        {checked && <p className="srp-lab-feedback" role="status">{picked === step.correct ? 'Верно. ' : ''}{step.explanation}</p>}
        <div className="srp-actions">
          {checked ? <>
            <Button onClick={() => onComplete({ status: 'mask', usedMask: automatic && !switched, firstTry: picked === step.correct, sawExplanation: picked !== step.correct })}>Сохранить тренировку</Button>
            <AudioButton narrator={narrator} clip={`${step.id}-explanation`} label="Послушать разбор" />
          </>
            : <Button disabled={!picked} onClick={() => setChecked(true)}>Проверить ответ</Button>}
        </div>
      </>}
    </>
  );
}

export function HiddenEndings({ parts, onComplete }) {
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
      <div className="srp-actions">
        {seconds !== null ? <Button onClick={() => onComplete({ status: 'endings', seconds })}>Сохранить тренировку</Button>
          : started === null ? <Button onClick={() => setStarted(performance.now())}>Начать чтение</Button>
            : <Button onClick={() => setSeconds(readingSeconds(started))}>Я дочитал · открыть окончания</Button>}
      </div>
    </>
  );
}

export function EventOrder({ step, onComplete }) {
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
      {checked && <p className="srp-task-prompt" role="status">
        {correct ? 'Ты правильно восстановил ход событий.' : 'Вот в каком порядке шли события. Прочитай их сверху вниз.'} {step.excludedNote}
      </p>}
      <div className="srp-actions">
        {checked
          ? <Button onClick={() => onComplete({ status: correct ? 'correct' : 'reviewed', firstTry: correct, sawExplanation: !correct })}>Сохранить ответ</Button>
          : <>
            <Button disabled={order.length !== step.correct.length} onClick={() => setChecked(true)}>Проверить порядок</Button>
            <Button secondary disabled={!order.length} onClick={() => setOrder(order.slice(0, -1))}>Отменить последний выбор</Button>
          </>}
      </div>
    </>
  );
}
