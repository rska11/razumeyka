'use client';

import Link from 'next/link';
import { Icon } from './Icon.jsx';
import { directionsData } from '../data/directions.js';
import { READY_DIRECTIONS } from '../data/launch.js';
import { WaitlistForm } from './WaitlistForm.jsx';

const directionBySlug = new Map(directionsData.map((direction) => [direction.slug, direction]));

const READY_SLUGS = READY_DIRECTIONS;

const cardOrder = [
  'right-brain-drawing',
  'mental-arithmetic',
  'podgotovka-k-shkole',
  'speed-reading',
  'languages',
  'intuition',
];

const customDirections = {
  'podgotovka-k-shkole': {
    slug: 'podgotovka-k-shkole',
    href: '/podgotovka-k-shkole',
    title: 'Подготовка к школе',
    offer: 'Чтение, счёт, внимание и усидчивость — мягкий вход в первый класс без перегруза.',
    image: '/images/teacher-session.webp',
    icon: 'book',
    metric: 'готовность к школе',
    gradient: 'from-brand-purple via-brand-pink to-brand-orange',
    accentText: 'text-brand-purple',
    chips: ['5–7 лет', 'внимание', 'первый класс'],
  },
};

const directionCopy = {
  'right-brain-drawing': {
    title: 'Правополушарное рисование',
    text: 'Ребёнок рисует по шагам, подключает вторую руку, развивает образное мышление и видит красивый результат уже на старте.',
    chips: ['3–4', '5–7', '8–10+'],
    gradient: 'from-brand-pink via-brand-purple to-brand-yellow',
    cta: 'Попробовать рисование',
    demo: '#uroki',
    tone: 'home-action-orange',
    eyebrow: 'Творчество',
  },
  'mental-arithmetic': {
    title: 'Ментальная арифметика',
    text: 'Абакус помогает видеть число как образ, а отдельный тренажёр ведёт от смысла умножения к уверенному знанию таблицы.',
    chips: ['устный счёт', 'умножение', 'память'],
    gradient: 'from-brand-blue via-brand-cyan to-brand-orange',
    cta: 'Попробовать ментальную арифметику',
    demo: '#uroki',
    tone: 'home-action-lime',
    eyebrow: 'Счёт и внимание',
  },
  'speed-reading': {
    title: 'Скорочтение',
    text: 'Тренируем скорость чтения, понимание текста и привычку не теряться перед большим объёмом информации.',
    chips: ['чтение', 'смысл', 'память'],
    gradient: 'from-brand-orange via-brand-yellow to-brand-blue',
  },
  languages: {
    title: 'Языки',
    text: 'Один языковой раздел: внутри можно выбрать английский для речи или русский для грамотности.',
    chips: ['английский', 'русский', 'речь'],
    gradient: 'from-brand-green via-brand-cyan to-brand-blue',
    sublinks: [
      { label: 'Английский', href: '/english-for-kids' },
      { label: 'Русский', href: '/russkiy-yazyk-dlya-detey' },
    ],
  },
  intuition: {
    title: 'Интуиция',
    text: 'Игры на наблюдательность, детали и спокойную уверенность помогают ребёнку быстрее замечать связи.',
    chips: ['детали', 'решения', 'образность'],
    gradient: 'from-brand-cyan via-brand-green to-brand-blue',
  },
  'podgotovka-k-shkole': {
    title: 'Подготовка к школе',
    text: 'Собираем базу перед первым классом: внимание, счёт, чтение, уверенность и привычку заниматься спокойно.',
    chips: ['5–7 лет', 'счёт', 'чтение'],
    gradient: 'from-brand-purple via-brand-pink to-brand-orange',
    cta: 'Попробовать подготовку к школе',
    demo: '#quick-demo',
    tone: 'home-action-orange',
    eyebrow: '5–7 лет',
  },
};

const directionCards = cardOrder
  .map((slug) => {
    const base = directionBySlug.get(slug) ?? customDirections[slug];
    if (!base) return null;
    const copy = directionCopy[slug] ?? {};
    const isReady = READY_SLUGS.has(slug);
    const href = base.href ?? `/${base.slug}`;

    return {
      ...base,
      demoHref: `${href}${copy.demo ?? ''}`,
      displayTitle: copy.title ?? base.title,
      displayText: copy.text ?? base.offer,
      chips: copy.chips ?? base.chips ?? [],
      gradient: copy.gradient ?? base.gradient,
      cta: copy.cta ?? 'Открыть направление',
      tone: copy.tone,
      eyebrow: copy.eyebrow,
      sublinks: copy.sublinks ?? [],
      isReady,
    };
  })
  .filter(Boolean);

const readyCards = directionCards.filter((direction) => direction.isReady);

