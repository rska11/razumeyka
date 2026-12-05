import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { mentalLessons, mentalLessonsByDay, mentalMonthDaysDone } from '../data/mental-lessons.js';
import { classifyOp, mentalArithmeticChains, mentalStepFormat, opsOf, rodOpsOf } from '../data/mental-mission-builders.js';
import { chainCancels, chainZeros, firstPracticeMoves, FORMULA_START_DAY } from '../data/mental-week-practice.js';
import { compareFormulaChecks, FIVE_FORMULAS, flashPaceFor, formulaProbeFor, resultForLesson, selectWarmup, signMentalSteps, summarizeFormulaPractice } from '../lib/mental-formulas.js';
import { firstMentalReviewKey, mergeMentalReviews } from '../lib/mental-reviews.js';

const allowed = new Set(['teach', 'count', 'set', 'read', 'flash', 'solve', 'compare', 'missing']);
const mental = new Set(['solve', 'checkpoint', 'reveal', 'imagine', 'stops', 'signed', 'sumFlash']);
const dailyThemes = new Map([
  [6, ['stops', 'checkpoint']], [7, ['makeFive', 'move']], [8, ['recall', 'transform', 'sumFlash']],
  [9, ['repair', 'checkpoint', 'stops']], [10, ['imagine', 'transform']], [11, ['imagine', 'transform']],
  [12, ['signed', 'sumFlash']], [13, ['reveal', 'repair']], [14, ['tempo', 'sumFlash', 'signed']],
  [15, ['routes', 'checkpoint']],
]);
const requiredFormats = new Map([[7, 'makeFive'], [8, 'recall'], [9, 'repair'], [13, 'repair'], [14, 'tempo']]);
const slugs = new Set();
const rows = [];
const qualityRows = [];
const warmups = new Set();
const firstFlashUse = new Map();
const exercise = (step) => JSON.stringify([mentalStepFormat(step), step.show, step.after, step.guideChain, step.chain, step.otherChain,
  step.cards, step.view, step.delta, step.start, step.value, step.target, step.left, step.right, step.sequence, step.wrongAt, step.wrongValue, step.n, step.picture]);
const digit = (value, max = 9) => Number.isInteger(value) && value >= 0 && value <= max;
const formatsOf = (lesson) => [...new Set(lesson.steps.map(mentalStepFormat).filter(Boolean))].sort();
const chainLength = (lesson) => Math.max(0, ...lesson.steps.map((step) => Math.max(
  step.chain && !step.missingAddend ? step.chain.length : 0,
  ...mentalArithmeticChains(step).map((chain) => chain.length),
)));

function runningTotal(chain, where, max) {
  assert.ok(chain.length && digit(chain[0], max), where);
  return chain.reduce((total, number) => {
    assert.ok(digit(total + number, max), where + ': subtotal outside the lesson range');
    return total + number;
  }, 0);
}

