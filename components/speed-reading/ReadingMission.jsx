'use client';

import { useState } from 'react';
import { AudioButton, Button, ContinueExercise } from './ReadingControls.jsx';

const levels = [
  ['guided', 'С опорой'],
  ['regular', 'Обычное задание'],
  ['stretch', 'С усложнением'],
];

function MissionOptions({ round, level, selected, onPick }) {
  const visible = level === 'guided' && !round.multiple && round.options.length > 2
    ? round.options.filter((option, index) => option.correct || index === round.options.findIndex((item) => !item.correct))
    : round.options;
  if (round.pause) {
    return <div className="srp-mission-phrase" role="group" aria-label="Места для паузы">
      {round.options.map((option, index) => (
        <span key={option.text}>{option.text}{index < 2 && (
          <button type="button" aria-label={`Пауза после слов «${option.text}»`} aria-pressed={selected.includes(option.text)}
            onClick={() => onPick(option.text)}>/</button>
        )}</span>
      ))}
    </div>;
  }
  return <div className="srp-options srp-mission-options" data-layout={round.layout} role="group"
    aria-label={round.layout === 'schedule' ? 'Строки расписания' : round.multiple ? 'Отметь две подсказки' : 'Выбери действие'}>
    {visible.map((option) => (
      <button type="button" className="srp-option" key={option.text} aria-pressed={selected.includes(option.text)}
        onClick={() => onPick(option.text)}>
        {round.layout ? option.text.split(' · ').map((part, index) => <span key={part} className={index === 0 ? 'srp-mission-card-title' : undefined}>{part}</span>) : option.text}
      </button>
    ))}
  </div>;
}

export function ReadingMission({ mission, grade, priorMission, record, narrator, onFinish, onNext }) {
  const [level, setLevel] = useState(priorMission?.firstTry === false || grade === 1
    ? 'guided' : grade === 3 || priorMission?.firstTry ? 'stretch' : 'regular');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState([]);
  const [hint, setHint] = useState('');
  const [solved, setSolved] = useState(false);
  const [hadHint, setHadHint] = useState(false);
  const [helpedRound, setHelpedRound] = useState('');
  const rounds = mission.rounds.filter((round) => !round.challenge || level === 'stretch');
  const round = rounds[index];
  const source = solved && round.reveal ? round.reveal : round.source;

  function check() {
    const picked = round.options.filter(({ text }) => selected.includes(text));
    const count = round.options.filter(({ correct }) => correct).length;
    const error = picked.find(({ correct }) => !correct);
    if (!error && picked.length === count) {
      setSolved(true);
      return;
    }
    setHadHint(true);
    if (!helpedRound) setHelpedRound(round.prompt);
    setHint(error?.hint ?? 'Нужны две подсказки. Сверь каждую с текстом.');
  }

  function continueMission() {
    if (index === rounds.length - 1) {
      onFinish({ status: 'mission', firstTry: !hadHint, usedHint: hadHint, helpedRound, total: rounds.length, level });
      return;
    }
    narrator.stop();
    setIndex(index + 1);
    setSelected([]);
    setHint('');
    setSolved(false);
  }

  return <>
    <div className="srp-task-heading">
      <h2 id="srp-task-title">{mission.title}</h2>
      {!record && <AudioButton narrator={narrator} clip={`${mission.id}-instruction`} label="Послушать задание" compact />}
    </div>
    <p className="srp-task-prompt">{mission.prompt}</p>
    {record ? <div className="srp-lab-feedback">
      <p>{record.firstTry ? 'Решение найдено самостоятельно.' : 'Решение найдено после подсказки.'}</p>
      <ContinueExercise onContinue={onNext} />
    </div> : <>
      {index === 0 && !selected.length && !hadHint && !solved && <fieldset className="srp-mission-level">
        <legend>Сложность</legend>
        {levels.map(([value, label]) => <button type="button" key={value} aria-pressed={level === value} onClick={() => setLevel(value)}>{label}</button>)}
      </fieldset>}
      <p className="srp-step-label">Решение {index + 1} из {rounds.length}</p>
      {source && <div className="srp-mission-source" aria-live={round.reveal ? 'polite' : undefined}>{source.map((line) => <p key={line}>{line}</p>)}</div>}
      {round.model && <div className="srp-mission-source">
        <p>{round.model}</p>
        <AudioButton narrator={narrator} clip={`${mission.id}-model`} label="Послушать образец" />
      </div>}
      <p className="srp-question" key={index}>{round.prompt}</p>
      {solved ? <>
        <p className="srp-lab-feedback" role="status">{round.feedback}</p>
        <ContinueExercise label={index === rounds.length - 1 ? 'Записать вывод' : round.reveal ? 'Сверить витрины' : 'Дальше по делу'} onContinue={continueMission} />
      </> : <>
        <MissionOptions round={round} level={level} selected={selected} onPick={(text) => {
          setSelected(round.multiple ? selected.includes(text) ? selected.filter((item) => item !== text) : [...selected, text] : [text]);
        }} />
        {hint && <p className="srp-lab-feedback" role="status">{hint}</p>}
        <div className="srp-actions"><Button disabled={!selected.length} onClick={check}>{hint ? 'Проверить ещё раз' : 'Проверить решение'}</Button></div>
      </>}
    </>}
  </>;
}
