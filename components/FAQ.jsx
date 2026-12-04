
'use client';

import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { faqItems } from '@/data/faq.js';

export function FAQ() {
  const [openIndex, setOpenIndex] = useState(null);

  return (
    <section className="home-section home-faq" aria-labelledby="home-faq-title">
      <div className="home-shell home-faq-grid">
        <div className="home-faq-copy">
          <h2 id="home-faq-title" className="home-title">Вопросы перед первым уроком</h2>
          <p className="home-section-description">
            Остались вопросы? <a href="mailto:znayton@genpic.ai">Напишите нам</a>.
          </p>
          <div className="home-faq-decoration" aria-hidden="true">
            <span className="home-margin-orbit" />
            <span className="home-sticker home-margin-sticker" />
          </div>
        </div>
        <div className="home-faq-list">
          {faqItems.map((item, index) => {
            const isOpen = openIndex === index;
            const answerId = 'home-faq-answer-' + index;
            return (
              <div className="home-faq-item" key={item.q}>
                <h3>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                  >
                    {item.q} <span><Icon name="chevronDown" /></span>
                  </button>
                </h3>
                <p id={answerId} hidden={!isOpen}>{item.a}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
