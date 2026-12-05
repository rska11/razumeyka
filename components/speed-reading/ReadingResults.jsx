import Image from 'next/image';
import { useState } from 'react';
import { Icon } from '@/components/Icon.jsx';
import { monthlyReadingTarget, readingBenchmarks, wordsPerMinute } from '@/data/speed-reading-metrics.js';
import { Button, Options } from './ReadingControls.jsx';

const benchmarkSource = 'https://edsoo.ru/wp-content/uploads/2023/08/02_%D0%A4%D0%A0%D0%9F_%D0%9B%D0%B8%D1%82%D0%B5%D1%80%D0%B0%D1%82%D1%83%D1%80%D0%BD%D0%BE%D0%B5-%D1%87%D1%82%D0%B5%D0%BD%D0%B8%D0%B5-1-4-%D0%BA%D0%BB%D0%B0%D1%81%D1%81%D1%8B.pdf';
const decimal = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

export function Stars({ count }) {
  return <span className="srp-stars" aria-label={`Звёзды: ${count} из 3`} role="img">
    {[1, 2, 3].map((position) => <span key={position} aria-hidden="true" data-earned={position <= count}>★</span>)}
  </span>;
}

export function FluencyResult({ passes, wordCount }) {
  if (!passes?.length || !wordCount) return null;
  const first = passes[0];
  const last = passes.at(-1);
  const difference = Math.abs(first - last);
  const percent = Math.round((first / last - 1) * 100);
  const speeds = passes.map((seconds) => wordsPerMinute(wordCount, seconds));
  const max = Math.max(...speeds);
  const labels = ['Первое чтение', 'После образца', 'Третье чтение'];
  const change = first === last ? 'Первое и последнее чтение заняли одинаковое время.' : last < first
    ? `В последний раз ты прочитал на ${decimal.format(difference)} с быстрее${percent ? ` (темп вырос на ${percent}%)` : ''}.`
    : 'Вспомни, где пауза помогла тебе понять фразу.';

  return (
    <div className="srp-fluency-result" role="status">
      <ol className="srp-fluency-chart" aria-label="Темп каждого чтения">
        {passes.map((seconds, index) => <li key={labels[index]}>
          <span>{labels[index]}</span>
          <span aria-hidden="true" className="srp-history-track"><i style={{ width: `${speeds[index] / max * 100}%` }} /></span>
          <strong>{speeds[index]} слов/мин · {decimal.format(seconds)} с</strong>
        </li>)}
      </ol>
      <p>{change}</p>
      {last < first && <p className="srp-technique-star">★ Звезда за технику</p>}
    </div>
  );
}

export function PaceResult({ record, total }) {
  const speed = wordsPerMinute(record.wordCount, record.seconds);
  const gain = record.previousPace ? Math.round((speed / record.previousPace - 1) * 100) : 0;

  return (
    <div className="srp-pace-result">
      <dl className="srp-result-stats">
        <div><dt>Темп вслух</dt><dd>{speed ?? '—'} <small>слов/мин</small></dd><span>Слов в тексте — {record.wordCount} · {decimal.format(record.seconds)} с</span></div>
        <div><dt>Понимание</dt><dd>{record.correct}<small> / {total}</small></dd><span>верных ответов</span></div>
      </dl>
      {record.firstAttempt && <p className="srp-task-prompt">Первый замер сохранён. В следующий раз сможешь сравнить темп со своим результатом.</p>}
      {record.reread && <p className="srp-task-prompt">Текст читался не с первого раза, поэтому темп может быть чуть выше обычного.</p>}
      {gain > 0 && record.correct >= 2 && <p className="srp-record">Темп вырос на {gain}% по сравнению с прошлым чтением этого текста.</p>}
    </div>
  );
}

