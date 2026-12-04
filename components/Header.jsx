'use client';

import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { Logo } from './Logo.jsx';
import { AccountButton } from './auth/AccountButton.jsx';
import { reachGoal } from '@/lib/metrika';

const nav = [
  ['Возраст', '/#age'],
  ['Направления', '/#programs'],
  ['Игры', '/igry'],
  ['Результаты', '/#results'],
  ['Тарифы', '/tarify'],

  ['Блог', '/blog'],
];

export function Header({ primaryHref = '/#programs', primaryLabel = 'Начать бесплатно', primaryGoal = '', focused = false, home = false }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const primaryClass = home ? 'home-action home-action-orange' : 'primary-btn';
  const mobileClass = home ? 'xl:hidden' : 'lg:hidden';

  function closeMenu() {
    setIsMenuOpen(false);
  }

  return (
    <header className={`fixed inset-x-0 top-0 z-50 px-3 pt-4 sm:px-6 sm:pt-5 ${home ? 'home-header' : ''}`}>
      <div className={`mx-auto flex min-h-[96px] max-w-[1380px] items-center justify-between gap-3 rounded-[8px] border border-white/70 bg-porcelain/86 px-5 py-4 shadow-color backdrop-blur-2xl sm:px-7 lg:px-8 ${home ? '' : 'sm:gap-6'}`}>
        <a href="/" className="flex items-center pr-2" aria-label="Знайтон — на главную">
          <Logo />
        </a>

        <nav className={`hidden ${focused ? '' : home ? 'xl:flex' : 'lg:flex'} items-center rounded-full border border-ink/8 bg-white/58 p-1.5 font-extrabold text-ink/62 shadow-sm ${home ? 'gap-1 text-sm' : 'gap-2 text-base xl:gap-3'}`}>
          {nav.map(([item, href]) => (
            <a key={item} href={home && href === '/igry' ? '#games' : href} className={`rounded-full py-3 transition hover:scale-[1.03] hover:bg-forest-900 hover:text-porcelain ${home ? 'px-3' : 'px-5'}`}>
              {item}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <AccountButton className={home ? 'hidden xl:inline-flex xl:!px-4' : 'hidden lg:inline-flex'} />
          <a href={primaryHref} onClick={() => primaryGoal && reachGoal(primaryGoal, { source: 'header' })} className={`${primaryClass} hidden min-h-[54px] whitespace-nowrap py-3 text-base shadow-color md:inline-flex ${home ? 'home-header-cta' : 'px-7 hover:scale-105'}`}>
            {primaryLabel}
            {home ? <span className="home-action-icon"><Icon name="arrow" /></span> : <Icon name="arrow" className="relative h-5 w-5" />}
          </a>
          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className={`flex h-12 w-12 items-center justify-center rounded-[8px] border border-ink/10 bg-white/80 text-ink shadow-sm transition hover:bg-white ${mobileClass}`}
            aria-label={isMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={isMenuOpen}
          >
            {isMenuOpen ? (
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <div className={`mx-auto mt-2 max-h-[calc(100dvh-132px)] max-w-[1380px] overflow-y-auto rounded-[8px] border border-white/70 bg-porcelain/96 shadow-color backdrop-blur-2xl ${mobileClass}`}>
          <nav className="flex flex-col gap-1 p-4">
            {!focused && nav.map(([item, href]) => (
              <a
                key={item}
                href={home && href === '/igry' ? '#games' : href}
                onClick={closeMenu}
                className="flex items-center rounded-[8px] px-4 py-3.5 text-base font-extrabold text-ink/72 transition hover:bg-white/80 hover:text-ink"
              >
                {item}
              </a>
            ))}
            <a
              href={primaryHref}
              onClick={() => {
                primaryGoal && reachGoal(primaryGoal, { source: 'mobile_menu' });
                closeMenu();
              }}
              className={`${primaryClass} mt-3 justify-center`}
            >
              {primaryLabel}
              <Icon name="arrow" className="relative h-5 w-5" />
            </a>
            <AccountButton className="mt-2 justify-center" />
          </nav>
        </div>
      )}
    </header>
  );
}