function checkStep(step, where, max) {
  assert.ok(allowed.has(step.type) && step.text, where);
  for (const key of ['show', 'after', 'start', 'target', 'value', 'left', 'right', 'answer']) {
    if (step[key] != null) assert.ok(digit(step[key], max), where + ': invalid ' + key);
  }
  if (step.type === 'count') assert.ok(step.n >= 1 && step.n <= 10, where);
  if (step.type === 'flash') {
    if (step.mode === 'signed') {
      assert.ok(step.cards.length >= 2 && step.cards.slice(1).every((number) => Number.isInteger(number) && number !== 0), where);
      runningTotal(step.cards, where, max);
    } else {
      assert.ok(step.cards.length && step.cards.every((value) => digit(value, max)), where);
      if (step.mode === 'change') assert.equal(step.cards.length, 2, where);
      else if (step.mode === 'transform') runningTotal([step.cards[0], step.delta], where, max);
      else assert.ok(digit(step.cards.reduce((sum, value) => sum + value, 0), max), where);
    }
    if (step.recall) assert.equal(step.cards.length, 1, where);
  }
  if (step.type === 'solve') {
    const total = runningTotal(step.chain, where, max);
    if (step.checkpoint || step.mode === 'stops') assert.ok(step.chain.length >= 3, where);
    if (step.mode === 'reveal') assert.ok(step.chain.length >= 4, where);
    if (step.missingAddend) assert.equal(total, 5, where);
    if (step.mode === 'routes') runningTotal(step.otherChain, where, max);
    if (step.mode === 'repair') {
      assert.ok(step.wrongAt >= 1 && step.wrongAt < step.chain.length && digit(step.wrongValue, max), where);
      assert.notEqual(step.wrongValue, runningTotal(step.chain.slice(0, step.wrongAt + 1), where, max), where);
    }
  }
  if (step.after != null) assert.notEqual(classifyOp(step.show, step.after - step.show), 'direct', where);
  if (step.guideChain) {
    assert.equal(step.type, 'teach', where);
    assert.equal(step.guideChain[0], step.show, where);
    runningTotal(step.guideChain, where, max);
  }
  if (step.start != null) {
    assert.equal(step.target, runningTotal([step.start, step.delta], where, max), where);
    assert.notEqual(step.target, step.start, where);
  }
  if (step.type === 'missing') {
    assert.equal(step.sequence.filter((number) => number == null).length, 1, where);
    assert.ok(step.sequence.filter((number) => number != null).every((value) => digit(value, max)), where);
  }
}

function checkAudio(lesson) {
  const folder = new URL('../public/audio/mental/' + lesson.slug + '/', import.meta.url);
  const expected = ['intro.mp3', ...lesson.steps.map((_, index) => 'step-' + (index + 1) + '.mp3'), 'parent.mp3'];
  for (const file of expected) assert.ok(statSync(new URL(file, folder)).size > 0, lesson.slug + '/' + file);
  if (lesson.reviewSignature) {
    assert.deepEqual(readdirSync(folder).filter((file) => /^step-\d+\.mp3$/.test(file)).sort(), expected.slice(1, -1).sort(), lesson.slug + ': orphan clips');
  }
}

function checkDayQuality(day) {
  const where = 'Day ' + day.n;
  const steps = day.lessons.flatMap((lesson) => lesson.steps);
  const formats = steps.map(mentalStepFormat).filter(Boolean);
  let longest = 0, streak = 0, previous;
  for (const format of formats) {
    streak = previous === format ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    previous = format;
  }
  const singleFormatMissions = day.lessons.filter((lesson) => formatsOf(lesson).length === 1).length;
  const firstMoves = new Map();
  for (const [start, delta] of steps.flatMap(firstPracticeMoves)) {
    const move = [start, delta].join(',');
    firstMoves.set(move, (firstMoves.get(move) ?? 0) + 1);
    assert.ok(firstMoves.get(move) <= 2, where + ': repeated first move ' + move);
  }
  const maxFirstMove = Math.max(0, ...firstMoves.values());
  const operations = steps.flatMap(opsOf);
  const share = operations.length ? operations.filter((tag) => tag !== 'direct').length / operations.length : 0;
  const chains = steps.flatMap(mentalArithmeticChains);
  const cancellations = chains.reduce((sum, chain) => sum + chainCancels(chain), 0);
  const zeroResults = chains.reduce((sum, chain) => sum + chainZeros(chain), 0);
  const sumFlashes = steps.filter((step) => mentalStepFormat(step) === 'sumFlash');
  assert.ok(longest <= 5, where + ': longest run ' + longest);
  assert.ok(singleFormatMissions <= 4, where + ': single-format missions ' + singleFormatMissions);
  assert.ok(cancellations <= 3 && zeroResults <= 4, where + ': too many returns or zero results');
  assert.ok(sumFlashes.every((step) => !step.cards.includes(0)), where + ': zero card in sum');
  if (day.n >= 9 && (day.n <= 15 || sumFlashes.length > 0)) {
    assert.ok(sumFlashes.some((step) => opsOf(step).some((tag) => tag !== 'direct')), where + ': no sum flash with a complement');
  }
  if (day.n >= 7) {
    assert.ok(steps.filter((step) => step.checkpoint).every((step) => opsOf(step)[0] !== 'direct'),
      where + ': first move needs a complement');
  }
  if (day.n >= 11 && day.n <= 15) {
    assert.ok(share >= .25, where + ': complement share');
    assert.ok(sumFlashes.every((step) => step.cards.length >= 3), where + ': short sum flash');
  }
  if (day.n >= 13 && day.n <= 15) {
    const fiveNumbers = day.lessons.filter((lesson) => !lesson.boss)
      .flatMap((lesson) => lesson.steps)
      .flatMap(mentalArithmeticChains).filter((chain) => chain.length === 5).length;
    assert.ok(fiveNumbers >= 4, where + ': fewer than four ordinary five-number chains');
  }
  const quality = { day: day.n, formulaPct: Math.round(100 * share), cancellations, zeroResults, longest, singleFormatMissions, maxFirstMove };
  qualityRows.push(quality);
  return quality;
}

