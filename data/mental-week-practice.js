import { signMentalSteps } from '../lib/mental-formulas.js';
import {
  abacus, checkpoint, choosePace, classifyOp, compare, compareFrames, compareRoutes, flash, imagine,
  makeFive, mentalArithmeticChains, mentalStepFormat, missing, move, opsOf, read, recall, revealMoves,
  signedCards, solve, stops, teach, transform, wrongTurn,
} from './mental-mission-builders.js';

export const FORMULA_START_DAY = {
  'f5+4': 7, 'f5-4': 7, 'f5+3': 8, 'f5-3': 8, 'f5+2': 8, 'f5-2': 8, 'f5+1': 9, 'f5-1': 9,
};

export const PRACTICE_PARENT_NOTES = {
  6: 'Предложите 2 + 1 − 2. Дайте ребёнку назвать число после каждого действия, прежде чем говорить итог.',
  7: 'Попросите показать на абакусе 3 + 4 и обратный ход 7 − 4. На каждом ходе попросите объяснить, зачем понадобилась пятёрка.',
  8: 'Покажите 3 + 3 и 6 − 3, затем 4 + 2 и 6 − 2. Закройте исходный абакус перед последним примером и дайте ребёнку восстановить его по памяти.',
  9: 'Попросите показать 4 + 1 и 5 − 1. Затем предложите короткую цепочку и остановитесь после каждого знака.',
  10: 'Попросите выбрать один знакомый обмен и объяснить его своими словами. Если ребёнок не уверен, вернитесь к видимым бусинам.',
};

const PHASES = ['Разминка', 'Новое', 'Новое', 'Тренировка', 'Тренировка', 'Тренировка', 'Тренировка', 'Игра', 'Игра', 'Мини-босс'];
const CORE = new Set([1, 2, 4, 10]);
const FINGERS = 'На настоящих счётах большой палец поднимает нижние бусины. Указательный опускает нижние и двигает верхнюю.';
const LABELS = {
  solve: 'Счёт в уме', abacus: 'Счёт на абакусе', move: 'Движения бусин', stops: 'Промежуточные результаты',
  sumFlash: 'Сумма по карточкам', transform: 'Мысленный обмен', imagine: 'Абакус в воображении', reveal: 'Скрытая цепочка',
  signed: 'Карточки со знаками', repair: 'Проверка чужого решения', checkpoint: 'Первый ход в цепочке',
  routes: 'Итоги двух маршрутов', tempo: 'Выбор скорости', row: 'Пропуск в ряду', change: 'Сравнение кадров',
  recall: 'Восстановление кадра', compare: 'Сравнение абакусов', read: 'Чтение абакуса', makeFive: 'Пары до пяти',
};

const DIGITS = Array.from({ length: 10 }, (_, i) => i);
const DELTAS = [...DIGITS.slice(1), ...DIGITS.slice(1).map((value) => -value)];
const inRange = (n) => n >= 0 && n <= 9;
const EDGES = DIGITS.flatMap((value) => DELTAS.filter((delta) => inRange(value + delta)).map((delta) => [value, delta]));
const add = (values) => values.reduce((sum, value) => sum + value, 0);

export function practiceMission(title, emoji, intro, exercises) {
  return { title, cover: { emoji }, intro, exercises };
}

export function exchangeExample(start, delta) {
  const count = 5 - Math.abs(delta);
  const units = count === 1 ? 'одну нижнюю бусину' : count + ' нижние бусины';
  const change = delta > 0 ? 'прибавить' : 'вычесть';
  const moveFive = delta > 0 ? 'Придвинь верхнюю пятёрку и убери' : 'Убери верхнюю пятёрку и верни';
  const text = 'На счётах ' + start + '. Нужно ' + change + ' ' + Math.abs(delta) + '. ' + moveFive + ' ' + units + '.';
  return { ...teach(text, start, start + delta), say: text + ' ' + FINGERS, fingerNote: FINGERS };
}

