import { localReadingDay, validReadingTime, wordsPerMinute } from './speed-reading-metrics.js';

export function readingProfile(progress, grade) {
  const profile = progress.byGrade?.[grade];
  return {
    steps: profile?.steps ?? {},
    awards: profile?.awards ?? {},
    measurements: profile?.measurements ?? {},
    days: profile?.days ?? [],
    bonuses: profile?.bonuses ?? {},
    cursor: profile?.cursor ?? null,
    openedCheckpoints: profile?.openedCheckpoints ?? {},
  };
}

export function saveReadingProfile(progress, grade, profile) {
  return { ...progress, byGrade: { ...progress.byGrade, [grade]: profile } };
}

function awardReadingLesson(profile, lesson, record, total, now) {
  const previous = profile.awards[lesson.id];
  const stars = 1 + Number(record.correct >= 2) + Number(record.correct === total);
  return {
    ...profile,
    awards: {
      ...profile.awards,
      [lesson.id]: {
        stars: Math.max(previous?.stars ?? 0, stars),
        badge: Boolean(previous?.badge || (lesson.reward.badge && record.correct >= 2
          && (lesson.number !== 3 || lesson.steps.some(({ id }) => profile.steps[id]?.usedMask)))),
        techniqueStar: Boolean(previous?.techniqueStar || lesson.steps.some(({ id, type }) =>
          (type === 'fluency' || type === 'mask') && profile.steps[id]?.improved)),
      },
    },
    days: [...new Set([...profile.days, localReadingDay(now)])],
  };
}

export function completeReadingStep(progress, grade, lesson, step, result, now = new Date()) {
  const profile = readingProfile(progress, grade);
  if (profile.steps[step.id]) return progress;
  if (result.status === 'without-result') {
    if (step.type === 'checkpoint') return progress;
    return saveReadingProfile(progress, grade, {
      ...profile, steps: { ...profile.steps, [step.id]: { status: 'without-result' } },
    });
  }
  if (step.type === 'checkpoint' && !validReadingTime(result.wordCount, result.seconds, grade, result.confirmedFast)) return progress;
  if (step.type === 'fluency' && (result.passes?.length !== step.passCount ||
    !result.passes?.every((seconds) => validReadingTime(result.wordCount, seconds, grade, result.confirmedFast)))) return progress;

  const record = { ...result, completedAt: now.getTime() };
  if (step.type === 'fluency') record.improved = Boolean(record.meaningClear);
  if (step.type === 'game' && !('improved' in record)) record.improved = record.total > 0 && record.correct / record.total >= 2 / 3;
  if (step.type === 'mask') record.improved = Boolean(record.usedMask && record.firstTry);
  const nextProfile = { ...profile, steps: { ...profile.steps, [step.id]: record } };
  if (step.type !== 'checkpoint') {
    const checkpoint = lesson.steps.find(({ type }) => type === 'checkpoint');
    const measurement = nextProfile.steps[checkpoint?.id];
    const updated = lesson.steps.at(-1).id === step.id && measurement
      ? awardReadingLesson(nextProfile, lesson, measurement, checkpoint.questions.length, now) : nextProfile;
    return saveReadingProfile(progress, grade, updated);
  }

  const previous = profile.measurements[step.id];
  const total = step.questions.length;
  const speed = wordsPerMinute(record.wordCount, record.seconds);
  const eligible = record.correct >= 2;
  const textKey = record.textKey ?? step.id;
  const previousText = previous?.byText?.[textKey] ?? ((previous?.lastText ?? step.id) === textKey
    ? { lastPace: previous?.lastPace, best: previous?.best } : {});
  record.previousPace = previousText.lastPace ?? previousText.best ?? null;
  record.firstAttempt = !previous;
  record.personalBest = eligible && Boolean(previousText.best) && speed > previousText.best;

  const first = previous?.first ?? {
    title: lesson.title, stepId: step.id, correct: record.correct, total,
    wordCount: record.wordCount, seconds: record.seconds, completedAt: record.completedAt, reread: record.reread,
  };
  nextProfile.measurements = {
    ...profile.measurements,
    [step.id]: {
      first,
      firstUnseen: previous?.firstUnseen ?? (first.reread === false ? first : record.reread === false ? {
        ...first, correct: record.correct, wordCount: record.wordCount,
        seconds: record.seconds, completedAt: record.completedAt, reread: false,
      } : undefined),
      best: eligible ? Math.max(previous?.best ?? 0, speed) : (previous?.best ?? 0),
      lastPace: eligible ? speed : record.previousPace,
      lastText: textKey,
      byText: {
        ...previous?.byText,
        [textKey]: {
          lastPace: eligible ? speed : record.previousPace,
          best: eligible ? Math.max(previousText.best ?? 0, speed) : previousText.best,
        },
      },
      hasRecord: Boolean(previous?.hasRecord || record.personalBest),
    },
  };

  return saveReadingProfile(progress, grade, lesson.steps.at(-1).id === step.id
    ? awardReadingLesson(nextProfile, lesson, record, total, now) : nextProfile);
}
