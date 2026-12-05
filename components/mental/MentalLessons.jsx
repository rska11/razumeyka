'use client';

// Карта курса ментальной арифметики: месяц = 20 учебных дней (как в рисовании),
// день = несколько коротких уроков. Программа ОДНА для всех возрастов —
// возрастная ступень меняет только темп (скорость флеш-карт) и подсказки.
// Перед днём 1 есть необязательная «Ступень 0» для малышей (уроки с day: 0).
// Прогресс — в localStorage, freemium-замки на платных уроках.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  mentalAgeBands,
  mentalDayGuides,
  mentalDays,
  mentalLessonsByDay,
  mentalMonthDaysDone,
  mentalMonths,
  mentalWorkshopScenes,
} from '@/data/mental-lessons.js';
import { firstMentalReviewKey, mergeMentalReviews } from '@/lib/mental-reviews.js';
import { flashPaceFor, selectWarmup, summarizeFormulaPractice } from '@/lib/mental-formulas.js';
import { MentalLessonPlayer } from './MentalLessonPlayer.jsx';
import { MentalParentReport } from './MentalParentReport.jsx';
import { MentalWorkshopDay } from './MentalWorkshopDay.jsx';
import { Soroban } from './Soroban.jsx';
import { reachGoal } from '@/lib/metrika';

const STORAGE_DONE = 'razumeyka_mental_done';
const STORAGE_BAND = 'razumeyka_mental_band';
const STORAGE_REVIEWS = 'razumeyka_mental_reviews';
const MONTH_DAYS = 20;
const DAYS_PER_WEEK = 5;
const WEEK_TITLES = ['Первые шаги с абакусом', 'Цепочки и друзья пятёрки', 'Абакус в воображении', 'Вторая спица'];
const WORKSHOP_HEADERS = {
  2: { file: 'week-two-workshops.webp', intro: 'Начнём с поезда, заглянем в фотолабораторию и в финале попробуем считать со спрятанным абакусом.' },
  3: { file: 'week-three-workshops.webp', intro: 'Картинка постепенно уступает место мысленному образу. Пройди путь от одного движения на исчезнувших счётах до сравнения длинных цепочек.' },
  4: { file: 'week-four-workshops.webp', intro: 'Загляни в город с двумя улицами. Прочитай десятки и единицы, посчитай на слух и сравни свои ответы с началом недели.' },
};

function saveProgress(doneKey, reviewKey, { done, reviews }) {
  try {
    localStorage.setItem(doneKey, JSON.stringify([...done]));
    localStorage.setItem(reviewKey, JSON.stringify(reviews));
  } catch {}
}

const KIND_META = {
  learn: { label: 'Учимся', tone: 'bg-brand-blue/10 text-brand-blue' },
  practice: { label: 'Тренируем', tone: 'bg-brand-purple/10 text-brand-purple' },
  flash: { label: 'Флеш-карты', tone: 'bg-brand-orange/12 text-brand-orange' },
  solve: { label: 'Считаем', tone: 'bg-brand-green/12 text-brand-green' },
  game: { label: 'Игра', tone: 'bg-brand-pink/10 text-brand-pink' },
};

function previewValue(lesson) {
  for (const step of lesson.steps ?? []) {
    for (const key of ['show', 'start', 'target', 'value', 'left']) {
      if (Number.isInteger(step[key]) && step[key] >= 0 && step[key] <= 9) return step[key];
    }
    if (Array.isArray(step.cards) && step.cards.length === 1 && step.cards[0] <= 9) return step.cards[0];
    if (Array.isArray(step.chain) && step.chain[0] >= 0 && step.chain[0] <= 9) return step.chain[0];
  }
  return 0;
}

function LessonVisual({ lesson }) {
  if (lesson.day === 0) return <span className="mental-lesson-emoji">{lesson.cover?.emoji ?? '🔢'}</span>;
  return <Soroban value={previewValue(lesson)} interactive={false} className="h-full w-auto" />;
}

