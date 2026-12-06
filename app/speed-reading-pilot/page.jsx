import { SpeedReadingPilot } from '@/components/speed-reading/SpeedReadingPilot.jsx';
import { speedReadingPilot } from '@/data/speed-reading-pilot.js';
import { Header } from '@/components/Header.jsx';
import { Footer } from '@/components/Footer.jsx';
import { getReadingAccess } from '@/lib/speed-reading-access';
import './pilot.css';

export const metadata = {
  title: speedReadingPilot.title,
  description: 'Агентство юных сыщиков для детей 7–9 лет. Три бесплатных урока со сквозной историей, тренажёрами и замером темпа чтения вслух.',
  robots: { index: false, follow: false },
};

export default async function SpeedReadingPilotPage({ searchParams }) {
  const [{ canContinue, signedIn }, { lesson, grade }] = await Promise.all([getReadingAccess(), searchParams]);
  const continuation = canContinue
    ? (await import('@/data/speed-reading-week-one.js')).weekOneReview : undefined;
  const directLesson = typeof lesson === 'string' && (canContinue ? /^[1-5]$/ : /^[1-3]$/).test(lesson);
  return (
    <>
      {!directLesson && <Header focused primaryHref="#uroki" primaryLabel="К урокам" />}
      <SpeedReadingPilot continuation={continuation} signedIn={signedIn} entry={{ lesson, grade }} />
      <Footer />
    </>
  );
}
