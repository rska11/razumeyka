import { notFound } from 'next/navigation';
import { isReadingReviewEnabled } from '@/lib/speed-reading-access';
import '../pilot.css';

export const metadata = {
  title: 'Скорочтение · проверка первой недели',
  robots: { index: false, follow: false },
};

export default async function ReadingReviewPage() {
  if (!isReadingReviewEnabled()) notFound();

  const [{ weekOneReview }, { SpeedReadingPilot }] = await Promise.all([
    import('@/data/speed-reading-week-one.js'),
    import('@/components/speed-reading/SpeedReadingPilot.jsx'),
  ]);
  return <SpeedReadingPilot continuation={weekOneReview} preview />;
}