export function PaceHistory({ measurements, grade }) {
  if (!measurements.length) return null;
  const benchmark = readingBenchmarks[grade];
  const firstEligible = measurements.filter((item) => item.correct >= 2 && item.completedAt)
    .sort((a, b) => a.completedAt - b.completedAt)[0];
  const month = monthlyReadingTarget(grade, firstEligible);
  const marker = month ?? benchmark;
  const max = Math.max(marker, ...measurements.map(({ wordCount, seconds }) => wordsPerMinute(wordCount, seconds)));
  const best = measurements.reduce((value, item) => item.correct >= 2 ? Math.max(value, wordsPerMinute(item.wordCount, item.seconds)) : value, 0);

  return (
    <section className="srp-history" aria-labelledby="srp-history-title">
      <h3 id="srp-history-title">Темп и понимание по урокам</h3>
      <p>Показаны первые замеры на незнакомых текстах. Тексты и жанры различаются, поэтому смотри на темп вместе с пониманием. {best > 0 && `Лучший темп при двух верных ответах или больше — ${best} слов/мин.`}</p>
      <ol>
        {measurements.map((item) => {
          const speed = wordsPerMinute(item.wordCount, item.seconds);
          return (
            <li key={item.stepId}>
              <span>{item.title}</span>
              <div className="srp-history-track" aria-hidden="true"><i style={{ width: `${speed / max * 100}%` }} /><span style={{ left: `${marker / max * 100}%` }} /></div>
              <strong>{speed} слов/мин · {item.correct}/{item.total}</strong>
            </li>
          );
        })}
      </ol>
      {month !== null && <p>Вертикальная отметка — личная цель к концу этого месяца, {month} слов/мин. Она рассчитана от первого замера до конца учебного года.</p>}
      <p>{month === null ? 'Вертикальная отметка — ориентир' : 'Ориентир'} к концу {grade}-го класса — от {benchmark} слов/мин при осознанном чтении вслух. <a href={benchmarkSource} target="_blank" rel="noreferrer">Федеральная программа</a>.</p>
      <p>Темп рассчитан по времени. Сайт не проверяет пропуски и произношение.</p>
    </section>
  );
}

function BonusClue({ bonus, earned, onEarn }) {
  const [read, setRead] = useState(false);
  const [selected, setSelected] = useState('');
  const [tried, setTried] = useState(false);

  return (
    <details className="srp-bonus">
      <summary>{earned ? 'Бонусная улика найдена' : 'Открыть бонусную улику'}</summary>
      <h3>{bonus.title}</h3>
      {earned ? <p className="srp-record" role="status">{bonus.clue}</p> : read ? <>
        <p className="srp-question">{bonus.question}</p>
        <Options options={bonus.options} selected={selected} onPick={setSelected} />
        {tried && <p className="srp-lab-feedback" role="status">{bonus.hint}</p>}
        <div className="srp-actions">
          <Button disabled={!selected} onClick={() => selected === bonus.correct ? onEarn() : setTried(true)}>Проверить ответ</Button>
          <Button secondary onClick={() => { setRead(false); setSelected(''); setTried(false); }}>Перечитать</Button>
        </div>
      </> : <>
        <p>{bonus.text}</p>
        <div className="srp-actions"><Button onClick={() => setRead(true)}>Я дочитал · к вопросу</Button></div>
      </>}
      {earned && <p>{bonus.explanation}</p>}
    </details>
  );
}

export function Reward({ lesson, award, checkpoint, record, streak, lastLesson, bonusEarned, onBonus, onContinue, onReport }) {
  return (
    <section className="srp-reward" aria-labelledby="srp-reward-title" tabIndex={-1}>
      <div className="srp-reward-art">
        <Image alt="" src={`/images/speed-reading-pilot/${lesson.reward.cover}.webp`} fill sizes="(max-width: 760px) 100vw, 460px" />
      </div>
      <div className="srp-reward-copy">
        <p className="srp-eyebrow">Дневник сыщика · дело {lesson.number}</p>
        <h2 id="srp-reward-title">Улика найдена!</h2>
        <Stars count={award.stars} />
        {award.techniqueStar && <p className="srp-technique-star">★ Звезда за технику</p>}
        <p className="srp-clue"><Icon name="spark" className="h-5 w-5" />{lesson.reward.clue}</p>
        {award.badge && <p className="srp-badge-line">Значок «{lesson.reward.badge}»</p>}
        <p>{lesson.reward.hook}</p>
        {record && <PaceResult record={record} total={checkpoint.questions.length} />}
        {lesson.bonus && <BonusClue bonus={lesson.bonus} earned={bonusEarned} onEarn={onBonus} />}
        {streak > 0 && <p className="srp-badge-line">Дней подряд с занятиями — {streak}</p>}
        <div className="srp-actions">
          <Button onClick={onContinue}>{lastLesson ? 'Открыть дневник' : 'Следующее дело'} <Icon name="arrow" className="h-5 w-5" /></Button>
          {!lastLesson && <Button secondary onClick={onReport}>Открыть дневник</Button>}
        </div>
      </div>
    </section>
  );
}