function checkPracticeDay(day, { longest, maxFirstMove }) {
  const where = 'Day ' + day.n;
  const steps = day.lessons.flatMap((lesson) => lesson.steps);
  const formats = steps.map(mentalStepFormat).filter(Boolean);
  const counts = {};
  for (const format of formats) counts[format] = (counts[format] ?? 0) + 1;
  const [topFormat, topCount] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const mentalCount = formats.filter((format) => mental.has(format)).length;
  const abacusCount = counts.abacus ?? 0;
  const operations = steps.flatMap(opsOf);
  const formulas = [...new Set(operations.filter((tag) => tag !== 'direct'))].sort();
  const percent = (n) => Math.round(100 * n / formats.length);
  assert.deepEqual(day.lessons.filter((lesson) => lesson.core).map((lesson) => lesson.order), [1, 2, 4, 10], where);
  const warmup = day.lessons[0];
  assert.ok(warmup.warmupSize >= 3 && warmup.warmupSize <= 4, where);
  const warmupSignature = JSON.stringify(warmup.steps.map(exercise).sort());
  assert.ok(!warmups.has(warmupSignature), where + ': repeated warmup');
  warmups.add(warmupSignature);
  const lookExercises = ['compare', 'read'].map((format) => warmup.steps.filter((step) => mentalStepFormat(step) === format).length);
  assert.ok(lookExercises.some(Boolean) && lookExercises.every((count) => count <= 2), where + ': warmup reading and comparison');
  assert.deepEqual([...new Set(day.lessons.map((lesson) => lesson.phase))], ['Разминка', 'Новое', 'Тренировка', 'Игра', 'Мини-босс'], where);
  const boss = day.lessons.at(-1);
  assert.ok(boss.boss && boss.core && boss.steps.length >= 6 && boss.steps.length <= 8, where);
  assert.ok(topCount / formats.length <= .4, where + ': dominant format');
  assert.ok((mentalCount + abacusCount) / formats.length >= .6, where + ': direct arithmetic share');
  assert.ok(mentalCount / formats.length >= (day.n < 11 ? .2 : .3), where + ': mental arithmetic share');
  assert.ok((counts.routes ?? 0) <= (day.n === 15 ? 8 : 2), where + ': route comparison limit');
  assert.ok((counts.tempo ?? 0) <= (day.n === 14 ? 6 : 3), where + ': pace selection limit');
  assert.ok(operations.length >= 50 && operations.length <= 80, where + ': operation count ' + operations.length);
  const baseSpeedMs = warmup.baseSpeedMs;
  assert.ok(Number.isInteger(baseSpeedMs) && baseSpeedMs >= 1200 && baseSpeedMs <= 1800, where + ': base speed');
  assert.ok(day.lessons.every((lesson) => lesson.baseSpeedMs === baseSpeedMs), where + ': inconsistent base speed');
  const flashes = steps.filter((step) => step.type === 'flash');
  assert.ok(flashes.some((step) => step.speedMs === baseSpeedMs), where + ': base speed is never used');
  for (const step of flashes) {
    const format = mentalStepFormat(step);
    if (!firstFlashUse.has(format)) firstFlashUse.set(format, day.n);
    const debut = firstFlashUse.get(format) === day.n;
    assert.ok(step.speedMs === baseSpeedMs || debut && step.speedMs === baseSpeedMs + 300,
      where + ': invalid flash interval for ' + format);
  }
  if (rows.length) {
    const prior = rows.at(-1);
    assert.ok(Math.max(prior.operations, operations.length) / Math.min(prior.operations, operations.length) <= 1.5,
      where + ': abrupt load change');
    const speedIncrease = prior.baseSpeedMs - baseSpeedMs;
    assert.ok(speedIncrease > 0 && speedIncrease <= 100, where + ': uneven pace progression');
  }
  if (day.n === 6 || day.n === 15) assert.equal(baseSpeedMs, day.n === 6 ? 1800 : 1200, where);
  for (const [tag, startDay] of Object.entries(FORMULA_START_DAY)) {
    if (formulas.includes(tag)) assert.ok(day.n >= startDay, where + ': premature ' + tag);
    if (day.n === startDay || day.n === 10) assert.ok(formulas.includes(tag), where + ': missing ' + tag);
  }
  assert.equal(new Set(steps.map(exercise)).size, steps.length, where + ': identical exercise within the same day');
  for (const step of steps) {
    assert.equal(Boolean(step.theme), dailyThemes.get(day.n).includes(mentalStepFormat(step)), where + ': incorrect theme tag');
  }
  const themeCount = steps.filter((step) => step.theme).length;
  const themeShare = themeCount / formats.length;
  assert.ok(themeShare >= .3 && themeShare <= .45, where + ': thematic share ' + percent(themeCount) + '%');
  const format = requiredFormats.get(day.n);
  if (format) {
    const eligible = day.n === 7 || day.n === 8 ? day.lessons.filter((lesson) => lesson.core) : day.lessons;
    const requiredCount = eligible.flatMap((lesson) => lesson.steps).filter((step) => mentalStepFormat(step) === format).length;
    assert.ok(requiredCount >= (day.n === 8 ? 4 : 1), where + ': missing ' + format);
  }
  const normalChain = Math.max(...day.lessons.filter((lesson) => !lesson.boss).map(chainLength));
  const bossChain = chainLength(boss);
  assert.ok(normalChain >= (day.n === 6 ? 3 : 4), where + ': short chains');
  if (day.n <= 10) assert.ok(Math.max(normalChain, bossChain) <= 4, where + ': week two chain limit');
  if (day.n >= 11) {
    assert.ok(normalChain <= 5, where + ': ordinary mission chain limit');
    assert.equal(bossChain, 6, where + ': boss chain length');
    if (day.n >= 13) assert.equal(normalChain, 5, where + ': five-number chain');
  }
  if (rows.length) {
    const prior = rows.at(-1);
    assert.ok(normalChain >= prior.normalChain && bossChain >= prior.bossChain, where + ': chain length regressed');
  }
  if (day.n >= 11) {
    for (const focus of ['solve', 'abacus']) {
      assert.ok(day.lessons.some((lesson) => {
        const activities = lesson.steps.map(mentalStepFormat).filter(Boolean);
        return activities.every((format) => format === focus) && lesson.steps.some((step) => opsOf(step).some((tag) => tag !== 'direct'));
      }), where + ': needs a full ' + focus + ' mission practicing complements');
    }
  }
  if (day.n === 15) {
    const comparisonMissions = day.lessons.filter((lesson) => lesson.steps.some((step) => step.mode === 'routes'));
    assert.ok(comparisonMissions.length >= 3 && comparisonMissions.length <= 4, where);
    assert.ok(comparisonMissions.flatMap((lesson) => lesson.steps).filter((step) => step.mode === 'routes').every((step) => step.requireTotals), where);
  }
  rows.push({ day: day.n, tasks: formats.length, formats: Object.keys(counts).length, longest,
    topFormat, dominant: percent(topCount), mental: percent(mentalCount), abacus: percent(abacusCount + (counts.move ?? 0)),
    arithmetic: percent(mentalCount + abacusCount), theme: percent(themeCount), maxFirstMove,
    operations: operations.length, normalChain, bossChain, baseSpeedMs, tags: formulas.join(' ') || '—' });
}