function MonthRoadmap({ readyDays }) {
  return (
    <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
      {mentalMonths.map((month) => {
        const active = month.n === 1;
        return (
          <div key={month.n} className={(active ? 'border-brand-blue/35 bg-white shadow-card' : 'border-white/60 bg-white/45 opacity-78') + ' rounded-2xl border p-3'}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink/40">{month.title}</p>
                <p className="mt-1 text-sm font-extrabold text-ink">{active ? 'Первый месяц курса' : 'Закрытый месяц'}</p>
              </div>
              <span className={(active ? 'bg-brand-green/12 text-brand-green' : 'bg-ink/8 text-ink/40') + ' rounded-full px-2 py-1 text-[10px] font-extrabold'}>
                {active ? month.status : '🔒'}
              </span>
            </div>
            <p className="mt-2 min-h-[34px] text-[11px] font-semibold leading-4 text-ink/58">{month.note}</p>
            {active ? (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream">
                <div className="h-full rounded-full bg-brand-green" style={{ width: Math.round((readyDays / MONTH_DAYS) * 100) + '%' }} />
              </div>
            ) : (
              <p className="mt-2 text-[10px] font-extrabold text-ink/36">Откроется позже</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WeekendPause({ week }) {
  return (
    <div className="rounded-2xl border border-dashed border-brand-green/25 bg-brand-green/7 px-4 py-3 text-center">
      <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-brand-green">Выходные после недели {week}</p>
      <p className="mt-1 text-xs font-semibold text-ink/52">2 дня отдыха: можно посчитать что-нибудь вокруг — ступеньки, машины, конфеты — или повторить любимые флеш-карты.</p>
    </div>
  );
}

function NextWeeksPreview({ weeks }) {
  if (!weeks.length) return null;
  return (
    <section className="mental-next-route">
      <div className="mental-next-route-head">
        <div>
          <h4>Дальше по программе</h4>
        </div>
        <span>Уроки готовятся</span>
      </div>
      <div className="mental-next-route-grid">
        {weeks.map(({ week, title }) => (
          <article key={week} className="bg-gradient-to-br from-brand-purple/12 to-brand-blue/5">
            <div><span>Неделя {week}</span></div>
            <h5>{title}</h5>
            <ul>
              {mentalDays.slice((week - 1) * DAYS_PER_WEEK + 1, week * DAYS_PER_WEEK + 1).map((day) => (
                <li key={day.n}>
                  <span><b>День {day.n}</b><em>{day.title}</em></span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

function WorkshopWeekBanner({ week, title, days, header, onReport }) {
  return (
    <div className={`mental-week-workshops mental-week-workshops-${week}`}>
      <div>
        <p>Неделя {week}</p>
        <h4 id={`mental-week-title-${week}`}>{title}</h4>
        <p className="mental-week-workshops-note">{header.intro}</p>
        <nav aria-label={`Дни недели ${week}`}>
          {days.map((day) => <a key={day.n} href={`#mental-day-${day.n}`}><span aria-hidden="true">{mentalWorkshopScenes[day.n].icon}</span> День {day.n}</a>)}
          <button type="button" onClick={() => onReport(week)}>Итог недели</button>
        </nav>
      </div>
      <Image src={`/images/mental/${header.file}`} alt="" width={1120} height={747} sizes="(max-width: 640px) 100vw, 40vw" />
    </div>
  );
}

function DaySection({ day, doneSet, unlocked, freeSlugs, onOpen, onLocked }) {
  const dayDone = day.lessons.filter((l) => doneSet.has(l.slug)).length;
  const guide = mentalDayGuides[day.n] ?? mentalDayGuides.default;
  const isWarmup = day.n === 0;

  return (
    <section className="mental-day-section">
      <div className="mental-day-head">
        <div>
          <p className="mental-day-number">
            {isWarmup ? 'Ступень 0 · для самых маленьких' : `День ${day.n}`}
          </p>
          <h4 className="mental-day-title">{day.title}</h4>
          <p className="mt-1 text-xs font-bold text-ink/46">
            {isWarmup ? 'необязательная разминка перед днём 1 — без абакуса' : 'короткие уроки — проходи по порядку'}
          </p>
        </div>
        <p className="text-sm font-extrabold text-ink/50">{dayDone}/{day.lessons.length} готово</p>
      </div>

      {guide && (
        <div className="mb-3 grid gap-2 rounded-2xl border border-white/75 bg-white/70 p-3 shadow-sm lg:grid-cols-2">
          <p className="text-[11px] font-semibold leading-5 text-ink/66"><span className="font-extrabold text-brand-blue">Зачем:</span> {guide.why}</p>
          <p className="text-[11px] font-semibold leading-5 text-ink/66"><span className="font-extrabold text-brand-green">Родителю:</span> {guide.parent}</p>
        </div>
      )}

      <div className="mental-lesson-grid">
        {day.lessons.map((l, index) => {
          const open = unlocked(l);
          const isDone = doneSet.has(l.slug);
          const kind = KIND_META[l.kind] ?? KIND_META.learn;
          return (
            <button
              key={l.slug}
              onClick={() => (open ? onOpen(l) : onLocked())}
              className={'mental-lesson-card ' + (open ? 'mental-lesson-card-open' : 'mental-lesson-card-locked')}
            >
              <div className="mental-lesson-visual">
                <LessonVisual lesson={l} />
                <span className="mental-lesson-index">{String(index + 1).padStart(2, '0')}</span>
                {freeSlugs?.has(l.slug) && <span className="mental-lesson-free">бесплатно</span>}
                {isDone && <span className="mental-lesson-done">✓</span>}
                {!open && <span className="mental-lesson-lock">🔒</span>}
              </div>
              <div className="mental-lesson-body">
                <span className={'mental-lesson-pill ' + kind.tone}>{kind.label}</span>
                <h5 className={open ? 'text-ink' : 'text-ink/48'}>{l.title}</h5>
                <p>{l.skill}</p>
                <span className={open ? 'text-brand-blue' : 'text-ink/40'}>{open ? (isDone ? 'Повторить урок ↗' : 'Открыть урок ↗') : 'Полный доступ'}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function MentalLessons({ hasSubscription = false, progressOwner }) {
  const [band, setBand] = useState('7-10');
  const [progress, setProgress] = useState(() => ({ done: new Set(), reviews: {} }));
  const [active, setActive] = useState(null);
  const [lessonRun, setLessonRun] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [reportWeek, setReportWeek] = useState(2);
  const progressRef = useRef(progress);
  const uploadQueue = useRef(Promise.resolve());
  const { done: doneSet, reviews } = progress;
  const doneKey = progressOwner ? `${STORAGE_DONE}:${progressOwner}` : STORAGE_DONE;
  const reviewKey = `${STORAGE_REVIEWS}:${progressOwner ?? 'guest'}`;

  const updateProgress = useCallback((next) => {
    progressRef.current = next;
    setProgress(next);
    saveProgress(doneKey, reviewKey, next);
  }, [doneKey, reviewKey]);

  const syncProgress = useCallback(({ done, reviews: mentalReviews }, selectedBand) => {
    uploadQueue.current = uploadQueue.current.then(() => fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction: 'mentalnaya-arifmetika', completedItems: [...done], meta: { mentalReviews, band: selectedBand } }),
    })).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      const savedBand = localStorage.getItem(STORAGE_BAND);
      if (savedBand && mentalAgeBands.some((b) => b.key === savedBand)) setBand(savedBand);
      const ids = JSON.parse(localStorage.getItem(doneKey) ?? localStorage.getItem(STORAGE_DONE) ?? '[]');
      const done = new Set(Array.isArray(ids) ? ids : []);
      let reviews = {};
      try {
        reviews = mergeMentalReviews(null, JSON.parse(localStorage.getItem(reviewKey) || '{}'));
      } catch {}
      updateProgress({ done, reviews });
    } catch {}
    fetch('/api/progress?direction=mentalnaya-arifmetika')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.authenticated) return;
        const remote = Array.isArray(data.progress?.completedItems) ? data.progress.completedItems : [];
        const remoteReviews = mergeMentalReviews(null, data.progress?.meta?.mentalReviews);
        const current = progressRef.current;
        const next = {
          done: new Set([...current.done, ...remote]),
          reviews: mergeMentalReviews(remoteReviews, current.reviews),
        };
        updateProgress(next);
        if (next.done.size > remote.length || Object.entries(next.reviews).some(([slug, review]) => remoteReviews[slug] !== review)) syncProgress(next);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [doneKey, reviewKey, syncProgress, updateProgress]);

  function selectBand(key) {
    reachGoal('mental_age_select', { age_band: key });
    setBand(key);
    try {
      localStorage.setItem(STORAGE_BAND, key);
    } catch {}
  }

  function markDone(slug, result, signature) {
    reachGoal('mental_lesson_complete', { lesson: slug, age_band: band });
    const current = progressRef.current;
    const review = result ? `${Date.now()}:${result}${signature ? `:${signature}` : ''}` : '';
    const updates = { [slug]: review };
    if (active?.slug === slug && active.comparison?.phase === 'before') updates[firstMentalReviewKey(slug)] = review;
    const next = {
      done: new Set([...current.done, slug]),
      reviews: review ? mergeMentalReviews(current.reviews, updates) : current.reviews,
    };
    updateProgress(next);
    syncProgress(next, band);
  }

  const days = useMemo(() => mentalLessonsByDay(), []);
  const monthDaysDone = useMemo(() => mentalMonthDaysDone(days, doneSet), [days, doneSet]);
  const daysByN = useMemo(() => new Map(days.map((d) => [d.n, d])), [days]);
  const weeks = WEEK_TITLES.map((title, index) => ({
    week: index + 1, title, days: days.filter((day) => day.n > index * DAYS_PER_WEEK && day.n <= (index + 1) * DAYS_PER_WEEK),
  }));
  const publishedWeeks = weeks.filter((week) => week.days.length);
  const reportWeeks = publishedWeeks.filter(({ week }) => WORKSHOP_HEADERS[week]).map(({ week }) => week);
  const plannedWeeks = weeks.filter((week) => !week.days.length);
  const activeBand = mentalAgeBands.find((b) => b.key === band) ?? mentalAgeBands[1];
  // Бесплатный маршрут: 5 подготовительных уроков и 3 урока на абакусе.
  // Остальное (в т.ч. день 2 и дальше) — по подписке. Позиция важнее флага free в данных.
  const freeSlugs = useMemo(() => {
    const s = new Set();
    const d0 = daysByN.get(0);
    d0?.lessons.slice(0, 5).forEach((lesson) => s.add(lesson.slug));
    const d1 = daysByN.get(1);
    d1?.lessons.slice(0, 3).forEach((lesson) => s.add(lesson.slug));
    return s;
  }, [daysByN]);
  const unlocked = (l) => freeSlugs.has(l.slug) || hasSubscription;
  const orderedLessons = useMemo(() => days.flatMap((d) => d.lessons), [days]);
  const formulaProgress = useMemo(() => summarizeFormulaPractice(orderedLessons, reviews), [orderedLessons, reviews]);
  const flashPace = useMemo(() => flashPaceFor(orderedLessons, reviews), [orderedLessons, reviews]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const playable = useMemo(() => orderedLessons.filter(unlocked), [orderedLessons, hasSubscription]);
  const doneCount = orderedLessons.filter((l) => doneSet.has(l.slug)).length;
  const percent = orderedLessons.length ? Math.round((doneCount / orderedLessons.length) * 100) : 0;

  function nextAfter(lesson) {
    const idx = playable.findIndex((l) => l.slug === lesson.slug);
    if (idx < 0) return undefined;
    const later = playable.slice(idx + 1);
    if (lesson.reviewSignature && !lesson.core) return later.find((item) => item.day === lesson.day && !item.core);
    return later.find((item) => !item.reviewSignature || item.core);
  }

  function openWeekReport(week) {
    setActive(null);
    setReportWeek(week);
    setShowReport(true);
    document.getElementById('mental-lessons-start')?.scrollIntoView({ behavior: 'smooth' });
  }

  function goSubscribe() {
    reachGoal('mental_paywall_click', { source: 'lesson_map', age_band: band });
    document.getElementById('podpiska')?.scrollIntoView({ behavior: 'smooth' });
  }

  function openLesson(lesson) {
    reachGoal('mental_lesson_start', { lesson: lesson.slug, age_band: band, free: freeSlugs.has(lesson.slug) });
    const recent = lesson.day === 16 && lesson.warmupSize
      ? summarizeFormulaPractice(daysByN.get(16).lessons.filter((item) => item.comparison), reviews) : {};
    setActive(selectWarmup(lesson, { ...formulaProgress, ...recent }));
  }

  return (
    <div>
      <div className="mental-age-tabs">
        {mentalAgeBands.map((b) => {
          const on = b.key === band;
          return (
            <button
              key={b.key}
              type="button"
              aria-pressed={on}
              onClick={() => selectBand(b.key)}
              className={'mental-age-tab ' + (on ? 'mental-age-tab-active' : '')}
            >
              <span className={'mental-age-choice ' + (on ? 'mental-age-choice-active' : '')}>{on ? '✓ Выбрано' : 'Выбрать'}</span>
              <p className="mental-age-tag">{b.tag}</p>
              <p className="mental-age-label">{b.label}</p>
              <p className="mt-1 text-sm font-semibold leading-5 text-ink/56">{b.note}</p>
            </button>
          );
        })}
      </div>

      <div key={band} className="mental-age-confirm animate-rise" aria-live="polite">
        <span className="mental-age-confirm-icon" aria-hidden="true">✓</span>
        <div className="min-w-0 flex-1">
          <p className="mental-age-confirm-kicker">Режим выбран</p>
          <p className="mental-age-confirm-title">{activeBand.tag} · {activeBand.label}</p>
          <p className="mental-age-confirm-note">{activeBand.note}. Карточки и темп заданий уже переключены.</p>
        </div>
        <button type="button" onClick={() => document.getElementById('mental-lessons-start')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="mental-age-confirm-action">
          Перейти к занятиям ↓
        </button>
      </div>

      <MonthRoadmap readyDays={days.filter((d) => d.n >= 1).length} />

      <div className="mental-course-overview">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="section-kicker">Путь счетовода · {activeBand.label}</p>
            <h3 className="mt-2 font-display text-2xl font-extrabold text-ink">От первой бусины к счёту в уме</h3>
            <p className="mt-2 max-w-2xl text-sm font-semibold leading-6 text-ink/60">
              Сейчас доступны {days.filter((day) => day.n > 0).length} учебных дней. В каждом дне 10 игровых миссий. Перед стартом можно пройти 10 необязательных разминок «Ступени 0».
            </p>
            <p className="mt-2 max-w-2xl rounded-xl bg-brand-blue/8 px-3 py-2 text-xs font-bold leading-5 text-brand-blue">
              💡 {activeBand.hint}
            </p>
          </div>
          <div className="min-w-[180px] rounded-2xl bg-cream/80 px-4 py-3">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/42">Прогресс</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{doneCount}/{orderedLessons.length}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-brand-green transition-all" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div id="mental-lessons-start" className="mt-6 scroll-mt-28">
        <div className="flex flex-wrap gap-2" aria-label="Разделы курса">
          <button type="button" aria-pressed={!showReport} onClick={() => setShowReport(false)} className="rounded-xl border border-brand-blue/20 bg-white px-4 py-2 text-sm font-extrabold text-ink aria-pressed:border-brand-blue aria-pressed:bg-brand-blue/10">Карта уроков</button>
          <button type="button" aria-pressed={showReport} onClick={() => setShowReport(true)} className="rounded-xl border border-brand-blue/20 bg-white px-4 py-2 text-sm font-extrabold text-ink aria-pressed:border-brand-blue aria-pressed:bg-brand-blue/10">Итог для родителей</button>
        </div>
        {showReport ? (
          <MentalParentReport
            days={weeks[reportWeek - 1].days}
            week={reportWeek}
            availableWeeks={reportWeeks}
            onWeekChange={setReportWeek}
            reviews={reviews}
            doneSet={doneSet}
            onRepeat={(lesson) => unlocked(lesson) ? openLesson(lesson) : goSubscribe()}
          />
        ) : (
          <div className="mental-days-list">
            <nav aria-label="Недели курса" className="flex flex-wrap gap-2">
              {publishedWeeks.map(({ week }) => (
                <a key={week} href={`#mental-week-${week}`} className="rounded-xl bg-brand-blue/10 px-4 py-2 text-sm font-extrabold text-brand-blue hover:bg-brand-blue/15">Неделя {week} ↓</a>
              ))}
            </nav>
            {daysByN.has(0) && (
              <DaySection
                day={daysByN.get(0)}
                doneSet={doneSet}
                unlocked={unlocked}
                freeSlugs={freeSlugs}
                onOpen={openLesson}
                onLocked={goSubscribe}
              />
            )}
            {publishedWeeks.map(({ week, title, days }) => (
              <section id={`mental-week-${week}`} key={week} className="scroll-mt-28 space-y-6" aria-labelledby={`mental-week-title-${week}`}>
                {WORKSHOP_HEADERS[week] ? (
                  <WorkshopWeekBanner week={week} title={title} days={days} header={WORKSHOP_HEADERS[week]} onReport={openWeekReport} />
                ) : <h4 id={`mental-week-title-${week}`} className="font-display text-xl font-extrabold text-ink sm:text-2xl">Неделя {week} · {title}</h4>}
                {days.map((day) => mentalWorkshopScenes[day.n] ? (
                  <MentalWorkshopDay
                    key={day.n}
                    day={day}
                    scene={mentalWorkshopScenes[day.n]}
                    guide={mentalDayGuides[day.n]}
                    doneSet={doneSet}
                    unlocked={unlocked}
                    openLesson={openLesson}
                    onLocked={goSubscribe}
                  />
                ) : (
                  <DaySection
                    key={day.n}
                    day={day}
                    doneSet={doneSet}
                    unlocked={unlocked}
                    freeSlugs={freeSlugs}
                    onOpen={openLesson}
                    onLocked={goSubscribe}
                  />
                ))}
                {week < weeks.length && <WeekendPause week={week} />}
              </section>
            ))}
            <NextWeeksPreview weeks={plannedWeeks} />
          </div>
        )}
      </div>

      {active && (
        <MentalLessonPlayer
          key={`${active.slug}-${lessonRun}`}
          lesson={active}
          nextLesson={nextAfter(active)}
          paceFactor={activeBand.paceFactor * (active.reviewSignature ? flashPace : 1)}
          onComplete={markDone}
          onRepeat={() => setLessonRun((run) => run + 1)}
          monthProgress={{ done: monthDaysDone, total: MONTH_DAYS }}
          onSeeReport={(week = Math.ceil(active.day / DAYS_PER_WEEK)) => openWeekReport(week)}
          onNext={() => { const next = nextAfter(active); if (next) openLesson(next); }}
          onClose={() => setActive(null)}
          showUpgrade={!hasSubscription && !nextAfter(active)}
        />
      )}
    </div>
  );
}
