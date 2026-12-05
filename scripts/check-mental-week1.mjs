import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { mentalLessons, mentalLessonsByDay } from '../data/mental-lessons.js';
import { classifyOp, mentalArithmeticChains, mentalStepFormat, opsOf } from '../data/mental-mission-builders.js';
import { firstPracticeMoves, FORMULA_START_DAY } from '../data/mental-week-practice.js';
import { flashPaceFor, formulaProbeFor, resultForLesson, selectWarmup, signMentalSteps, summarizeFormulaPractice } from '../lib/mental-formulas.js';
import { mergeMentalReviews } from '../lib/mental-reviews.js';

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
const warmups = new Set();
const firstFlashUse = new Map();
const exercise = (step) => JSON.stringify([mentalStepFormat(step), step.show, step.after, step.guideChain, step.chain, step.otherChain,
  step.cards, step.view, step.delta, step.start, step.value, step.target, step.left, step.right, step.sequence, step.wrongAt, step.wrongValue, step.n, step.picture]);
const digit = (value) => Number.isInteger(value) && value >= 0 && value <= 9;
const formatsOf = (lesson) => [...new Set(lesson.steps.map(mentalStepFormat).filter(Boolean))].sort();
const chainLength = (lesson) => Math.max(0, ...lesson.steps.map((step) => Math.max(
  step.chain && !step.missingAddend ? step.chain.length : 0,
  ...mentalArithmeticChains(step).map((chain) => chain.length),
)));

function runningTotal(chain, where) {
  assert.ok(chain.length && digit(chain[0]), where);
  return chain.reduce((total, number) => {
    assert.ok(digit(total + number), where + ': subtotal outside 0–9');
    return total + number;
  }, 0);
}

function checkStep(step, where) {
  assert.ok(allowed.has(step.type) && step.text, where);
  for (const key of ['show', 'after', 'start', 'target', 'value', 'left', 'right', 'answer']) {
    if (step[key] != null) assert.ok(digit(step[key]), where + ': invalid ' + key);
  }
  if (step.type === 'count') assert.ok(step.n >= 1 && step.n <= 10, where);
  if (step.type === 'flash') {
    if (step.mode === 'signed') {
      assert.ok(step.cards.length >= 2 && step.cards.slice(1).every((number) => Number.isInteger(number) && number !== 0), where);
      runningTotal(step.cards, where);
    } else {
      assert.ok(step.cards.length && step.cards.every(digit), where);
      if (step.mode === 'change') assert.equal(step.cards.length, 2, where);
      else if (step.mode === 'transform') runningTotal([step.cards[0], step.delta], where);
      else assert.ok(digit(step.cards.reduce((sum, value) => sum + value, 0)), where);
    }
    if (step.recall) assert.equal(step.cards.length, 1, where);
  }
  if (step.type === 'solve') {
    const total = runningTotal(step.chain, where);
    if (step.checkpoint || step.mode === 'stops') assert.ok(step.chain.length >= 3, where);
    if (step.mode === 'reveal') assert.ok(step.chain.length >= 4, where);
    if (step.missingAddend) assert.equal(total, 5, where);
    if (step.mode === 'routes') runningTotal(step.otherChain, where);
    if (step.mode === 'repair') {
      assert.ok(step.wrongAt >= 1 && step.wrongAt < step.chain.length && digit(step.wrongValue), where);
      assert.notEqual(step.wrongValue, runningTotal(step.chain.slice(0, step.wrongAt + 1), where), where);
    }
  }
  if (step.after != null) assert.notEqual(classifyOp(step.show, step.after - step.show), 'direct', where);
  if (step.guideChain) {
    assert.equal(step.type, 'teach', where);
    assert.equal(step.guideChain[0], step.show, where);
    runningTotal(step.guideChain, where);
  }
  if (step.start != null) {
    assert.equal(step.target, runningTotal([step.start, step.delta], where), where);
    assert.notEqual(step.target, step.start, where);
  }
  if (step.type === 'missing') {
    assert.equal(step.sequence.filter((number) => number == null).length, 1, where);
    assert.ok(step.sequence.filter((number) => number != null).every(digit), where);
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

function checkPracticeDay(day) {
  const where = 'Day ' + day.n;
  const steps = day.lessons.flatMap((lesson) => lesson.steps);
  const formats = steps.map(mentalStepFormat).filter(Boolean);
  const counts = {};
  let longest = 0, streak = 0, previous;
  for (const format of formats) {
    counts[format] = (counts[format] ?? 0) + 1;
    streak = previous === format ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    previous = format;
  }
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
  assert.ok(longest <= 5, where + ': longest run ' + longest);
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
  const moves = new Map();
  for (const step of steps) {
    for (const [start, delta] of firstPracticeMoves(step)) {
      const move = [start, delta].join(',');
      moves.set(move, (moves.get(move) ?? 0) + 1);
      assert.ok(moves.get(move) <= 2, where + ': repeated first move ' + move);
    }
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
    arithmetic: percent(mentalCount + abacusCount), theme: percent(themeCount), maxFirstMove: Math.max(...moves.values()),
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
      checkStep(step, where);
      if (day.n >= 6) {
        assert.deepEqual(step.opTags, opsOf(step), where);
        if (!lesson.boss) assert.ok((step.chain?.length ?? 0) <= 5 && (step.otherChain?.length ?? 0) <= 5, where);
      }
    }
  }
  if (day.n >= 6) checkPracticeDay(day);
}
const practiceDays = days.filter(({ n }) => n >= 6);
checkMissionVariety(practiceDays);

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
console.log('Verified all 100 updated missions and their audio, with older lesson slugs intact.');
