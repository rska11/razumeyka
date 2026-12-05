import { localReadingDay, validReadingTime, wordsPerMinute } from './speed-reading-metrics.js';

export function readingProfile(progress, grade) {
  const profile = progress.byGrade?.[grade];
  return {
    steps: profile?.steps ?? {},
    awards: profile?.awards ?? {},
    measurements: profile?.measurements ?? {},
    days: profile?.days ?? [],
    bonuses: profile?.bonuses ?? {},
  };
}

export function saveReadingProfile(progress, grade, profile) {
  return { ...progress, byGrade: { ...progress.byGrade, [grade]: profile } };
}

export function completeReadingStep(progress, grade, lesson, step, result, now = new Date()) {
  const profile = readingProfile(progress, grade);
  if (profile.steps[step.id]) return progress;
  if (step.type === 'checkpoint' && !validReadingTime(result.wordCount, result.seconds, grade, result.confirmedFast)) return progress;
  if (step.type === 'fluency' && (result.passes?.length !== step.passCount ||
    !result.passes?.every((seconds) => validReadingTime(result.wordCount, seconds, grade, result.confirmedFast)))) return progress;

  const record = { ...result, completedAt: now.getTime() };
  if (step.type === 'fluency') record.improved = record.passes.at(-1) < record.passes[0];
  if (step.type === 'game' && !('improved' in record)) record.improved = record.total > 0 && record.correct / record.total >= 2 / 3;
  if (step.type === 'mask') record.improved = Boolean(record.usedMask && record.firstTry);
  const nextProfile = { ...profile, steps: { ...profile.steps, [step.id]: record } };
  if (step.type !== 'checkpoint') return saveReadingProfile(progress, grade, nextProfile);

  const previous = profile.measurements[step.id];
  const total = step.questions.length;
  const speed = wordsPerMinute(record.wordCount, record.seconds);
  const eligible = record.correct >= 2;
  record.previousPace = previous?.lastPace ?? previous?.best ?? null;
  record.firstAttempt = !previous;
  record.personalBest = eligible && Boolean(previous?.best) && speed > previous.best;

  const first = previous?.first ?? {
    title: lesson.title, stepId: step.id, correct: record.correct, total,
    wordCount: record.wordCount, seconds: record.seconds, completedAt: record.completedAt,
  };
  nextProfile.measurements = {
    ...profile.measurements,
    [step.id]: {
      first,
      best: eligible ? Math.max(previous?.best ?? 0, speed) : (previous?.best ?? 0),
      lastPace: eligible ? speed : record.previousPace,
      hasRecord: Boolean(previous?.hasRecord || record.personalBest),
    },
  };

  const previousAward = profile.awards[lesson.id];
  const stars = 1 + Number(record.correct >= 2) + Number(record.correct === total);
  nextProfile.awards = {
    ...profile.awards,
    [lesson.id]: {
      stars: Math.max(previousAward?.stars ?? 0, stars),
      badge: Boolean(previousAward?.badge || (record.correct >= 2 && (lesson.number !== 3 || lesson.steps.some(({ id }) => nextProfile.steps[id]?.usedMask)))),
      techniqueStar: Boolean(previousAward?.techniqueStar || lesson.steps.some(({ id }) => nextProfile.steps[id]?.improved)),
    },
  };

  nextProfile.days = [...new Set([...profile.days, localReadingDay(now)])];
  return saveReadingProfile(progress, grade, nextProfile);
}
