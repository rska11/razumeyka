import { getAuthSession } from '@/lib/auth';
import { hasActiveAccess } from '@/lib/subscription';

export async function getReadingAccess() {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  return { signedIn: Boolean(userId), canContinue: userId ? await hasActiveAccess(userId, 'speed-reading') : false };
}

export function isReadingReviewEnabled() {
  return process.env.NODE_ENV === 'development' && process.env.SPEED_READING_LOCAL_REVIEW === '1';
}
