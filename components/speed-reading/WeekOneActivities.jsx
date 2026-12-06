'use client';

import { useRef, useState } from 'react';
import { SchulteTable } from '@/components/games/SchulteTable.jsx';
import { storyVariant } from '@/data/speed-reading-stories.js';
import { AudioButton, Button, ContinueExercise } from './ReadingControls.jsx';

export function ReviewText({ story, narrator }) {
  return (
    <div className="srp-fluency-text srp-review-text">
      <div className="srp-story-heading">
        <h3>{story.title}</h3>
        {narrator && <AudioButton narrator={narrator} clip={story.id} label="Послушать текст" compact />}
      </div>
      {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
    </div>
  );
}

function PickList({ items, selected, checked, correct, onPick, label = 'Варианты ответа' }) {
  return (
    <div className="srp-options" role="group" aria-label={label}>
      {items.map((text, index) => {
        const state = checked && (index === correct ? 'correct' : index === selected ? 'error' : '');
        return (
          <button type="button" className="srp-option" key={index} aria-pressed={selected === index} disabled={checked}
            data-answer={state || undefined} onClick={() => onPick(index)}>
            {state && <span className="srp-answer-tag">{state === 'correct' ? 'Верно' : 'Твой выбор'}</span>}
            <span>{text}</span>
          </button>
        );
      })}
    </div>
  );
}

function Feedback({ correct, note }) {
  return <p className="srp-lab-feedback" data-tone={correct ? 'good' : 'error'} role="status">
    <strong>{correct ? 'Верно. ' : 'Пока неверно. '}</strong>{note}
  </p>;
}

export function ReviewQuiz({ step, story, grade, narrator, onAdvance }) {
  const [answers, setAnswers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [independent, setIndependent] = useState(0);
  const heading = useRef(null);
  const round = step.rounds[answers.length];
  const last = answers.length === step.rounds.length - 1;

  function nextRound() {
    setAnswers([...answers, selected]);
    setIndependent(independent + Number(attempts === 0 && selected === round.correct));
    setSelected(null);
    setChecked(false);
    setAttempts(0);
    heading.current?.focus();
  }

  function finish() {
    const picks = [...answers, selected];
    onAdvance({ answers: picks, correct: step.rounds.filter((item, index) => picks[index] === item.correct).length,
      independent: independent + Number(attempts === 0 && selected === round.correct), total: picks.length });
  }

  function check() {
    if (selected === round.correct || attempts > 0) setChecked(true);
    else setAttempts(attempts + 1);
  }

  return <>
    {story && <ReviewText story={story} narrator={narrator} />}
    {step.rounds.length > 1 && <p className="srp-step-label">Карточка {answers.length + 1} из {step.rounds.length}</p>}
    <p className="srp-question" tabIndex={-1} ref={heading}>{round.text}</p>
    {step.sources?.map((source) => (
      <details key={source.id} className="srp-check-review">
        <summary>Открыть «{source.title}»</summary>
        <ReviewText story={storyVariant(source, grade)} narrator={narrator} />
      </details>
    ))}
    <PickList items={round.options} selected={selected} checked={checked} correct={round.correct} onPick={setSelected} />
    {checked && <Feedback correct={selected === round.correct} note={round.notesByGrade?.[grade - 1] ?? round.note} />}
    {!checked && attempts > 0 && <p className="srp-lab-feedback" role="status">{step.sources
      ? 'Открой нужный источник и найди, что в нём сказано об этой детали. Затем попробуй ещё раз.'
      : 'Перечитай вопрос. Проверь слова, от которых зависит ответ, и попробуй ещё раз.'}</p>}
    {!checked ? <div className="srp-actions"><Button disabled={selected === null} onClick={check}>{attempts ? 'Проверить ещё раз' : 'Проверить ответ'}</Button></div>
      : last ? <ContinueExercise onContinue={finish} onWithoutResult={step.training ? () => onAdvance() : undefined} />
        : <ContinueExercise label="К следующей карточке" onContinue={nextRound} />}
  </>;
}

export function ReviewStep({ step, grade, narrator, onAdvance, record }) {
  const story = step.story && storyVariant(step.story, grade);
  const exercise = { step, story, grade, narrator, onAdvance };
  return <>
    <div className="srp-task-heading">
      <h2 id="srp-task-title">{step.title}</h2>
      <AudioButton narrator={narrator} clip={`${step.id}-instruction`} label="Послушать задание" compact />
    </div>
    <p className="srp-task-prompt">{step.prompt}</p>
    {step.example && <p className="srp-review-example"><strong>Пример. </strong>{step.example}</p>}
    {step.type === 'read' && <ReviewText story={story} narrator={narrator} />}
    {step.type === 'recite' && <div className="srp-fluency-text srp-review-text">{step.lines.map((line) => <p key={line}>{line}</p>)}</div>}
    {step.type === 'summary' && step.id.endsWith('act2') && <p className="srp-task-prompt">Здесь можно сделать перерыв. Курс вернёт тебя к этому итогу.</p>}
    {['read', 'summary', 'recite'].includes(step.type) || record
      ? <ContinueExercise label={step.nextAct ?? (step.type === 'recite' ? 'Я прочитал вслух' : 'Дальше')} onContinue={() => onAdvance({ status: step.type })} />
      : <>
        {step.type === 'schulte' && <ReviewWarmup {...exercise} />}
        {step.type === 'order' && <ReviewOrder {...exercise} />}
        {step.type === 'quiz' && <ReviewQuiz {...exercise} />}
        {step.type === 'evidence' && <ReviewEvidence {...exercise} />}
        {step.type === 'reflection' && <ReviewReflection {...exercise} />}
      </>}
  </>;
}

export function ReviewEvidence({ step, story, narrator, onAdvance }) {
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(false);
  const sentences = story.paragraphs.flatMap((paragraph) => paragraph.match(/[^.!?]+[.!?]+|[^.!?]+$/gu).map((sentence) => sentence.trim()));
  const correct = sentences.indexOf(step.quote);
  return <>
    <div className="srp-story-heading">
      <h3>{story.title}</h3>
      <AudioButton narrator={narrator} clip={story.id} label="Послушать текст" compact />
    </div>
    <PickList items={sentences} label="Предложения из текста" selected={selected} checked={checked} correct={correct} onPick={setSelected} />
    {checked ? <>
      <Feedback correct={selected === correct} note={step.note} />
      <ContinueExercise onContinue={() => onAdvance({ answer: sentences[selected], correct: Number(selected === correct), total: 1 })} />
    </> : <div className="srp-actions"><Button disabled={selected === null} onClick={() => setChecked(true)}>Проверить цитату</Button></div>}
  </>;
}

export function ReviewOrder({ step, onAdvance }) {
  const [picks, setPicks] = useState([]);
  const [checked, setChecked] = useState(false);
  const correct = picks.every((pick, index) => pick === step.order[index]);
  const ready = picks.length === step.order.length;
  return <>
    <div className="srp-options" role="group" aria-label="Карточки событий">
      {step.cards.map((card, index) => (
        <Button secondary key={card} disabled={checked || picks.includes(index)} onClick={() => setPicks([...picks, index])}>{card}</Button>
      ))}
    </div>
    {picks.length > 0 && <ol className="srp-review-order" aria-label="Твой порядок">
      {picks.map((pick, index) => <li key={pick} data-answer={checked && pick !== step.order[index] ? 'error' : undefined}>
        {step.cards[pick]} {checked && pick !== step.order[index] && <strong>Здесь другое событие.</strong>}
      </li>)}
    </ol>}
    {checked ? <>
      {!correct && <div className="srp-fluency-text"><strong>Верный порядок</strong><ol className="srp-review-order">
        {step.order.map((index) => <li key={index}>{step.cards[index]}</li>)}
      </ol></div>}
      <Feedback correct={correct} note={step.note} />
      <ContinueExercise onContinue={() => onAdvance({ answers: picks, correct: Number(correct), total: 1 })} />
    </> : <div className="srp-actions">
      <Button disabled={!ready} onClick={() => setChecked(true)}>Проверить порядок</Button>
      {picks.length > 0 && <Button secondary onClick={() => setPicks(picks.slice(0, -1))}>Убрать последнюю карточку</Button>}
    </div>}
  </>;
}

export function ReviewWarmup({ grade, onAdvance }) {
  const [rounds, setRounds] = useState([]);
  const done = rounds.length === 2;
  return done ? <>
    <p className="srp-lab-feedback" role="status"><strong>Разминка пройдена.</strong> Первый раунд — {rounds[0]} с, второй — {rounds[1]} с.</p>
    <ContinueExercise onContinue={() => onAdvance({ rounds })} onWithoutResult={() => onAdvance()} />
  </> : <>
    <p className="srp-step-label" role="status">Раунд {rounds.length + 1} из 2</p>
    <SchulteTable size={grade === 1 ? 3 : 4} explainMistakes onRound={(_correct, seconds) => setRounds((current) => [...current, seconds])} />
  </>;
}

export function ReviewReflection({ step, story, narrator, onAdvance }) {
  const [compared, setCompared] = useState(false);
  return <>
    {story && <ReviewText story={story} narrator={narrator} />}
    {compared ? <>
      <p className="srp-lab-feedback" role="status"><strong>Один из вариантов. </strong>{step.model}</p>
      <ContinueExercise onContinue={() => onAdvance({ compared: true })} />
    </> : <div className="srp-actions"><Button onClick={() => setCompared(true)}>Сравнить с примером</Button></div>}
  </>;
}

export function ReviewBonus({ bonus, narrator, earned, onEarn }) {
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(false);
  const { question } = bonus;
  const correct = selected === question.correct;
  return <details className="srp-bonus">
    <summary>{earned ? `Бонусная улика найдена · ${bonus.clue}` : 'Открыть бонусную улику (по желанию)'}</summary>
    <div className="srp-story-heading">
      <h3>{bonus.title}</h3>
      <AudioButton narrator={narrator} clip={bonus.id} label="Послушать бонусную улику" compact />
    </div>
    <p>{bonus.text}</p>
    {earned ? <p className="srp-lab-feedback" role="status"><strong>{bonus.clue}. </strong>{question.note}</p> : <>
      <p className="srp-question">{question.text}</p>
      <PickList items={question.options} selected={selected} checked={checked} correct={question.correct} onPick={setSelected} />
      {checked ? <>
        <Feedback correct={correct} note={question.note} />
        <div className="srp-actions"><Button secondary onClick={() => { setChecked(false); setSelected(null); }}>Попробовать ещё раз</Button></div>
      </> : <div className="srp-actions"><Button disabled={selected === null} onClick={() => correct ? onEarn() : setChecked(true)}>Проверить ответ</Button></div>}
    </>}
  </details>;
}
