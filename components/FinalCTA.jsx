
import Link from 'next/link';
import { Icon } from './Icon.jsx';

export function FinalCTA() {
  return (
    <section id="form" className="home-section home-final" aria-labelledby="home-final-title">
      <div className="home-shell">
        <div className="home-final-panel">
          <div className="home-final-decoration" aria-hidden="true">
            <span className="home-final-orbit" />
            <span className="home-final-orbit" />
            <span className="home-sticker home-sticker-oranges" />
            <span className="home-sticker home-sticker-cubes" />
            <span className="home-spark" />
          </div>
          <div className="home-final-copy">
            <h2 id="home-final-title" className="home-title">Первые уроки — бесплатно</h2>
            <p>Выберите занятие под интересы ребёнка. Полный доступ можно открыть позже на срок выбранного курса.</p>
            <div className="home-final-actions">
              <a href="#free-lessons" className="home-action home-action-orange">
                Открыть уроки <span className="home-action-icon"><Icon name="arrow" /></span>
              </a>
              <Link href="/tarify" className="home-action home-action-violet">Посмотреть тарифы</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