function checkMissionVariety(days) {
  const byDay = days.map((day) => day.lessons.map((lesson) => formatsOf(lesson).join(' + ')));
  for (let order = 0; order < byDay[0].length; order += 1) {
    const occurrences = new Map();
    for (const formats of byDay) {
      const signature = formats[order];
      occurrences.set(signature, (occurrences.get(signature) ?? 0) + 1);
      assert.ok(occurrences.get(signature) <= 3, 'Mission ' + (order + 1) + ': too many days with ' + signature);
    }
  }
  for (const [index, formats] of byDay.entries()) {
    for (let earlier = 0; earlier < index; earlier += 1) {
      const sameOrder = formats.filter((signature, order) => signature === byDay[earlier][order]).length;
      assert.ok(sameOrder <= 3, 'Days ' + days[earlier].n + '/' + days[index].n + ': too many matching missions');
    }
  }
}

const days = mentalLessonsByDay();
for (const day of days) {
  assert.equal(day.lessons.length, 10, 'Day ' + day.n + ': preserve all lesson slugs');
  assert.deepEqual(day.lessons.map((lesson) => lesson.order), Array.from({ length: 10 }, (_, index) => index + 1));
  for (const lesson of day.lessons) {
    const { slug, steps } = lesson;
    assert.ok(!slugs.has(slug) && lesson.intro && lesson.parentNote, slug);
    slugs.add(slug);
    if (day.n >= 6) {
      assert.equal(lesson.free, false, slug);
      assert.ok(steps.length >= 3 && steps.length <= 8, slug);
      assert.equal(lesson.reviewSignature, signMentalSteps(steps), slug);
      const formats = new Set(steps.map(mentalStepFormat).filter(Boolean));
      assert.ok(formats.size >= 1 && formats.size <= 2, slug + ': too many formats');
    }
    for (const [index, step] of steps.entries()) {
      const where = slug + ' step ' + (index + 1);
      checkStep(step, where, lesson.columns === 2 ? 99 : 9);
      if (day.n >= 6) {
        assert.deepEqual(step.opTags, opsOf(step), where);
        if (step.mode === 'repair') assert.ok(step.chain.length >= 3, where + ': repair needs at least two moves');
        if (!lesson.boss) assert.ok((step.chain?.length ?? 0) <= 5 && (step.otherChain?.length ?? 0) <= 5, where);
      }
    }
  }
  if (day.n >= 6) {
    const quality = checkDayQuality(day);
    if (day.n <= 15) checkPracticeDay(day, quality);
  }
}
const practiceDays = days.filter(({ n }) => n >= 6 && n <= 15);
checkMissionVariety(practiceDays);
const fiveNumbersMission = mentalLessons.find((lesson) => lesson.title === 'Пять чисел без гонки');
assert.ok(fiveNumbersMission?.steps.every((step) => step.chain?.length === 5));

