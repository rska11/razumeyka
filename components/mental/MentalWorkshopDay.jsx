import { Fragment } from 'react';
import { Soroban } from './Soroban.jsx';

const STAGE_STARTS = [0, 3, 7];

function ScenePreview({ scene }) {
  if (scene.tone === 'exchange') {
    return (
      <div className="mental-workshop-visual" aria-hidden="true">
        <Soroban value={Number(scene.visual[0])} interactive={false} className="mental-workshop-counts" />
        <span className="mental-workshop-symbol">⇄</span>
        <Soroban value={Number(scene.visual[2])} interactive={false} className="mental-workshop-counts" />
      </div>
    );
  }
  return (
    <div className="mental-workshop-visual" aria-hidden="true">
      {scene.visual.map((item, index) => (
        <span key={index} className={index % 2 === 0 ? 'mental-workshop-tile' : 'mental-workshop-symbol'}>{item}</span>
      ))}
    </div>
  );
}

export function MentalWorkshopDay({ day, scene, guide, doneSet, unlocked, openLesson, onLocked }) {
  const required = day.lessons.filter((lesson) => lesson.core);
  const main = required.length ? required : day.lessons;
  const done = main.filter((lesson) => doneSet.has(lesson.slug)).length;
  const next = main.find((lesson) => !doneSet.has(lesson.slug)) ?? main[0];
  const finale = day.lessons.at(-1);
  const finishLabel = finale.boss ? 'Мини-босс' : 'Финальная миссия';
  const canPlay = unlocked(next);
  const open = (lesson) => (unlocked(lesson) ? openLesson(lesson) : onLocked());

  return (
    <section id={`mental-day-${day.n}`} className={`mental-workshop mental-workshop-${scene.tone} scroll-mt-28`} aria-labelledby={`mental-workshop-title-${day.n}`}>
      <div className="mental-workshop-hero">
        <div>
          <p className="mental-workshop-kicker">День {day.n} · {day.title}</p>
          <h5 id={`mental-workshop-title-${day.n}`}>{scene.title}</h5>
          <p className="mental-workshop-hook">{scene.hook}</p>
          <div className="mental-workshop-actions">
            <button type="button" onClick={() => open(next)} className="mental-workshop-start">
              {canPlay ? done === 0 ? 'Начать день' : done === main.length ? 'Повторить день' : 'Продолжить день' : 'Открыть доступ'} <span aria-hidden="true">→</span>
            </button>
            <p className="mental-workshop-progress">{required.length ? `Основной маршрут ${done}/${main.length}` : `Пройдено ${done} из ${main.length}`}</p>
          </div>
        </div>
        <ScenePreview scene={scene} />
      </div>

      <div className="mental-workshop-footer">
        <details className="mental-workshop-missions">
          <summary>Уроки дня <span aria-hidden="true">⌄</span></summary>
          <ol>
            {day.lessons.slice(0, -1).map((lesson, index) => {
              const phaseChanged = lesson.phase && lesson.phase !== day.lessons[index - 1]?.phase;
              const stage = lesson.phase ? (phaseChanged ? lesson.phase : null) : scene.stages?.[STAGE_STARTS.indexOf(index)];
              return (
                <Fragment key={lesson.slug}>
                  {stage && <li className="mental-workshop-stage" role="presentation"><p>{stage}</p></li>}
                  <li>
                    <button type="button" data-lesson={lesson.slug} onClick={() => open(lesson)}>
                      <span className="mental-workshop-lesson-icon" aria-hidden="true">{lesson.cover.emoji}</span>
                      <span><strong>{lesson.title}</strong><small>{lesson.phase && !lesson.core ? `Бонус · ${lesson.skill}` : lesson.skill}</small></span>
                      <span className="mental-workshop-row-state" aria-label={doneSet.has(lesson.slug) ? 'Пройдено' : unlocked(lesson) ? 'Открыть урок' : 'Требуется доступ'}>
                        {doneSet.has(lesson.slug) ? '✓' : unlocked(lesson) ? '↗' : '🔒'}
                      </span>
                    </button>
                  </li>
                </Fragment>
              );
            })}
          </ol>
        </details>

        <button type="button" data-lesson={finale.slug} onClick={() => open(finale)} className="mental-workshop-final">
          <span className="mental-workshop-lesson-icon" aria-hidden="true">{finale.cover.emoji}</span>
          <span><small>{finishLabel}</small><strong>{finale.title}</strong></span>
          <span className="mental-workshop-row-state" aria-label={doneSet.has(finale.slug) ? 'Пройдено' : unlocked(finale) ? 'Открыть урок' : 'Требуется доступ'}>
            {doneSet.has(finale.slug) ? '✓' : unlocked(finale) ? '↗' : '🔒'}
          </span>
        </button>
      </div>
      <details className="mental-workshop-parent">
        <summary>Как поддержать ребёнка</summary>
        <p>{guide.parent}</p>
      </details>
    </section>
  );
}
