export const readingBenchmarks = { 1: 30, 2: 40, 3: 60 };

export function countReadingWords(paragraphs) {
  return (paragraphs.join(' ').match(/[\p{L}\p{N}]+(?:[-–:][\p{L}\p{N}]+)*/gu) ?? []).length;
}

export function readingSeconds(started) {
  return Math.max(0.1, Math.round((performance.now() - started) / 100) / 10);
}

export function wordsPerMinute(wordCount, seconds) {
  return wordCount > 0 && seconds > 0 ? Math.round(wordCount * 60 / seconds) : null;
}

// Above this pace the press most likely came too early. A confirmed fast reading
// is still capped by an absolute limit no child reads aloud with understanding.
export const confirmedReadingLimit = 400;

export function readingSpeedLimit(grade, confirmed = false) {
  return confirmed ? confirmedReadingLimit : Math.max(200, (readingBenchmarks[grade] ?? 40) * 5);
}

export function validReadingTime(wordCount, seconds, grade, confirmed = false) {
  return Number.isInteger(wordCount) && wordCount > 0 && Number.isFinite(seconds)
    && seconds >= wordCount * 60 / readingSpeedLimit(grade, confirmed);
}

export function monthlyReadingTarget(grade, baseline, now = new Date()) {
  const speed = wordsPerMinute(baseline?.wordCount, baseline?.seconds);
  if (!speed || !baseline.completedAt) return null;
  const start = new Date(baseline.completedAt);
  const schoolYear = (date) => date.getFullYear() - Number(date.getMonth() < 8);
  const monthIndex = (date) => (date.getMonth() + 4) % 12;
  const from = monthIndex(start);
  if (schoolYear(start) !== schoolYear(now) || from >= 8) return null;

  // Target for the end of the current month, so the first month already asks for growth.
  const portion = Math.max(0, Math.min(1, (monthIndex(now) - from + 1) / (8 - from)));
  const planned = speed + Math.max(0, readingBenchmarks[grade] - speed) * portion;
  return Math.round(Math.max(planned, speed * 1.05));
}

export function localReadingDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value) => String(value).padStart(2, '0')).join('-');
}

export function readingStreak(days, now = new Date()) {
  const attended = new Set(days);
  const day = new Date(now);
  day.setHours(12, 0, 0, 0);
  if (!attended.has(localReadingDay(day))) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (attended.has(localReadingDay(day))) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}
