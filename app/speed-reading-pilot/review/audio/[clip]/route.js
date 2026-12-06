import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getReadingAccess, isReadingReviewEnabled } from '@/lib/speed-reading-access';

export async function GET(_request, { params }) {
  if (!isReadingReviewEnabled() && !(await getReadingAccess()).canContinue) {
    return new Response(null, { status: 404 });
  }

  const { clip } = await params;
  if (!/^case-week1-[a-z0-9-]+\.mp3$/u.test(clip)) return new Response(null, { status: 404 });
  try {
    const audio = await readFile(join(process.cwd(), 'private', 'speed-reading-week-one', clip));
    return new Response(audio, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error.code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
}