const lastWeek = days.filter(({ n }) => n >= 16);
assert.deepEqual(lastWeek.map(({ n }) => n), [16, 17, 18, 19, 20]);
const festival = mentalLessons.filter((lesson) => lesson.festival);
assert.deepEqual(festival.map((lesson) => lesson.slug), ['ma-m1-d20-mission-10']);
assert.equal(mentalMonthDaysDone(days, new Set(festival.map((lesson) => lesson.slug))), 0);
const mainRoute = mentalLessons.filter((lesson) => lesson.day >= 1 && (lesson.day <= 5 || lesson.core));
assert.equal(mentalMonthDaysDone(days, new Set(mainRoute.filter((lesson) => !lesson.festival).map((lesson) => lesson.slug))), 19);
assert.equal(mentalMonthDaysDone(days, new Set(mainRoute.map((lesson) => lesson.slug))), 20);
const lastWeekRows = lastWeek.map(({ n, lessons }) => {
  const focus = lessons.filter((lesson) => lesson.core);
  assert.equal(focus.length, 4);
  const coreTasks = focus.reduce((sum, lesson) => sum + (lesson.warmupSize
    ?? lesson.steps.filter((step) => step.type !== 'teach' || step.guideChain).length), 0);
  assert.ok(coreTasks >= 15 && coreTasks <= 25, 'Day ' + n + ': core load');
  const all = lessons.flatMap((lesson) => lesson.steps);
  const steps = all.filter((step) => step.type !== 'teach');
  const rods = all.filter((step) => step.columns === 2).flatMap(rodOpsOf);
  assert.ok(rods.every(({ end }) => digit(end)), 'Day ' + n + ': no carry or borrowing between rods');
  assert.ok(steps.length <= 50, 'Day ' + n + ': whole day load');
  if (n === 17) {
    const oneRod = lessons.filter((lesson) => lesson.columns === 1);
    assert.ok(oneRod.length >= 1 && oneRod.length <= 2);
    assert.ok(oneRod.every((lesson) => lesson.steps.every((step) => mentalStepFormat(step) === 'solve'
      && opsOf(step).some((tag) => tag !== 'direct'))));
    assert.ok(steps.some(({ target }) => target === 40) && steps.some(({ target }) => target === 4));
    assert.ok(steps.some(({ left, right }) => left === 47 && right === 74));
    assert.deepEqual(new Set(steps.map((step) => step.place).filter(Boolean)), new Set(['tens', 'ones']));
  }
  if (n === 18) {
    assert.ok(rods.length > 0 && rods.every(({ formula }) => !formula), 'Day 18: only direct moves');
    assert.ok(steps.some(({ mode }) => mode === 'listen'), 'Day 18: practice dictation before final');
  }
  if (n === 19) {
    const exchangePlaces = (order) => new Set(lessons[order - 1].steps.flatMap(rodOpsOf).filter(({ formula }) => formula).map(({ place }) => place));
    assert.deepEqual(exchangePlaces(2), new Set(['ones']));
    assert.deepEqual(exchangePlaces(3), new Set(['tens']));
    assert.deepEqual(exchangePlaces(4), new Set(['tens', 'ones']));
  }
  if (n === 20) assert.ok(focus.some((lesson) => lesson.steps.every(({ mode }) => mode === 'listen')));
  return { day: n, coreTasks, tasks: steps.length, numberMoves: all.flatMap(mentalArithmeticChains)
    .reduce((sum, chain) => sum + chain.length - 1, 0), rodMoves: rods.length };
});

