import { useId } from 'react';
import { compareFormulaChecks, FIVE_FORMULAS, resultForLesson, summarizeFormulaPractice } from '@/lib/mental-formulas.js';
import { rodOpsOf } from '@/data/mental-mission-builders.js';

const RESULT_LABELS = {
  0: 'Разобрали объяснение',
  1: 'С первой попытки',
  2: 'После повторной попытки',
  3: 'С подсказкой',
  4: 'Выполнил на абакусе',
};

function stepLabel(step) {
  switch (step.type) {
    case 'teach':
      if (step.guideChain) return step.columns === 2 ? 'Сделать ход сначала слева, затем справа' : 'Попробовать две операции на абакусе';
      return step.after != null ? 'Разобрать обмен бусин' : 'Разобрать объяснение';
    case 'solve':
      if (step.mode === 'listen') return 'Записать результат диктанта';
      if (step.mode === 'stops') return 'Найти результат на каждой остановке';
      if (step.mode === 'repair') return 'Найти и исправить ошибку в цепочке';
      if (step.mode === 'imagine') return 'Посчитать со спрятанным абакусом';
      if (step.mode === 'reveal') return 'Удержать поочерёдно открывающиеся ходы';
      if (step.mode === 'routes') return 'Сравнить итоги двух цепочек';
      if (step.missingAddend) return 'Дополнить до пятёрки';
      if (step.checkpoint) return 'Найти промежуточное число';
      return step.useAbacus ? 'Решить пример на абакусе' : 'Решить пример в уме';
    case 'flash':
      if (step.mode === 'change') return 'Сравнить два кадра по памяти';
      if (step.mode === 'transform') return 'Изменить число по памяти и набрать результат';
      if (step.mode === 'signed') return 'Удержать число и выполнить команды с карточек';
      if (step.mode === 'tempo') return 'Восстановить число в выбранном темпе';
      if (step.recall) return 'Восстановить число по памяти';
      return step.cards.length > 1 ? 'Сложить числа с карточек' : 'Узнать число на карточке';
    case 'set': return step.delta == null ? 'Набрать число' : 'Передвинуть бусины';
    case 'read':
      if (step.place) return step.place === 'tens' ? 'Назвать число десятков' : 'Назвать число единиц';
      return 'Прочитать число на абакусе';
    case 'compare': return 'Сравнить числа';
    case 'missing': return 'Найти пропуск в ряду';
    default: return 'Разобрать объяснение';
  }
}

function FormulaCheckSummary({ lessons, reviews, onRepeat }) {
  const { before, after, comparable, needed } = compareFormulaChecks(lessons, reviews);
  const practice = lessons.find((lesson) => lesson.day === 16 && lesson.warmupSize);
  const difference = after.firstTry - before.firstTry;
  const showScore = (score) => score.complete ? `${score.firstTry} из ${score.total}` : 'Ожидаем оба урока';

  return (
    <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 sm:p-5">
      <h4 className="font-display text-base font-extrabold text-ink">Контрольные примеры · было и стало</h4>
      <p className="mt-1 text-sm leading-6 text-ink/70">В начале и в конце недели ребёнок решает одни и те же 16 примеров на обмен через пятёрку.</p>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {[[before, 'День 16 · было'], [after, 'День 20 · стало']].map(([score, label]) => (
          <div key={label} className="rounded-xl border border-amber-200/80 bg-white px-3 py-2">
            <dt className="text-xs font-bold text-ink/70">{label}</dt>
            <dd className="mt-1 text-sm font-extrabold text-ink">{showScore(score)}</dd>
            {score.complete && <small className="text-ink/60">с первой попытки</small>}
          </div>
        ))}
      </dl>
      {comparable && (
        <p className="mt-3 text-sm font-bold text-ink">
          {difference > 0 ? `Изменение: +${difference} к числу самостоятельных ответов.` :
            difference < 0 ? `Изменение: −${Math.abs(difference)}. Можно вернуться к одному трудному обмену.` :
              'Количество ответов с первой попытки одинаковое.'}
        </p>
      )}
      {before.complete && after.complete && !comparable && (
        <p className="mt-3 text-sm text-ink/75">Для сравнения по порядку повторите обе итоговые миссии после стартовых.</p>
      )}
      {needed.length > 0 && (
        <div className="mt-3 text-sm text-ink/80">
          <p>Стоит повторить: {needed.slice(0, 3).map((key) => FIVE_FORMULAS[key]).join(' · ')}.</p>
          {practice && <button type="button" onClick={() => onRepeat(practice)}
            className="mt-1 font-extrabold text-brand-blue underline underline-offset-4">Открыть подборку «Твои четыре хода»</button>}
        </div>
      )}
    </div>
  );
}

