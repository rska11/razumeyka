import { SpeedReadingPilot } from '@/components/speed-reading/SpeedReadingPilot.jsx';
import { speedReadingPilot } from '@/data/speed-reading-pilot.js';
import { Header } from '@/components/Header.jsx';
import { Footer } from '@/components/Footer.jsx';
import './pilot.css';

export const metadata = {
  title: speedReadingPilot.title,
  description: 'Агентство юных сыщиков для детей 7–9 лет. Три бесплатных урока со сквозной историей, тренажёрами и замером темпа чтения вслух.',
  robots: { index: false, follow: false },
};

export default function SpeedReadingPilotPage() {
  return (
    <>
      <Header focused primaryHref="#uroki" primaryLabel="К урокам" />
      <SpeedReadingPilot />
      <Footer />
    </>
  );
}
