
import Image from 'next/image';
import { Icon } from './Icon.jsx';

const skills = [
  {
    icon: 'palette',
    title: 'Творить смелее',
    text: 'Рисовать по шагам, пробовать новые цвета и придумывать свои сюжеты.',
  },
  {
    icon: 'abacus',
    title: 'Увереннее считать',
    text: 'Разобраться в логике счёта и тренироваться с абакусом и без него.',
  },
  {
    icon: 'book',
    title: 'Готовиться к школе',
    text: 'Читать, писать, следовать инструкции и доводить задания до конца.',
  },
];

const steps = [
  ['screen', 'Откройте первый урок', 'Выберите курс и устройтесь поудобнее с телефоном, планшетом или компьютером.'],
  ['gamepad', 'Попробуйте задание', 'Ребёнок смотрит подсказки, выполняет задания и может вернуться к любому шагу.'],
  ['check', 'Замечайте прогресс', 'Работы, выполненные задания и достижения помогают видеть, что уже получается.'],
];

export function Results() {
  return (
    <section id="results" className="home-section home-results" aria-labelledby="home-results-title">
      <div className="home-shell">
        <div className="home-results-decoration" aria-hidden="true">
          <span className="home-sticker home-margin-sticker" />
          <span className="home-margin-orbit" />
        </div>
        <div className="home-results-grid">
          <div className="home-results-image">
            <Image src="/images/before-after-progress.webp" alt="" fill sizes="(min-width: 1100px) 600px, (min-width: 760px) 47vw, 94vw" />
          </div>
          <div className="home-results-copy">
            <p className="home-eyebrow"><Icon name="spark" /> Навыки на практике</p>
            <h2 id="home-results-title" className="home-title">Больше «у меня получилось»</h2>
            <ul className="home-skill-list">
              {skills.map((skill) => (
                <li key={skill.title}>
                  <span className="home-skill-icon"><Icon name={skill.icon} /></span>
                  <div><h3>{skill.title}</h3><p>{skill.text}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="home-lesson-flow">
          <h3>Как проходят занятия</h3>
          <ol>
            {steps.map(([icon, title, text]) => (
              <li key={title}>
                <span className="home-skill-icon"><Icon name={icon} /></span>
                <div><h4>{title}</h4><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