function stepFormulas(step) {
  if (step.columns === 2) {
    return [...new Set(rodOpsOf(step).filter(({ formula }) => formula).map(({ place, formula }) => (
      `${place === 'tens' ? 'Десятки' : 'Единицы'}: ${FIVE_FORMULAS[formula]}`
    )))].join(' · ');
  }
  return [...new Set(step.opTags)].filter((tag) => tag !== 'direct').map((tag) => FIVE_FORMULAS[tag.slice(2)]).join(' · ');
}

export function MentalParentReport({ days, week, availableWeeks, onWeekChange, reviews, doneSet, onRepeat }) {
  const headingId = useId();
  const lessons = days.flatMap((day) => day.lessons);
  const completed = lessons.filter((lesson) => doneSet.has(lesson.slug));
  const resultFor = (lesson) => resultForLesson(lesson, reviews[lesson.slug]);
  const results = completed.flatMap((lesson) => [...resultFor(lesson)].filter((mark, index) => (
    lesson.steps[index]?.type !== 'set' && '123'.includes(mark)
  )));
  const firstTry = results.filter((mark) => mark === '1').length;
  const practice = completed.filter((lesson) => /[23]/.test(resultFor(lesson))).slice(-2);
  const primary = lessons.filter((lesson) => lesson.core);
  const coreCompleted = primary.filter((lesson) => doneSet.has(lesson.slug)).length;
  const formulaStats = summarizeFormulaPractice(lessons, reviews);

  return (
    <section aria-labelledby={headingId} className="mt-5 rounded-[26px] border border-brand-purple/20 bg-white px-5 py-6 shadow-card sm:p-7">
      <h3 id={headingId} className="font-display text-2xl font-extrabold text-ink">Итог для родителей · неделя {week}</h3>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Неделя отчёта">
        {availableWeeks.map((number) => (
          <button key={number} type="button" onClick={() => onWeekChange(number)} aria-pressed={number === week}
            className="rounded-xl border border-violet-200 px-3 py-2 text-sm font-extrabold text-violet-900 hover:bg-violet-50 aria-pressed:bg-violet-100">Неделя {number}</button>
        ))}
      </div>
      {completed.length === 0 ? (
        <p className="mt-2 text-sm font-semibold leading-6 text-ink/65">Здесь появятся результаты после первого завершённого урока этой недели.</p>
      ) : (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950">
              <dt className="text-sm font-bold">Пройдено основных миссий</dt>
              <dd className="font-display text-lg font-extrabold">{coreCompleted} из {primary.length}<span className="block font-sans text-xs font-semibold">Бонусы пройдены · {completed.length - coreCompleted}</span></dd>
              <progress value={coreCompleted} max={primary.length} aria-label="Прогресс недели" className="mt-1 block h-2 w-full accent-sky-700" />
            </div>
            {results.length > 0 && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-violet-950">
                <dt className="text-sm font-bold">Решено с первой попытки</dt>
                <dd className="font-display text-lg font-extrabold">{firstTry} из {results.length}<span className="block font-sans text-xs font-semibold">Задания с проверяемым ответом</span></dd>
              </div>
            )}
          </dl>
          <p className="mt-2 text-xs font-semibold leading-6 text-ink/65">В каждом уроке показан результат последнего прохождения.</p>
        </>
      )}
      {week === 4 && <FormulaCheckSummary lessons={lessons} reviews={reviews} onRepeat={onRepeat} />}
      <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
        <h4 className="font-display text-base font-extrabold text-ink">Формулы пятёрки</h4>
        <p className="mt-1 text-xs font-semibold leading-5 text-ink/70">Здесь считаются отдельные примеры на одну формулу. Теги в длинных цепочках показывают, какие ходы в них встретились.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {Object.entries(FIVE_FORMULAS).map(([key, label]) => {
            const score = formulaStats[key];
            const percentage = score ? Math.round(100 * score.firstTry / score.attempts) : 0;
            const status = !score ? 'Пока нет ответов' : percentage < 75 ? 'Нужен повтор' : score.attempts < 2 ? 'Один ответ' : 'Уверенно';
            return (
              <li key={key} className="rounded-xl border border-violet-100 bg-white p-2.5 text-xs leading-5 text-ink/75">
                <strong className="block font-display text-sm text-ink">{label}</strong>
                <span className={`font-extrabold ${score && percentage < 75 ? 'text-amber-900' : 'text-violet-900'}`}>{status}</span>
                {score && <span className="block">{score.firstTry} из {score.attempts} с первой попытки · {percentage}%</span>}
              </li>
            );
          })}
        </ul>
      </div>
      {practice.length > 0 && (
        <div className="mt-4 rounded-xl bg-brand-purple/8 px-4 py-3 text-sm font-semibold leading-6 text-ink/75">
          <p>Для закрепления можно выбрать один из этих уроков.</p>
          <ul className="flex flex-wrap gap-x-4">
            {practice.map((lesson) => <li key={lesson.slug}><button type="button" onClick={() => onRepeat(lesson)} className="text-left font-extrabold text-brand-blue underline underline-offset-4">{lesson.title}</button></li>)}
          </ul>
        </div>
      )}
      <div className="mt-5 grid gap-3">
        {days.map((day) => {
          const dayCompleted = day.lessons.filter((lesson) => doneSet.has(lesson.slug));
          return (
            <details key={day.n} className="rounded-2xl border border-ink/10 bg-cream/30 p-4">
              <summary className="cursor-pointer font-extrabold text-ink">
                День {day.n} · {day.title} <span className="ml-1 text-xs font-bold text-ink/60">{dayCompleted.filter((lesson) => lesson.core).length}/{day.lessons.filter((lesson) => lesson.core).length} основных</span>
              </summary>
              {dayCompleted.length === 0 ? <p className="mt-3 text-sm text-ink/65">Уроки этого дня ещё не завершены.</p> : (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {dayCompleted.map((lesson) => (
                    <article key={lesson.slug} className="min-w-0 rounded-xl border border-ink/10 bg-white p-3">
                      <h4 className="font-extrabold text-ink">{lesson.title}</h4>
                      <p className="mt-1 text-xs font-semibold text-ink/65">{lesson.skill}</p>
                      {resultFor(lesson).length === lesson.steps.length ? (
                        <ol className="mt-2 divide-y divide-ink/8 text-xs font-semibold leading-5 text-ink/75">
                          {lesson.steps.map((step, index) => (
                            <li key={index} className="flex flex-wrap justify-between gap-x-2 py-1">
                              <span>{index + 1}. {stepLabel(step)}
                                {step.opTags?.some((tag) => tag !== 'direct') && (
                                  <span className="block text-[11px] text-ink/60">{stepFormulas(step)}</span>
                                )}
                              </span>
                              <span className="font-extrabold text-brand-purple">{resultFor(lesson)[index] === '0' && step.type !== 'teach' ? 'Вне этой разминки' : RESULT_LABELS[resultFor(lesson)[index]]}</span>
                            </li>
                          ))}
                        </ol>
                      ) : <p className="mt-2 text-xs text-ink/65">Урок завершён. Чтобы увидеть результаты обновлённых заданий, можно пройти его ещё раз.</p>}
                      <button type="button" onClick={() => onRepeat(lesson)} className="mt-3 rounded-xl border border-brand-blue/25 px-3 py-1.5 text-xs font-extrabold text-brand-blue hover:bg-brand-blue/5">Повторить урок</button>
                    </article>
                  ))}
                </div>
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}