export function Directions() {
  return (
    <section id="programs" className="presentation-slide bg-cream">
      <div className="pointer-events-none absolute -left-24 top-12 h-96 w-96 rounded-full bg-brand-blue/18 blur-3xl" />
      <div className="pointer-events-none absolute bottom-10 right-[-8rem] h-96 w-96 rounded-full bg-brand-pink/18 blur-3xl" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-yellow/12 blur-3xl" />

      <div className="container-pad relative">
        <div className="mx-auto max-w-4xl text-center">
          <span className="comic-label">все направления</span>
          <h2 className="display-title mx-auto mt-5 max-w-4xl text-[2.35rem] sm:text-5xl lg:text-[3.85rem]">
            Три курса уже открыты для занятий
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg font-semibold leading-8 text-ink/64">
            Первые уроки рисования, ментальной арифметики и подготовки к школе доступны бесплатно. Скорочтение, языки и интуиция пока в разработке.
          </p>
          <div id="free-lessons" className="mx-auto mt-8 grid max-w-4xl scroll-mt-[124px] gap-3 text-left sm:grid-cols-3">
            {readyCards.map((course) => (
              <Link
                key={course.slug}
                href={course.demoHref}
                className={`home-action ${course.tone} group/course min-h-[88px] gap-3 rounded-[24px] p-4 text-left`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink/10 sm:max-lg:hidden">
                  <Icon name={course.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-black uppercase tracking-[0.14em] opacity-65">{course.eyebrow}</span>
                  <span className="mt-1 block text-sm font-black leading-5">{course.cta}</span>
                </span>
                <Icon name="arrow" className="h-4 w-4 shrink-0 transition-transform group-hover/course:translate-x-1" />
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-10 grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {directionCards.map((direction) => {
            const CardBody = direction.isReady ? Link : 'div';
            return (
              <article
                key={direction.slug}
                className={`group relative flex overflow-hidden rounded-[32px] border p-4 shadow-luxe backdrop-blur-xl transition duration-300 hover:-translate-y-1.5 hover:shadow-color focus-within:ring-2 focus-within:ring-ink ${
                  direction.isReady
                    ? 'border-white/80 bg-white/88 hover:bg-white'
                    : 'border-white/72 bg-white/68 hover:bg-white/78'
                }`}
              >
                <div className={`pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-gradient-to-br ${direction.gradient} opacity-18 blur-2xl transition duration-500 group-hover:scale-125 group-hover:opacity-28`} />
                <CardBody
                  {...(direction.isReady ? { href: direction.demoHref, 'aria-label': direction.cta } : {})}
                  className="relative flex w-full flex-col rounded-[24px] focus-visible:outline-none"
                >
                  <div className="relative h-44 overflow-hidden rounded-[24px] bg-night shadow-card">
                    <img
                      src={direction.image}
                      loading="lazy"
                      decoding="async"
                      alt={`${direction.displayTitle}: направление платформы «Знайтон»`}
                      className={`h-full w-full object-cover transition duration-700 group-hover:scale-[1.05] ${direction.isReady ? '' : 'saturate-[0.82]'}`}
                    />
                    <div className={`absolute inset-0 bg-gradient-to-t ${direction.gradient} opacity-24 mix-blend-multiply`} />
                    <div className="absolute inset-0 bg-gradient-to-t from-night/62 via-transparent to-white/8" />
                    <div className="absolute left-4 top-4 flex h-12 w-12 items-center justify-center rounded-[18px] bg-white/92 text-ink shadow-luxe backdrop-blur-xl">
                      <Icon name={direction.icon} className="h-6 w-6" />
                    </div>
                    <span className={`absolute bottom-4 left-4 rounded-full border px-3 py-1.5 text-[0.68rem] font-extrabold uppercase tracking-[0.16em] shadow-sm backdrop-blur-xl ${
                      direction.isReady
                        ? 'border-white/30 bg-white/84 text-ink'
                        : 'border-brand-orange/30 bg-cream text-ink'
                    }`}>
                      {direction.isReady ? 'уже открыто' : 'в разработке'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col px-1 pb-1 pt-5">
                    <h3 className="font-display text-[1.55rem] font-extrabold leading-tight tracking-[-0.02em] text-ink">
                      {direction.displayTitle}
                    </h3>

                    <p className="mt-4 min-h-[5rem] text-[0.98rem] font-semibold leading-7 text-ink/64">
                      {direction.displayText}
                    </p>

                    <div className="mb-5 mt-5 flex min-h-[2rem] flex-wrap gap-2">
                      {direction.chips.map((chip) => (
                        <span key={chip} className="rounded-full border border-ink/8 bg-ink/5 px-3 py-1.5 text-xs font-extrabold text-ink/62">
                          {chip}
                        </span>
                      ))}
                    </div>

                    {!direction.isReady && direction.sublinks.length > 0 && (
                      <div className="mb-5 grid grid-cols-2 gap-2">
                        {direction.sublinks.map((link) => (
                          <Link key={link.href} href={link.href} className="home-action home-action-lime px-2 text-xs">
                            {link.label}
                          </Link>
                        ))}
                      </div>
                    )}

                    {direction.isReady ? (
                      <span
                        className={`home-action ${direction.tone} mt-auto group-hover:-translate-y-0.5`}
                      >
                        {direction.cta}
                        <Icon name="arrow" className="h-4 w-4" />
                      </span>
                    ) : (
                      <div className="mt-auto rounded-[24px] border border-brand-orange/20 bg-gradient-to-br from-brand-orange/12 via-white/78 to-brand-yellow/16 p-4 shadow-card">
                        <WaitlistForm direction={direction.slug} source="card" compact />
                      </div>
                    )}
                  </div>
                </CardBody>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
