
import Image from 'next/image';
import Link from 'next/link';
import { AgePrograms } from '@/components/AgePrograms.jsx';
import { Directions } from '@/components/Directions.jsx';
import { FAQ } from '@/components/FAQ.jsx';
import { faqItems } from '@/data/faq.js';
import { FinalCTA } from '@/components/FinalCTA.jsx';
import { Footer } from '@/components/Footer.jsx';
import { Header } from '@/components/Header.jsx';
import { Hero } from '@/components/Hero.jsx';
import { Icon } from '@/components/Icon.jsx';
import { QuizAI } from '@/components/QuizAI.jsx';
import { Results } from '@/components/Results.jsx';
import { StickyMobileCTA } from '@/components/StickyMobileCTA.jsx';
import { canonical } from '@/lib/seo';
import './home.css';

export const metadata = {
  alternates: canonical('/'),
};

const games = [
  {
    href: '/igry?game=mental',
    title: 'Звёздный абакус',
    age: '4–10 лет',
    description: 'Решай примеры на абакусе и проведи космический корабль через восемь миссий.',
    image: '/images/games/mental-home-preview.webp',
    tone: 'space',
    button: 'violet',
  },
  {
    href: '/igry?game=most',
    title: 'Мост через реку',
    age: '5–7 лет',
    description: 'Помоги лисёнку Искре выбрать следующий камень и перебраться на другой берег.',
    image: '/images/games/bridge/bridge-day-v2.webp',
    tone: 'river',
    button: 'lime',
  },
];

function HomeGames() {
  return (
    <section id="games" className="home-section home-games" aria-labelledby="home-games-title">
      <div className="home-shell">
        <div className="home-games-panel">
          <div className="home-games-decoration" aria-hidden="true">
            <span className="home-margin-orbit" />
            <span className="home-spark" />
          </div>
          <div className="home-section-intro">
            <div>
              <p className="home-eyebrow"><Icon name="gamepad" /> Игровой зал</p>
              <h2 id="home-games-title" className="home-title">Готов к приключениям?</h2>
            </div>
            <Link href="/igry" className="home-action home-action-glass">
              Все игры <span className="home-action-icon"><Icon name="arrow" /></span>
            </Link>
          </div>
          <div className="home-game-grid">
            {games.map((game) => (
              <Link key={game.href} href={game.href} className={'home-game home-game-' + game.tone}>
                <div className="home-game-image">
                  <Image src={game.image} alt="" fill sizes="(min-width: 1300px) 570px, (min-width: 700px) 44vw, 90vw" />
                  <span>{game.age}</span>
                </div>
                <div className="home-game-body">
                  <h3>{game.title}</h3>
                  <p>{game.description}</p>
                  <span className={'home-action home-action-' + game.button}>Играть бесплатно <Icon name="arrow" /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="home-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'EducationalOrganization',
            name: 'Знайтон',
            alternateName: 'Онлайн-платформа «Знайтон»',
            url: 'https://znayton.ru',
            description: 'Онлайн-платформа для развития детей от 3 лет. Открытые курсы: правополушарное рисование, ментальная арифметика и подготовка к школе.',
            logo: 'https://znayton.ru/images/logo.png',
            email: 'znayton@genpic.ai',
            areaServed: 'RU',
            audience: { '@type': 'EducationalAudience', educationalRole: 'student' },
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqItems.map((item) => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a },
            })),
          }),
        }}
      />
      <Header home primaryHref="#free-lessons" />
      <main className="home-main">
        <Hero />
        <Directions />
        <HomeGames />
        <AgePrograms />
        <QuizAI />
        <Results />
        <FAQ />
        <FinalCTA />
      </main>
      <Footer home />
      <StickyMobileCTA />
    </div>
  );
}
