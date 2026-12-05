import { firstMentalReviewKey } from './mental-reviews.js';

export const FIVE_FORMULAS = Object.fromEntries([1, 2, 3, 4].flatMap((value) => [
  [`+${value}`, `+${value} = +5 − ${5 - value}`],
  [`-${value}`, `−${value} = −5 + ${5 - value}`],
]));

export function formulaForMove(start, delta) {
  const end = start + delta;
  if (start < 0 || end < 0 || start > 9 || end > 9 || Math.abs(delta) >= 5) return null;
  if ((start < 5) === (end < 5)) return null;
  return delta > 0 ? `+${delta}` : String(delta);
}

export function sorobanMoveParts(start, delta) {
  const sign = Math.sign(delta);
  const amount = Math.abs(delta);
  const parts = [
    { place: 'tens', start: Math.floor(start / 10), delta: sign * Math.floor(amount / 10) },
    { place: 'ones', start: start % 10, delta: sign * (amount % 10) },
  ].filter((part) => part.delta);
  return parts.map((part) => ({
    ...part,
    end: part.start + part.delta,
    formula: formulaForMove(part.start, part.delta),
  }));
}

export function formulaProbeFor(step) {
  if (step.mode === 'transform') return formulaForMove(step.cards[0], step.delta);
  if (step.type === 'solve' && (step.chain.length === 2 || step.checkpoint) && !step.otherChain && !step.missingAddend) {
    return formulaForMove(step.chain[0], step.chain[1]);
  }
  return null;
}

export function resultForLesson(lesson, review) {
  const [, marks, signature] = review?.split(':') ?? [];
  return signature === lesson.reviewSignature && marks?.length === lesson.steps.length ? marks : '';
}

export function signMentalSteps(steps) {
  let hash = 2166136261;
  for (const char of JSON.stringify(steps)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function summarizeFormulaPractice(lessons, reviews) {
  const summary = {};
  for (const lesson of lessons) {
    const marks = resultForLesson(lesson, reviews[lesson.slug]);
    if (!marks) continue;
    for (const [index, step] of lesson.steps.entries()) {
      const mark = marks[index];
      if (!['1', '2', '3'].includes(mark)) continue;
      const formula = formulaProbeFor(step);
      if (!formula) continue;
      summary[formula] ??= { attempts: 0, firstTry: 0 };
      summary[formula].attempts += 1;
      if (mark === '1') summary[formula].firstTry += 1;
    }
  }
  return summary;
}

export function compareFormulaChecks(lessons, reviews) {
  const collect = (phase) => lessons.filter((lesson) => lesson.comparison?.phase === phase)
    .sort((left, right) => left.comparison.group - right.comparison.group)
    .map((lesson) => {
      const key = phase === 'before' ? firstMentalReviewKey(lesson.slug) : lesson.slug;
      const review = reviews[key];
      return { lesson, marks: resultForLesson(lesson, review), time: Number(review?.slice(0, 13) ?? 0) };
    });
  const before = collect('before');
  const after = collect('after');
  const complete = (round) => round.length > 0 && round.every(({ marks }) => /^[123]+$/.test(marks));
  const comparable = complete(before) && complete(after) && Math.max(...before.map(({ time }) => time)) < Math.min(...after.map(({ time }) => time));
  const snapshot = (round) => ({
    firstTry: round.flatMap(({ marks }) => [...marks]).filter((mark) => mark === '1').length,
    total: round.reduce((sum, { marks }) => sum + marks.length, 0),
    complete: complete(round),
  });
  const review = complete(after) ? after : complete(before) ? before : [];
  const stats = summarizeFormulaPractice(review.map(({ lesson }) => lesson), Object.fromEntries(review.map(({ lesson, time, marks }) => (
    [lesson.slug, `${time}:${marks}:${lesson.reviewSignature}`]
  ))));
  const needed = Object.keys(FIVE_FORMULAS).filter((formula) => stats[formula]?.firstTry < stats[formula]?.attempts);
  return { before: snapshot(before), after: snapshot(after), comparable, needed };
}

export function selectWarmup(lesson, summary) {
  if (!lesson.warmupSize) return lesson;
  const ranked = lesson.steps.map((step, sourceIndex) => {
    const stats = summary[formulaProbeFor(step)];
    const weakness = stats ? (stats.attempts - stats.firstTry) / stats.attempts : 0;
    return { step, sourceIndex, weakness };
  }).sort((a, b) => b.weakness - a.weakness || a.sourceIndex - b.sourceIndex);
  const selected = [];
  const formulas = new Set();
  for (const item of ranked) {
    const formula = formulaProbeFor(item.step);
    if (formulas.has(formula)) continue;
    selected.push(item);
    formulas.add(formula);
    if (selected.length === lesson.warmupSize) break;
  }
  for (const item of ranked) {
    if (selected.length === lesson.warmupSize) break;
    if (!selected.includes(item)) selected.push(item);
  }
  return { ...lesson, fullStepCount: lesson.steps.length, steps: selected.map(({ step, sourceIndex }) => ({ ...step, sourceIndex })) };
}

export function flashPaceFor(lessons, reviews) {
  const recent = lessons.filter((lesson) => resultForLesson(lesson, reviews[lesson.slug]))
    .sort((a, b) => reviews[b.slug].localeCompare(reviews[a.slug]))
    .flatMap((lesson) => {
      const marks = resultForLesson(lesson, reviews[lesson.slug]);
      return lesson.steps.flatMap((step, index) => step.type === 'flash' && ['1', '2', '3'].includes(marks[index]) ? [marks[index]] : []);
    }).slice(0, 8);
  if (recent.length < 4) return 1;
  const firstTry = recent.filter((mark) => mark === '1').length / recent.length;
  if (firstTry < .7) return 1.25;
  return firstTry === 1 ? .9 : 1;
}
