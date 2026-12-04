'use client';

import { Icon } from './Icon.jsx';
import { Logo } from './Logo.jsx';
import { openConsentSettings } from '@/lib/consent';

const navLinks = [
  ['Возраст', '/#age'],
  ['Направления', '/#programs'],
  ['Результаты', '/#results'],

  ['Блог', '/blog'],
  ['Тарифы', '/tarify'],
  ['Начать', '/#programs'],
];

const directions = [
  ['Ментальная арифметика', '/mentalnaya-arifmetika'],
  ['Тренажёр умножения', '/trenazher-umnozheniya'],
  ['Скорочтение', '/speed-reading'],
  ['Правополушарное рисование', '/risovanie'],
  ['Интуиция', '/intuition'],
  ['Языки', '/languages'],
  ['Подготовка к школе', '/podgotovka-k-shkole'],
  ['Английский для детей', '/english-for-kids'],
  ['Русский язык для детей', '/russkiy-yazyk-dlya-detey'],
];

export function Footer({ home = false }) {
  const year = new Date().getFullYear();

  return (
    <footer className={home ? 'home-footer' : 'bg-forest-900 text-porcelain'}>
      <div className={`container-pad py-14 sm:py-16 ${home ? 'pb-[calc(5.75rem+env(safe-area-inset-bottom))]' : ''}`}>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo theme="dark" />
            <p className="mt-5 max-w-xs text-sm font-medium leading-7 text-white/54">
              Онлайн-платформа для развития детей от 3 лет. Правополушарное рисование, ментальная арифметика и подготовка к школе.
            </p>
            <a
              href={home ? '#free-lessons' : '/#programs'}
              className={home ? 'home-action home-action-lime mt-6' : 'mt-6 inline-flex items-center gap-2 rounded-full bg-gold-300 px-5 py-3 text-sm font-extrabold text-forest-900 shadow-luxe transition hover:-translate-y-0.5 hover:bg-white'}
            >
              Начать бесплатно
              <Icon name="arrow" className="h-4 w-4" />
            </a>
          </div>

          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-white/38">Навигация</p>
            <ul className="mt-5 grid gap-3">
              {navLinks.map(([label, href]) => (
                <li key={label}>
                  <a href={href} className="text-sm font-bold text-white/62 transition hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-white/38">Направления</p>
            <ul className="mt-5 grid gap-3">
              {directions.map(([label, href]) => (
                <li key={label}>
                  <a href={href} className="text-sm font-bold text-white/62 transition hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-white/38">Контакты</p>
            <ul className="mt-5 grid gap-4">
              <li>
                <a
                  href="mailto:znayton@genpic.ai"
                  className="flex items-center gap-3 text-sm font-bold text-white/62 transition hover:text-white"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-gold-300">
                    <Icon name="mail" className="h-4 w-4" />
                  </span>
                  znayton@genpic.ai
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-white/38">
            © {year} Знайтон. Все права защищены.
          </p>
          <div className="flex flex-wrap gap-5">
            <a href="/privacy" className="text-sm font-bold text-white/38 transition hover:text-white">
              Политика конфиденциальности
            </a>
            <a href="/offer" className="text-sm font-bold text-white/38 transition hover:text-white">
              Публичная оферта
            </a>
            <a href="/cookies" className="text-sm font-bold text-white/38 transition hover:text-white">
              Использование cookie
            </a>
            {/* Отозвать/изменить согласие можно в любой момент — требование к информированному согласию. */}
            <button
              type="button"
              onClick={openConsentSettings}
              className="text-left text-sm font-bold text-white/38 underline decoration-white/20 underline-offset-4 transition hover:text-white"
            >
              Настройки cookie
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