const checkLessons = lastWeek.flatMap(({ lessons }) => lessons.filter((lesson) => lesson.comparison));
const [beforeA, beforeB, afterA, afterB] = checkLessons;
assert.equal(checkLessons.length, 4);
for (const [before, after] of [[beforeA, afterA], [beforeB, afterB]]) {
  assert.equal(before.steps.length, 8);
  assert.notEqual(before.reviewSignature, after.reviewSignature);
  assert.deepEqual(before.steps.map(formulaProbeFor), after.steps.map(formulaProbeFor));
  assert.deepEqual(before.steps.map(mentalStepFormat), after.steps.map(mentalStepFormat));
  assert.deepEqual(new Set(before.steps.map(formulaProbeFor)), new Set(Object.keys(FIVE_FORMULAS)));
  for (const [index, step] of before.steps.entries()) {
    const match = after.steps[index];
    if (Math.abs(step.chain[1]) === 1) assert.deepEqual(step.chain, match.chain);
    else assert.notEqual(step.chain[0], match.chain[0], before.slug + ': parallel form needs another starting digit');
  }
  assert.ok(before.core && after.core && !before.boss && !after.boss);
}
const measured = (lesson, at, marks) => `${at}:${marks}:${lesson.reviewSignature}`;
const beforeKey = firstMentalReviewKey(beforeA.slug);
const baseline = {
  [beforeKey]: measured(beforeA, 1770000000000, '21111111'),
  [firstMentalReviewKey(beforeB.slug)]: measured(beforeB, 1770000001000, '21111111'),
};
const later = {
  [beforeKey]: measured(beforeA, 1770000002000, '11111111'),
  [afterA.slug]: measured(afterA, 1770000003000, '11111111'),
  [afterB.slug]: measured(afterB, 1770000004000, '11111111'),
};
const compared = compareFormulaChecks(checkLessons, mergeMentalReviews(baseline, later));
assert.equal(compared.comparable, true);
assert.equal(compared.before.firstTry, 14);
assert.equal(compared.after.firstTry, 16);
assert.deepEqual(compared.before.byFormula['+1'], { attempts: 2, firstTry: 1 });
assert.deepEqual(compared.after.byFormula['+1'], { attempts: 2, firstTry: 2 });
const practiceOfWeakFormulas = lastWeek[0].lessons.find((lesson) => lesson.warmupSize);
const weakOne = { attempts: 2, firstTry: 0 };
assert.deepEqual(selectWarmup(practiceOfWeakFormulas, { '+1': weakOne, '-1': weakOne }).steps.slice(0, 2)
  .map((step) => step.practiceFormula), ['+1', '-1']);