function mulberry32(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function firstPracticeMoves(step) {
  if (step.after != null) return [[step.show, step.after - step.show]];
  return mentalArithmeticChains(step).filter((chain) => chain.length > 1).map(([start, delta]) => [start, delta]);
}

function identity(step) {
  return JSON.stringify([
    mentalStepFormat(step), step.chain, step.otherChain, step.cards, step.view, step.delta, step.start,
    step.value, step.left, step.right, step.sequence, step.show, step.after, step.guideChain,
  ]);
}

function canMove(start, delta, day) {
  const tag = classifyOp(start, delta);
  return inRange(start + delta) && (tag === 'direct' || FORMULA_START_DAY[tag] <= day);
}

const ARITHMETIC = new Set(['solve', 'abacus', 'stops', 'checkpoint', 'imagine', 'signed', 'sumFlash', 'reveal', 'move', 'transform', 'routes', 'repair']);

function chainFormulaCount(chain) {
  let value = chain[0];
  let count = 0;
  for (const delta of chain.slice(1)) {
    if (classifyOp(value, delta) !== 'direct') count += 1;
    value += delta;
  }
  return count;
}

export function chainCancels(chain) {
  let count = 0;
  for (let index = 2; index < chain.length; index += 1) if (chain[index] === -chain[index - 1]) count += 1;
  return count;
}

export function chainZeros([start, ...moves]) {
  let value = start;
  let count = 0;
  for (const delta of moves) {
    value += delta;
    if (value === 0) count += 1;
  }
  return count;
}

// Качество примера: без пустых «+x −x», без лишних нулей, с обменом через пятёрку там, где он уже изучен.
function goodChain(chain, { format, rule, day, availableDay }) {
  if (chain[0] === 0) return false;
  if (rule !== 'undo' && chainCancels(chain)) return false;
  const zeros = chainZeros(chain);
  if (rule === 'zero' ? zeros !== 1 : zeros) return false;
  if (format === 'sumFlash' && chain.some((card) => card === 0)) return false;
  const formulaKnown = availableDay >= 7;
  if (format === 'checkpoint' && formulaKnown && classifyOp(chain[0], chain[1]) === 'direct') return false;
  const needsFormula = ARITHMETIC.has(format) && rule !== 'zero' && (
    (day >= 9 && chain.length >= 3) || (format === 'sumFlash' && day >= 9)
  );
  if (needsFormula && !chainFormulaCount(chain)) return false;
  return true;
}

function buildDay({ day, speedMs, slower = [], themes, missions, parentNote }) {
  const used = new Set();
  const firstMoves = new Map();
  const random = mulberry32(116531 + day * 8911);

  function take(step) {
    const id = identity(step);
    if (used.has(id)) return false;
    const keys = firstPracticeMoves(step).map((pair) => pair.join(','));
    if (keys.some((key) => (firstMoves.get(key) ?? 0) + keys.filter((entry) => entry === key).length > 2)) return false;
    used.add(id);
    for (const key of keys) firstMoves.set(key, (firstMoves.get(key) ?? 0) + 1);
    return true;
  }

  function chainFor(length, availableDay, rule, positiveOnly = false, format = 'solve') {
    const direction = rule === 'up' || positiveOnly ? 1 : rule === 'down' ? -1 : 0;
    const available = EDGES.filter(([value, delta]) => canMove(value, delta, availableDay) && (!direction || Math.sign(delta) === direction));
    const possibleStarts = available.filter(([value, delta]) => (
      (firstMoves.get([value, delta].join(',')) ?? 0) < 2
      && (!rule?.startsWith('f5') || classifyOp(value, delta) === rule)
      && (rule !== 'zero' || value + delta === 0)
    ));
    // У формул ±1 всего по одному стартовому ходу (4 + 1 и 5 − 1): оставляем их заданиям, где формула указана явно.
    const scarce = ([value, delta]) => ['f5+1', 'f5-1'].includes(classifyOp(value, delta));
    const ordered = rule?.startsWith('f5') ? shuffle(possibleStarts, random)
      : [...shuffle(possibleStarts.filter((pair) => !scarce(pair)), random), ...shuffle(possibleStarts.filter(scarce), random)];
    for (const [start, delta] of ordered) {
      const chain = [start, delta];
      let current = start + delta;
      if (rule === 'undo') {
        const undo = [...chain, -delta];
        if (length === 2 && goodChain(undo, { format, rule, day, availableDay })) return undo;
        continue;
      }
      while (chain.length <= length) {
        const moves = DELTAS.filter((amount) => canMove(current, amount, availableDay)
          && (!direction || Math.sign(amount) === direction)
          && (rule !== 'switch' || Math.sign(amount) !== Math.sign(chain.at(-1))));
        const [next] = shuffle(moves, random);
        if (next == null) break;
        chain.push(next);
        current += next;
      }
      if (chain.length === length + 1 && goodChain(chain, { format, rule, day, availableDay })) return chain;
    }
    return null;
  }

  function candidate(format, length, rule, availableDay) {
    const [a, b] = shuffle(DIGITS, random);
    const tempo = speedMs + (slower.includes(format) ? 300 : 0);
    if (format === 'read') return read(a)[0];
    if (format === 'compare') return compare(rule === 'equal' ? [a, a] : [a, b])[0];
    if (format === 'recall') return recall(tempo, rule === 'digit' ? 'digits' : 'abacus', a)[0];
    if (format === 'makeFive') return makeFive(a % 5)[0];
    if (format === 'tempo') return choosePace(tempo, a)[0];
    if (format === 'change') return { ...compareFrames([a, rule === 'equal' ? a : b])[0], speedMs: tempo };
    if (format === 'row') return missing(a % 4, 1 + b % 2, 1 + a % 2)[0];

    const cards = format === 'sumFlash' && day >= 11 ? Math.max(2, length) : length;
    const chain = chainFor(cards, availableDay, rule, format === 'sumFlash', format);
    if (!chain) return null;
    if (format === 'solve') return solve(chain)[0];
    if (format === 'abacus') return abacus(chain)[0];
    if (format === 'stops') return stops(chain)[0];
    if (format === 'checkpoint') return checkpoint(chain)[0];
    if (format === 'imagine') return imagine(chain)[0];
    if (format === 'signed') return signedCards(tempo, chain)[0];
    if (format === 'sumFlash') return flash(tempo, 'abacus', chain)[0];
    if (format === 'reveal') return revealMoves(chain)[0];
    if (format === 'move') return move('Выполни указанный ход на бусинах.', chain)[0];
    if (format === 'transform') return transform(tempo, 'abacus', chain)[0];
    if (format === 'routes') {
      const other = chainFor(Math.max(1, length - 1), availableDay, undefined, false, 'routes');
      if (!other || chain.join(',') === other.join(',')) return null;
      if (rule === 'close' && Math.abs(add(chain) - add(other)) !== 1) return null;
      return { ...compareRoutes([chain, other])[0], requireTotals: day === 15 };
    }
    if (format === 'repair') {
      const wrongAt = Math.min(2, length);
      const correct = add(chain.slice(0, wrongAt + 1));
      return wrongTurn(chain, wrongAt, correct === 9 ? 8 : correct + 1);
    }
    throw new Error('Unknown practice format ' + format);
  }

  return missions.map(({ exercises, ...mission }, index) => {
    const order = index + 1;
    const steps = exercises.map((item) => {
      if (typeof item !== 'string') {
        if (!take(item)) throw new Error('Duplicate example in day ' + day + ', mission ' + order);
        return item;
      }
      const [format, moves = '1', rule] = item.split(':');
      for (let attempt = 0; attempt < 350; attempt += 1) {
        const step = candidate(format, Number(moves), rule, order === 1 ? day - 1 : day);
        if (step && take(step)) return step;
      }
      throw new Error('Cannot assign ' + item + ' in day ' + day + ', mission ' + order);
    }).map((step) => ({
      ...step, opTags: opsOf(step),
      ...(themes.includes(mentalStepFormat(step)) && { theme: true }),
    }));
    const formats = [...new Set(steps.map(mentalStepFormat).filter(Boolean))];
    return {
      ...mission, day, order, baseSpeedMs: speedMs, free: false, boss: order === 10, core: CORE.has(order),
      slug: 'ma-m1-d' + String(day).padStart(2, '0') + '-mission-' + String(order).padStart(2, '0'),
      kind: order === 2 || order === 3 ? 'learn' : order >= 8 ? 'game' : 'practice',
      skill: formats.map((format) => LABELS[format]).join(' · '),
      phase: PHASES[index], parentNote: PRACTICE_PARENT_NOTES[day] ?? parentNote,
      warmupSize: order === 1 ? Math.min(4, steps.length) : undefined,
      reviewSignature: signMentalSteps(steps), steps,
    };
  });
}

export function practiceWeek(days) {
  return days.flatMap(buildDay);
}
