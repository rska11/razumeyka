import { notFound } from 'next/navigation';
import { isReadingReviewEnabled } from '@/lib/speed-reading-access';
import '../pilot.css';

export const metadata = {
  title: 'Скорочтение · проверка первой недели',
  robots: { index: false, follow: false },
};

export default async function ReadingReviewPage({ searchParams }) {
  if (!isReadingReviewEnabled()) notFound();

  const [{ weekOneReview }, { SpeedReadingPilot }] = await Promise.all([
    import('@/data/speed-reading-week-one.js'),
    import('@/components/speed-reading/SpeedReadingPilot.jsx'),
  ]);
  const { lesson, grade } = await searchParams;
  return <SpeedReadingPilot continuation={weekOneReview} preview entry={{ lesson, grade }} />;
}