assert.equal(compareFormulaChecks(checkLessons, { ...baseline, ...later, [afterA.slug]: measured(afterA, 1760000000000, '11111111') }).comparable, false);

assert.deepEqual(days.find(({ n }) => n === 6)?.lessons[0]?.steps[0]?.guideChain, [2, 1, -2]);
assert.equal(mentalLessons.filter((lesson) => lesson.free).length, 8);
assert.equal(classifyOp(2, 3), 'f5+3');
assert.equal(classifyOp(6, -2), 'f5-2');
assert.equal(classifyOp(3, 6), 'direct');
assert.equal(classifyOp(8, -5), 'direct');

const revised = days.find(({ n }) => n === 8).lessons[0];
const old = '1770000000000:11111';
const newest = '1780000000000:' + '1'.repeat(revised.steps.length) + ':' + revised.reviewSignature;
assert.equal(resultForLesson(revised, old), '');
assert.equal(mergeMentalReviews({ [revised.slug]: newest }, { [revised.slug]: old })[revised.slug], newest);
assert.equal(resultForLesson(revised, newest).length, revised.steps.length);
const medium = summarizeFormulaPractice([revised], { [revised.slug]: newest });
for (const step of revised.steps) if (formulaProbeFor(step)) assert.ok(medium[formulaProbeFor(step)].firstTry > 0);
const weak = Object.fromEntries(Object.keys(medium).map((key) => [key, { attempts: 2, firstTry: 0 }]));
assert.ok(formulaProbeFor(selectWarmup(revised, weak).steps[0]));
assert.equal(selectWarmup(revised, weak).steps.length, revised.warmupSize);
assert.equal(flashPaceFor([revised], { [revised.slug]: newest }), 1);
const flashMissions = days.find(({ n }) => n === 12).lessons.filter((lesson) => lesson.steps.some((step) => step.type === 'flash'));
const flashReviews = (score) => Object.fromEntries(flashMissions.map((lesson) => [lesson.slug,
  '1780000000000:' + lesson.steps.map((step) => step.type === 'flash' ? score : '0').join('') + ':' + lesson.reviewSignature,
]));
assert.equal(flashPaceFor(flashMissions, flashReviews('2')), 1.25);
assert.equal(flashPaceFor(flashMissions, flashReviews('1')), .9);

for (const lesson of mentalLessons) checkAudio(lesson);
console.table(rows);
for (const day of practiceDays) {
  console.log('\nДень ' + day.n);
  for (const lesson of day.lessons) console.log(lesson.order + '. ' + lesson.title + ' — ' + formatsOf(lesson).join(' + '));
}
console.log('\nНеделя 4 · Вторая спица');
console.table(lastWeekRows);
console.log('\nПроверка разнообразия и формул · дни 6–20');
console.table(qualityRows);
console.log('Verified all 150 paid missions in weeks 2–4 and their audio, with older lesson slugs intact.');
