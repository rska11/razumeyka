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
  const formulas = Object.keys(FIVE_FORMULAS);
  const snapshot = (round) => {
    const byFormula = Object.fromEntries(formulas.map((formula) => [formula, { attempts: 0, firstTry: 0 }]));
    for (const { lesson, marks } of round) {
      for (const [index, mark] of [...marks].entries()) {
        const score = byFormula[formulaProbeFor(lesson.steps[index])];
        if (!score || !'123'.includes(mark)) continue;
        score.attempts += 1;
        if (mark === '1') score.firstTry += 1;
      }
    }
    const scores = Object.values(byFormula);
    return {
      byFormula,
      firstTry: scores.reduce((sum, score) => sum + score.firstTry, 0),
      total: scores.reduce((sum, score) => sum + score.attempts, 0),
      complete: round.length === 2 && scores.every(({ attempts }) => attempts === 2),
    };
  };
  const opening = collect('before');
  const closing = collect('after');
  const before = snapshot(opening);
  const after = snapshot(closing);
  const comparable = before.complete && after.complete && Math.max(...opening.map(({ time }) => time)) < Math.min(...closing.map(({ time }) => time));
  const stats = after.complete ? after.byFormula : before.complete ? before.byFormula : {};
  const needed = formulas.filter((formula) => stats[formula]?.firstTry < stats[formula]?.attempts);
  return { before, after, comparable, needed };
}

export function selectWarmup(lesson, summary) {
  if (!lesson.warmupSize) return lesson;
  const ranked = lesson.steps.map((step, sourceIndex) => {
    const formula = step.practiceFormula ?? formulaProbeFor(step);
    const stats = summary[formula];
    const weakness = stats ? (stats.attempts - stats.firstTry) / stats.attempts : 0;
    return { step, sourceIndex, formula, weakness };
  }).sort((a, b) => b.weakness - a.weakness || a.sourceIndex - b.sourceIndex);
  const selected = [];
  const formulas = new Set();
  for (const item of ranked) {
    if (formulas.has(item.formula)) continue;
    selected.push(item);
    formulas.add(item.formula);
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
