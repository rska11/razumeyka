
import Image from 'next/image';
import Link from 'next/link';
import { directionsData } from '../data/directions.js';
import { isDirectionReady } from '../data/launch.js';
import { Icon } from './Icon.jsx';
import { WaitlistForm } from './WaitlistForm.jsx';

const courses = [
  {
    slug: 'right-brain-drawing',
    description: 'Рисуем по шагам, пробуем работать двумя руками и собираем собственное портфолио.',
    age: 'От 3 лет',
    href: '/risovanie#uroki',
    action: 'Попробовать рисование',
    tone: 'peach',
    button: 'orange',
  },
  {
    slug: 'mental-arithmetic',
    description: 'Осваиваем абакус, тренируем устный счёт и разбираемся, как устроено умножение.',
    age: '4–10 лет',
    href: '/mentalnaya-arifmetika#uroki',
    action: 'Попробовать арифметику',
    tone: 'lime',
    button: 'lime',
  },
  {
    title: 'Подготовка к школе',
    slug: 'podgotovka-k-shkole',
    description: 'Читаем, считаем, пишем и учимся доводить задания до конца через игровые миссии.',
    age: '5–7 лет',
    image: '/images/teacher-session.webp',
    href: '/podgotovka-k-shkole#quick-demo',
    icon: 'book',
    action: 'Попробовать подготовку',
    tone: 'violet',
    button: 'violet',
  },
  {
    slug: 'speed-reading',
    description: 'Читаем детективные истории, ищем улики и проверяем, что поняли. Три урока бесплатно.',
    age: '1–3 классы',
    action: 'Попробовать скорочтение',
    tone: 'peach',
    button: 'orange',
  },
  {
    slug: 'languages',
    description: 'Английский для общения и русский для грамотности.',
    links: [['Английский', '/english-for-kids'], ['Русский', '/russkiy-yazyk-dlya-detey']],
    tone: 'peach',
    button: 'orange',
  },
  {
    slug: 'intuition',
    description: 'Игры на наблюдательность и поиск связей.',
    links: [['О направлении', '/intuition']],
    tone: 'lime',
    button: 'lime',
  },
].map((course) => {
  const direction = directionsData.find((item) => item.slug === course.slug);
  const href = course.href ?? direction?.trialHref ?? direction?.href ?? '/' + course.slug;
  return {
    ...direction,
    ...course,
    href,
    links: course.links ?? [['О направлении', href.split('#')[0]]],
  };
});

const openCourses = courses.filter((course) => isDirectionReady(course.slug));
const futureCourses = courses.filter((course) => !isDirectionReady(course.slug));

export function Directions() {
  return (
    <section id="programs" className="home-section home-courses" aria-labelledby="home-courses-title">
      <div className="home-shell">
        <div className="home-course-decoration" aria-hidden="true">
          <span className="home-margin-orbit" />
          <span className="home-sticker home-margin-sticker" />
        </div>
        <div className="home-section-intro">
          <div>
            <p className="home-eyebrow"><Icon name="book" /> Открытые курсы</p>
            <h2 id="home-courses-title" className="home-title">У каждого свой<br className="home-desktop-break" /> любимый предмет</h2>
          </div>
          <p>Начните с того, что ребёнку уже интересно. Первые уроки каждого курса можно пройти бесплатно.</p>
        </div>

        <div id="free-lessons" className="home-course-grid">
          {openCourses.map((course) => (
            <article key={course.href} className={'home-course home-course-' + course.tone}>
              <div className="home-course-image">
                <Image src={course.image} alt="" fill sizes="(min-width: 1150px) 23vw, (min-width: 760px) 46vw, 92vw" />
                {course.age && <span className="home-course-age">{course.age}</span>}
                <span className="home-course-icon"><Icon name={course.icon} /></span>
              </div>
              <div className="home-course-body">
                <h3>{course.title}</h3>
                <p>{course.description}</p>
                <Link href={course.href} className={'home-action home-action-' + course.button}>
                  {course.action ?? 'Открыть курс'}<span className="home-action-icon"><Icon name="arrow" /></span>
                </Link>
              </div>
            </article>
          ))}
        </div>

        {futureCourses.length > 0 && <details className="home-upcoming">
          <summary>
            <span className="home-upcoming-icon"><Icon name="calendar" /></span>
            <span><strong>Курсы в разработке</strong><small>{futureCourses.map((course) => course.title).join(' · ')}</small></span>
            <Icon name="chevronDown" className="home-upcoming-arrow" />
          </summary>
          <div className="home-upcoming-grid">
            {futureCourses.map((course) => (
              <article key={course.slug}>
                <h3>{course.title}</h3>
                <p>{course.description}</p>
                <div className="home-upcoming-links">
                  {course.links.map(([label, href]) => <Link key={href} href={href}>{label} ↗</Link>)}
                </div>
                <WaitlistForm direction={course.slug} source="card" compact compactTone={course.button} />
              </article>
            ))}
          </div>
        </details>}
      </div>
    </section>
  );
}
