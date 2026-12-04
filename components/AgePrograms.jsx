
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ageGroups } from '../data/content.js';
import { directionsData } from '../data/directions.js';
import { Icon } from './Icon.jsx';

const directionPaths = new Map(directionsData.map((direction) => [direction.title, direction.href ?? '/' + direction.slug]));
directionPaths.set('Подготовка к школе', '/podgotovka-k-shkole');

export function AgePrograms() {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = ageGroups[activeIndex];

  return (
    <section id="age" className="home-section home-age" aria-labelledby="home-age-title">
      <div className="home-shell home-age-grid">
        <div className="home-age-decoration" aria-hidden="true">
          <span className="home-margin-orbit" />
        </div>
        <div>
          <p className="home-eyebrow"><Icon name="calendar" /> По возрасту</p>
          <h2 id="home-age-title" className="home-title">Занятия растут вместе с ребёнком</h2>
          <p className="home-section-description">Выберите возраст и посмотрите, с каких занятий лучше начать.</p>
          <div className="home-age-options" role="group" aria-label="Возраст ребёнка">
            {ageGroups.map((group, index) => (
              <button
                key={group.id}
                type="button"
                aria-pressed={activeIndex === index}
                aria-controls="home-age-content"
                onClick={() => setActiveIndex(index)}
              >
                {group.label}
              </button>
            ))}
          </div>
        </div>
        <div id="home-age-content" className="home-age-panel" aria-live="polite">
          <div className="home-age-panel-top">
            <span>{active.eyebrow}</span>
            <span><Icon name="clock" /> {active.stat}</span>
          </div>
          <h3>{active.headline}</h3>
          <p>{active.description}</p>
          <ul className="home-age-outcomes">
            {active.outcomes.map((outcome) => <li key={outcome}><Icon name="check" />{outcome}</li>)}
          </ul>
          <div className="home-age-links">
            {active.programs.map((title) => {
              const href = directionPaths.get(title);
              return href ? <Link key={title} href={href}>{title}<Icon name="arrow" /></Link> : <span key={title}>{title}</span>;
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
